// CodeCraftHub - REST API for managing learning courses.
// Stores data in a JSON file (courses.json); no database required.
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 5000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'courses.json');
const VALID_STATUSES = ['Not Started', 'In Progress', 'Completed'];

const app = express();
// CORS is open so a dashboard opened from file:// or another port can call the API.
// This is a local learning project; restrict `origin` before deploying anywhere shared.
app.use(cors());
app.use(express.json());

// ---------- storage helpers ----------
// A storage problem is tagged so the error handler can answer with a clear message
// instead of a generic "Internal server error".
class StorageError extends Error {}

// Reads all courses. Creates courses.json with an empty list if it doesn't exist yet.
function readCourses() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, '[]');
      return [];
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8').trim();
    const data = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(data)) throw new Error('courses.json must contain a JSON array');
    return data;
  } catch (err) {
    console.error('Failed to read courses.json:', err.message);
    throw new StorageError('Could not read course data from courses.json. Check that the file contains valid JSON.');
  }
}

// Saves all courses.
function writeCourses(courses) {
  try {
    // Write to a temp file then rename, so a crash mid-write can't corrupt the data file.
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(courses, null, 2));
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.error('Failed to write courses.json:', err.message);
    throw new StorageError('Could not save course data to courses.json. Check file permissions and disk space.');
  }
}

function nextId(courses) {
  return courses.reduce((max, c) => Math.max(max, c.id), 0) + 1;
}

// ---------- validation ----------
function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().startsWith(value);
}

// `partial` = true for PUT, where only supplied fields are checked.
function validateCourse(body, partial = false) {
  const errors = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return ['Request body must be a JSON object'];
  }
  const { name, description, target_date, status } = body;

  if (!partial || name !== undefined) {
    if (typeof name !== 'string' || !name.trim()) errors.push('name is required and must be a non-empty string');
    else if (name.trim().length > 100) errors.push('name must be at most 100 characters');
  }
  if (!partial || description !== undefined) {
    if (typeof description !== 'string' || !description.trim()) errors.push('description is required and must be a non-empty string');
    else if (description.trim().length > 500) errors.push('description must be at most 500 characters');
  }
  if (!partial || target_date !== undefined) {
    if (!isValidDate(target_date)) errors.push('target_date is required and must be a valid date in YYYY-MM-DD format');
  }
  if (!partial || status !== undefined) {
    if (!VALID_STATUSES.includes(status)) errors.push(`status is required and must be one of: ${VALID_STATUSES.join(', ')}`);
  }
  if (partial && [name, description, target_date, status].every((v) => v === undefined)) {
    errors.push('Provide at least one field to update: name, description, target_date, status');
  }
  return errors;
}

function pickFields(body) {
  const out = {};
  for (const key of ['name', 'description', 'target_date', 'status']) {
    if (body[key] !== undefined) out[key] = typeof body[key] === 'string' ? body[key].trim() : body[key];
  }
  return out;
}

function parseId(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ success: false, error: 'Course id must be a positive integer' });
    return null;
  }
  return id;
}

// ---------- routes ----------
app.get('/', (req, res) => {
  res.json({ success: true, message: 'CodeCraftHub API is running', endpoints: '/api/courses' });
});

// GET /api/courses  (optional ?search=text&status=In%20Progress)
app.get('/api/courses', (req, res, next) => {
  try {
    let courses = readCourses();
    const { search, status } = req.query;
    if (search) {
      const q = String(search).toLowerCase();
      courses = courses.filter((c) => c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q));
    }
    if (status) courses = courses.filter((c) => c.status === status);
    res.json({ success: true, count: courses.length, data: courses });
  } catch (err) { next(err); }
});

// GET /api/courses/stats  (declared before /:id so "stats" isn't treated as an id)
app.get('/api/courses/stats', (req, res, next) => {
  try {
    const courses = readCourses();
    const byStatus = Object.fromEntries(VALID_STATUSES.map((s) => [s, courses.filter((c) => c.status === s).length]));
    res.json({ success: true, data: { total: courses.length, byStatus } });
  } catch (err) { next(err); }
});

app.get('/api/courses/:id', (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    const course = readCourses().find((c) => c.id === id);
    if (!course) return res.status(404).json({ success: false, error: `Course with id ${id} not found` });
    res.json({ success: true, data: course });
  } catch (err) { next(err); }
});

app.post('/api/courses', (req, res, next) => {
  try {
    const errors = validateCourse(req.body);
    if (errors.length) return res.status(400).json({ success: false, error: 'Validation failed', details: errors });
    const courses = readCourses();
    const course = { id: nextId(courses), ...pickFields(req.body), created_at: new Date().toISOString() };
    courses.push(course);
    writeCourses(courses);
    res.status(201).json({ success: true, message: 'Course created', data: course });
  } catch (err) { next(err); }
});

app.put('/api/courses/:id', (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    const errors = validateCourse(req.body, true);
    if (errors.length) return res.status(400).json({ success: false, error: 'Validation failed', details: errors });
    const courses = readCourses();
    const idx = courses.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ success: false, error: `Course with id ${id} not found` });
    courses[idx] = { ...courses[idx], ...pickFields(req.body), updated_at: new Date().toISOString() };
    writeCourses(courses);
    res.json({ success: true, message: 'Course updated', data: courses[idx] });
  } catch (err) { next(err); }
});

app.delete('/api/courses/:id', (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    const courses = readCourses();
    const idx = courses.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ success: false, error: `Course with id ${id} not found` });
    const [removed] = courses.splice(idx, 1);
    writeCourses(courses);
    res.json({ success: true, message: 'Course deleted', data: removed });
  } catch (err) { next(err); }
});

// ---------- fallbacks ----------
app.use((req, res) => res.status(404).json({ success: false, error: `Route ${req.method} ${req.originalUrl} not found` }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: 'Malformed JSON in request body' });
  }
  if (err instanceof StorageError) {
    return res.status(500).json({ success: false, error: err.message });
  }
  console.error(err);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

// Only start listening when run directly (npm start), not when the tests import the app.
if (require.main === module) {
  console.log('CodeCraftHub API is starting...');
  console.log(`Data will be stored in: ${DATA_FILE}`);
  const server = app.listen(PORT, () => console.log(`API is available at: http://localhost:${PORT}`));
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use. Start on another port with: PORT=5001 npm start`);
    } else {
      console.error('Server failed to start:', err.message);
    }
    process.exit(1);
  });
}

module.exports = app;
