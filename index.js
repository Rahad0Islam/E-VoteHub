import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// In-memory users and sessions (no DB for now)
const users = []; // { id, name, email, password, role: 'admin'|'nominee'|'voter' }
let nextUserId = 1;

// Simple auth middleware using header x-user-id
function auth(required = true) {
  return (req, res, next) => {
    const id = req.header('x-user-id');
    const user = users.find(u => String(u.id) === String(id));
    if (!user && required) return res.status(401).json({ message: 'Unauthorized' });
    req.user = user || null;
    next();
  };
}

// Serve static files
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.join(__dirname, 'public')));

// Page routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});
app.get('/signup', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'signup.html'));
});

// Auth routes
app.post('/api/auth/register', (req, res) => {
  const { name, email, password, role } = req.body || {};
  if (!name || !email || !password || !role) return res.status(400).json({ message: 'Missing fields' });
  if (!['admin', 'nominee', 'voter'].includes(role)) return res.status(400).json({ message: 'Invalid role' });
  if (users.some(u => u.email === email)) return res.status(409).json({ message: 'Email already registered' });
  const user = { id: nextUserId++, name, email, password, role };
  users.push(user);
  res.status(201).json({ user: { id: user.id, name, email, role } });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = users.find(u => u.email === email && u.password === password);
  if (!user) return res.status(401).json({ message: 'Invalid credentials' });
  // Return user id to be used as a pseudo-token (x-user-id header)
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

// Protected example
app.get('/api/me', auth(true), (req, res) => {
  const { id, name, email, role } = req.user;
  res.json({ id, name, email, role });
});

// Role-based pages (mock data)
app.get('/api/admin/overview', auth(true), (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden' });
  res.json({
    totals: {
      users: users.length,
      nominees: users.filter(u => u.role === 'nominee').length,
      voters: users.filter(u => u.role === 'voter').length,
    },
    elections: [],
  });
});

app.get('/api/nominee/overview', auth(true), (req, res) => {
  if (req.user.role !== 'nominee') return res.status(403).json({ message: 'Forbidden' });
  res.json({
    posts: [],
    engagement: { likes: 0, comments: 0 },
  });
});

app.get('/api/voter/overview', auth(true), (req, res) => {
  if (req.user.role !== 'voter') return res.status(403).json({ message: 'Forbidden' });
  res.json({
    feed: [],
    elections: [],
  });
});

app.listen(PORT, () => {
  console.log(`E-VoteHub API running on http://localhost:${PORT}`);
});
