// Integration tests for the CodeCraftHub API. Run with: npm test
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cch-'));
process.env.DATA_FILE = path.join(tmpDir, 'courses.json');
const app = require('../app');

let server, base;
before(() => new Promise((r) => { server = app.listen(0, () => { base = `http://localhost:${server.address().port}`; r(); }); }));
after(() => { server.close(); fs.rmSync(tmpDir, { recursive: true, force: true }); });

const call = async (method, url, body) => {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: 'http://example.com' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, json: await res.json() };
};

const valid = { name: 'Node Basics', description: 'Learn Node.js', target_date: '2027-01-31', status: 'Not Started' };

test('full CRUD lifecycle', async () => {
  const created = await call('POST', '/api/courses', valid);
  assert.strictEqual(created.status, 201);
  assert.strictEqual(created.json.data.id, 1);
  assert.ok(created.json.data.created_at);

  const list = await call('GET', '/api/courses');
  assert.strictEqual(list.status, 200);
  assert.strictEqual(list.json.count, 1);

  const one = await call('GET', '/api/courses/1');
  assert.strictEqual(one.json.data.name, 'Node Basics');

  const updated = await call('PUT', '/api/courses/1', { status: 'In Progress' });
  assert.strictEqual(updated.status, 200);
  assert.strictEqual(updated.json.data.status, 'In Progress');
  assert.strictEqual(updated.json.data.name, 'Node Basics');

  const stats = await call('GET', '/api/courses/stats');
  assert.deepStrictEqual(stats.json.data, { total: 1, byStatus: { 'Not Started': 0, 'In Progress': 1, Completed: 0 } });

  const search = await call('GET', '/api/courses?search=node');
  assert.strictEqual(search.json.count, 1);

  const deleted = await call('DELETE', '/api/courses/1');
  assert.strictEqual(deleted.status, 200);
  assert.strictEqual((await call('GET', '/api/courses/1')).status, 404);
});

test('validation errors return 400 with details', async () => {
  const r = await call('POST', '/api/courses', { name: '', status: 'Done', target_date: '2027-02-30' });
  assert.strictEqual(r.status, 400);
  assert.strictEqual(r.json.success, false);
  assert.strictEqual(r.json.details.length, 4);

  assert.strictEqual((await call('PUT', '/api/courses/1', {})).status, 400);
  assert.strictEqual((await call('GET', '/api/courses/abc')).status, 400);
  assert.strictEqual((await call('POST', '/api/courses', '{bad json')).status, 400);
});

test('missing ids and routes return 404', async () => {
  assert.strictEqual((await call('PUT', '/api/courses/999', { status: 'Completed' })).status, 404);
  assert.strictEqual((await call('DELETE', '/api/courses/999')).status, 404);
  assert.strictEqual((await call('GET', '/nope')).status, 404);
});

test('corrupted courses.json returns a clear 500 error', async () => {
  const original = fs.readFileSync(process.env.DATA_FILE, 'utf8');
  fs.writeFileSync(process.env.DATA_FILE, '{ not valid json');
  try {
    const r = await call('GET', '/api/courses');
    assert.strictEqual(r.status, 500);
    assert.match(r.json.error, /Could not read course data/);
  } finally {
    fs.writeFileSync(process.env.DATA_FILE, original);
  }
});

test('ids are sequential and delete removes only one course', async () => {
  const a = await call('POST', '/api/courses', valid);
  const b = await call('POST', '/api/courses', valid);
  assert.strictEqual(b.json.data.id, a.json.data.id + 1);
  await call('DELETE', `/api/courses/${a.json.data.id}`);
  assert.strictEqual((await call('GET', '/api/courses')).json.count, 1);
});

test('CORS header is present', async () => {
  const r = await call('GET', '/api/courses');
  assert.strictEqual(r.headers.get('access-control-allow-origin'), '*');
});
