// ============================================================
// Launchmen Task API
// Developer Candidate Test — Trial 2
// ============================================================
// Instructions:
//   Run with: npm install && node server.js
//   Server starts on: http://localhost:3000
// ============================================================

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const app = express();

app.use(cors());
app.use(express.json());

// Serve the UI from the same directory
app.use(express.static(__dirname));

const DB_FILE = path.join(__dirname, 'Test_2_tasks.json');

function loadTasks() {
  if (!fs.existsSync(DB_FILE)) return [];
  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  return JSON.parse(raw);
}

function saveTasks(tasks) {
  fs.writeFileSync(DB_FILE, JSON.stringify(tasks, null, 2));
}

// GET /tasks
app.get('/tasks', (req, res) => {
  const tasks = loadTasks();
  const { status } = req.query;
  if (status) {
    const filtered = tasks.filter(t => t.status === status);
    return res.json({ success: true, tasks: filtered });
  }
  res.json({ success: true, tasks });
});

// POST /tasks
app.post('/tasks', (req, res) => {
  const { title, status } = req.body;
  if (!title) {
    return res.status(400).json({ success: false, message: 'title is required' });
  }

  const tasks = loadTasks();
  const newTask = {
    id: Date.now(),
    title: title,
    status: status || 'pending',
  };
  tasks.push(newTask);
  saveTasks(tasks);

  res.status(201).json({ success: true, task: newTask });
});

// PATCH /tasks/:id
app.patch('/tasks/:id', (req, res) => {
  const tasks = loadTasks();
  const { status } = req.body;
  const task = tasks.find(t => t.id === Number(req.params.id));
  if (!task) {
    return res.status(404).json({ success: false, message: 'Task not found' });
  }
  task.status = status;
  saveTasks(tasks);
  res.json({ success: true, task });
});

// DELETE /tasks/:id
app.delete('/tasks/:id', (req, res) => {
  let tasks = loadTasks();

  const index = tasks.findIndex(t => t.id === Number(req.params.id));

  if (index === -1) {
    return res.status(404).json({ success: false, message: 'Task not found' });
  }
  tasks.splice(index, 1);
  saveTasks(tasks);
  res.json({ success: true, message: 'Task deleted' });
});

app.listen(3000, () => {
  console.log('Launchmen Task API running on http://localhost:3000');
});


// TASK 3 — SQL Performance Review //
//
// QUESTION 1 — Identify the issue:
//
// The code has an N+1 query problem.
//
// Step 1 runs one query to fetch the 50 most recent posts.
// Step 2 then runs a SEPARATE query inside a for-loop for every single post
// to fetch its author — 50 posts = 50 additional round-trips to the database.
// Total: 1 + 50 = 51 sequential database queries for a single page load.
//
// Because each query in the loop uses `await`, the queries run one after
// another (not in parallel), so latency compounds: if each round-trip takes
// 5 ms, the loop alone costs 250 ms before the response can be sent.
//
// The query also uses raw string interpolation (`WHERE id = ${post.author_id}`),
// which is a SQL injection vulnerability — but the primary performance issue
// is the N+1 pattern.
//
// ============================================================
//
// QUESTION 2 — How to fix it:
//
// Replace the two-step loop with a single JOIN query that fetches posts and
// their author data in one database round-trip:
//
// ```typescript
// const postsWithAuthors = await db.query(`
//   SELECT
//     p.id,
//     p.author_id,
//     p.title,
//     p.created_at,
//     a.name  AS author_name,
//     a.email AS author_email
//   FROM posts p
//   JOIN authors a ON a.id = p.author_id
//   ORDER BY p.created_at DESC
//   LIMIT 50
// `);
//
// return postsWithAuthors.map(row => ({
//   id:         row.id,
//   author_id:  row.author_id,
//   title:      row.title,
//   created_at: row.created_at,
//   author: {
//     id:    row.author_id,
//     name:  row.author_name,
//     email: row.author_email,
//   },
// }));
// ```
//
// This reduces 51 queries to 1. The JOIN is resolved inside the database
// engine (which can use indexed lookups on authors.id) and the result set
// travels over the network only once.
//
// Note: parameterised queries (e.g. `WHERE id = $1`) should also be used
// whenever user-supplied values appear in a query, to prevent SQL injection.
// ============================================================
