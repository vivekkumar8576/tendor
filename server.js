const express = require('express');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
app.use(express.json());
app.use(express.static('public'));
app.use('/videos', express.static('uploads'));

const DB_FILE = 'db.json';
const load = () => fs.existsSync(DB_FILE)
  ? JSON.parse(fs.readFileSync(DB_FILE))
  : { users: [], videos: [] };
const save = (d) => fs.writeFileSync(DB_FILE, JSON.stringify(d, null, 2));

// Admin account
const ADMIN_EMAIL = 'Kumarvivek8576@gmail.com';
const ADMIN_HASH = bcrypt.hashSync(process.env.ADMIN_PASSWORD || '1234', 10);

const sessions = new Map(); // token -> { email, role }

function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const user = sessions.get(token);
  if (!user) return res.status(401).json({ error: 'Login required' });
  req.user = user;
  next();
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  next();
}

// File upload
const upload = multer({
  storage: multer.diskStorage({
    destination: 'uploads',
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '_')),
  }),
  limits: { fileSize: 500 * 1024 * 1024 }, // 500 MB
  fileFilter: (req, file, cb) => cb(null, file.mimetype.startsWith('video/')),
});

// Auth routes
app.post('/api/signup', async (req, res) => {
  const { name, email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Missing fields' });
  if (email === ADMIN_EMAIL) return res.status(400).json({ error: 'Reserved email' });
  const db = load();
  if (db.users.find(u => u.email === email)) return res.status(400).json({ error: 'Email exists' });
  db.users.push({ id: crypto.randomUUID(), name, email, hash: await bcrypt.hash(password, 10), balance: 0 });
  save(db);
  res.json({ ok: true });
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  const token = crypto.randomUUID();

  if (email === ADMIN_EMAIL && await bcrypt.compare(password, ADMIN_HASH)) {
    sessions.set(token, { email, role: 'admin' });
    return res.json({ token, role: 'admin' });
  }

  const db = load();
  const user = db.users.find(u => u.email === email);
  if (!user || !(await bcrypt.compare(password, user.hash))) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  sessions.set(token, { email, role: 'user' });
  res.json({ token, role: 'user' });
});

// Upload a video: user earns ₹1
app.post('/api/upload', auth, upload.single('video'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Invalid or missing video' });
  const db = load();
  const user = db.users.find(u => u.email === req.user.email);
  if (!user) return res.status(400).json({ error: 'Admins cannot upload' });

  db.videos.push({
    id: crypto.randomUUID(),
    title: req.body.title || 'Untitled',
    owner: user.email,
    url: '/videos/' + req.file.filename,
    views: 0,
    createdAt: Date.now(),
    paid: { k100: false, m1: false },
  });
  user.balance += 1;
  save(db);
  res.json({ ok: true, earned: 1 });
});

// Feed ranked by views and freshness
app.get('/api/videos', (req, res) => {
  const db = load();
  const now = Date.now();
  const ranked = db.videos
    .map(v => ({ ...v, score: v.views / Math.pow((now - v.createdAt) / 3600000 + 2, 1.5) }))
    .sort((a, b) => b.score - a.score);
  res.json(ranked);
});

// Record a view and pay milestone bonuses
// NOTE: production needs view de-duplication and bot detection
app.post('/api/videos/:id/view', (req, res) => {
  const db = load();
  const v = db.videos.find(x => x.id === req.params.id);
  if (!v) return res.status(404).json({ error: 'Not found' });
  v.views += 1;

  const owner = db.users.find(u => u.email === v.owner);
  if (owner) {
    if (!v.paid.k100 && v.views >= 100000) { owner.balance += 5; v.paid.k100 = true; }
    if (!v.paid.m1 && v.views >= 1000000) { owner.balance += 10; v.paid.m1 = true; }
  }
  save(db);
  res.json({ views: v.views });
});

// User earnings
app.get('/api/earnings', auth, (req, res) => {
  const db = load();
  const user = db.users.find(u => u.email === req.user.email);
  const mine = db.videos.filter(v => v.owner === req.user.email);
  res.json({ balance: user ? user.balance : 0, videos: mine });
});

// Admin panel data
app.get('/api/admin/stats', auth, adminOnly, (req, res) => {
  const db = load();
  res.json({
    users: db.users.map(({ hash, ...u }) => u),
    videos: db.videos,
    totalPayable: db.users.reduce((s, u) => s + u.balance, 0),
  });
});

app.listen(3000, () => console.log('Tendor running at http://localhost:3000'));
