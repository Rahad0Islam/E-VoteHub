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
const sessions = new Map(); // sid -> userId

// Helpers for cookies & auth
function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  return header.split(';').reduce((acc, part) => {
    const [k, ...v] = part.trim().split('=');
    acc[k] = decodeURIComponent(v.join('='));
    return acc;
  }, {});
}
function setSessionCookie(res, sid, maxAgeSec = 60 * 60 * 24 * 7) { // 7 days
  const cookie = `sid=${encodeURIComponent(sid)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}`;
  res.setHeader('Set-Cookie', cookie);
}
function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
}
function getUserFromRequest(req) {
  const cookies = parseCookies(req);
  const sid = cookies.sid;
  let user = null;
  if (sid && sessions.has(sid)) {
    const uid = sessions.get(sid);
    user = users.find(u => u.id === uid) || null;
  }
  if (!user) {
    const id = req.header('x-user-id');
    user = users.find(u => String(u.id) === String(id)) || null;
  }
  return user;
}

// Simple auth middleware (cookie or header x-user-id)
function auth(required = true) {
  return (req, res, next) => {
    const user = getUserFromRequest(req);
    if (!user && required) return res.status(401).json({ message: 'Unauthorized' });
    req.user = user || null;
    next();
  };
}
function requireRole(role) {
  return (req, res, next) => {
    const user = getUserFromRequest(req);
    if (!user) return res.redirect('/login');
    if (user.role !== role) return res.redirect(`/${user.role}`);
    req.user = user;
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
  const user = getUserFromRequest(req);
  if (user) return res.redirect(`/${user.role}`);
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});
app.get('/signup', (req, res) => {
  const user = getUserFromRequest(req);
  if (user) return res.redirect(`/${user.role}`);
  res.sendFile(path.join(__dirname, 'public', 'signup.html'));
});
app.get('/admin', requireRole('admin'), (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('/voter', requireRole('voter'), (req, res) => res.sendFile(path.join(__dirname, 'public', 'voter.html')));
app.get('/nominee', requireRole('nominee'), (req, res) => res.sendFile(path.join(__dirname, 'public', 'nominee.html')));
app.get('/about', (req, res) => res.sendFile(path.join(__dirname, 'public', 'about.html')));
app.get('/contact', (req, res) => res.sendFile(path.join(__dirname, 'public', 'contact.html')));
app.get('/privacy', (req, res) => res.sendFile(path.join(__dirname, 'public', 'privacy.html')));
app.get('/campaigns', (req, res) => res.sendFile(path.join(__dirname, 'public', 'campaigns.html')));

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
  // Create simple session and set HttpOnly cookie
  const sid = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  sessions.set(sid, user.id);
  setSessionCookie(res, sid);
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.get('/logout', (req, res) => {
  const cookies = parseCookies(req);
  const sid = cookies.sid;
  if (sid) sessions.delete(sid);
  clearSessionCookie(res);
  res.redirect('/');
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

// 404 fallback
app.use((req, res) => {
  res.status(404).send('Not Found');
});

app.listen(PORT, () => {
  console.log(`E-VoteHub API running on http://localhost:${PORT}`);
});
