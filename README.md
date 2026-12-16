# CodeCraftHub

A personalized learning platform for developers, made of two parts:

- **Backend:** a REST API built with Node.js and Express for creating, reading, updating and deleting (CRUD) courses. Data is stored in a JSON file (`courses.json`), so no database is needed.
- **Frontend:** `dashboard.html`, a single-file dashboard (HTML, CSS and JavaScript) that calls the API from your browser.

## Prerequisites

- Node.js 18 or later (`node -v`)
- npm (`npm -v`)
- Git and curl, for version control and testing

## Run it

```bash
npm install     # install express and cors
npm start       # starts the API on http://localhost:5000
npm test        # runs the automated API tests
```

Then open `dashboard.html` in your browser (double-click it, or run `open dashboard.html` on macOS).

To use another port, run `PORT=4000 npm start` and update `API_BASE_URL` at the top of the `<script>` in `dashboard.html` to match.

> **macOS note:** if the AirPlay Receiver is switched on, it takes port 5000 and the server stops with a "Port 5000 is already in use" message. Either switch AirPlay Receiver off in System Settings > General > AirDrop & Handoff, or run `PORT=5001 npm start`.

## Course data model

| Field         | Type   | Rules                                               |
|---------------|--------|-----------------------------------------------------|
| `id`          | number | Assigned by the server                              |
| `name`        | string | Required, up to 100 characters                      |
| `description` | string | Required, up to 500 characters                      |
| `target_date` | string | Required, a real date in `YYYY-MM-DD` format        |
| `status`      | string | `Not Started`, `In Progress` or `Completed`         |
| `created_at`  | string | ISO timestamp, set by the server                    |
| `updated_at`  | string | ISO timestamp, set on update                        |

## Endpoints

Base URL: `http://localhost:5000/api/courses`

| Method | Path                  | Purpose                                                          | Success |
|--------|-----------------------|------------------------------------------------------------------|---------|
| GET    | `/api/courses`        | List courses. Optional `?search=text` and `?status=In Progress`  | 200     |
| GET    | `/api/courses/stats`  | Total and count per status                                       | 200     |
| GET    | `/api/courses/:id`    | Get one course                                                   | 200     |
| POST   | `/api/courses`        | Create a course (all fields required)                            | 201     |
| PUT    | `/api/courses/:id`    | Update a course (send only the fields you want to change)        | 200     |
| DELETE | `/api/courses/:id`    | Delete a course                                                  | 200     |

Every response is JSON in one of two shapes:

```json
{ "success": true, "message": "Course created", "data": { ... } }
{ "success": false, "error": "Validation failed", "details": ["status is required and must be one of: ..."] }
```

Error codes: `400` for invalid input, a bad id or malformed JSON; `404` when a course or route is not found; `500` for an unexpected server error.

## Try it with curl

```bash
# Create
curl -X POST http://localhost:5000/api/courses -H "Content-Type: application/json" \
  -d '{"name":"JavaScript Fundamentals","description":"Variables, functions, async","target_date":"2027-02-15","status":"In Progress"}'

# Read all, read one, search
curl http://localhost:5000/api/courses
curl http://localhost:5000/api/courses/1
curl "http://localhost:5000/api/courses?search=javascript"

# Update
curl -X PUT http://localhost:5000/api/courses/1 -H "Content-Type: application/json" -d '{"status":"Completed"}'

# Stats
curl http://localhost:5000/api/courses/stats

# Delete
curl -X DELETE http://localhost:5000/api/courses/1

# Validation error (returns 400)
curl -X POST http://localhost:5000/api/courses -H "Content-Type: application/json" -d '{"name":"X","status":"Done"}'
```

## CORS

The API calls `app.use(cors())`, so the dashboard can call it from `file://`, from another port, or from the Bolt preview. This open setting suits a local learning project. Before you deploy anywhere shared, limit it to your frontend's origin, for example `cors({ origin: 'https://your-site.example' })`.

## Project files

```
app.js            Express API (routes, validation, JSON file storage)
courses.json      Data file (created automatically if it is missing)
dashboard.html    Frontend dashboard
BOLT_PROMPT.md    The prompt used to generate the dashboard in Bolt.new or Bolt.diy
test/api.test.js  Automated API tests (Node's built-in test runner)
```

## Troubleshooting

| Problem | Fix |
|---|---|
| `EADDRINUSE` when you start the server | The port is in use. Run `PORT=5001 npm start` and update `API_BASE_URL` in the dashboard. |
| The dashboard says "Cannot reach the API" | Start the backend with `npm start` and check that `API_BASE_URL` matches its port. |
| The browser console shows a CORS error | Check that `app.use(cors())` comes before the routes in `app.js`, then restart the server. |
| `Malformed JSON in request body` | In curl, wrap the JSON in single quotes and use double quotes inside it. |
| Data looks corrupted | Stop the server, replace the contents of `courses.json` with `[]`, and restart. |
| `Cannot find module 'express'` | Run `npm install`. |
