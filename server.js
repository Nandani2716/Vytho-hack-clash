import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const HEATMAP_FILE = path.join(DATA_DIR, 'heatmap.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

app.use(cors());
app.use(express.json({ limit: '5mb' }));
// Serve static files from the project directory regardless of where node is started
app.use(express.static(__dirname));
// Explicitly serve assets and images to avoid path resolution issues
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use('/assets/images', express.static(path.join(__dirname, 'assets', 'images')));
// Also serve css and js explicitly to avoid CWD issues
app.use('/css', express.static(path.join(__dirname, 'css')));
app.use('/js', express.static(path.join(__dirname, 'js')));
// Serve trained models for TF.js
app.use('/models', express.static(path.join(__dirname, 'models')));

function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
  if (!fs.existsSync(HISTORY_FILE)) fs.writeFileSync(HISTORY_FILE, '[]');
  if (!fs.existsSync(HEATMAP_FILE)) fs.writeFileSync(HEATMAP_FILE, '[]');
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]');
}

function readJson(file) {
  try {
    const txt = fs.readFileSync(file, 'utf8');
    return JSON.parse(txt);
  } catch (e) { return []; }
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

ensureDataFiles();

// Redirect root to login page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'login.html'));
});

function signToken(user) {
  return jwt.sign({ email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
}

function authOptional(req, _res, next) {
  const hdr = req.headers['authorization'] || '';
  const token = (hdr.startsWith('Bearer ') ? hdr.slice(7) : null) || req.cookies?.aquasnap_token;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
  } catch {}
  next();
}

app.use(authOptional);

// Auth endpoints
app.post('/api/signup', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'name, email, password are required' });
  const users = readJson(USERS_FILE);
  if (users.find(u => u.email.toLowerCase() === String(email).toLowerCase())) {
    return res.status(409).json({ error: 'email already registered' });
  }
  const passwordHash = bcrypt.hashSync(password, 10);
  const user = { name, email, passwordHash, createdAt: new Date().toISOString() };
  users.push(user);
  writeJson(USERS_FILE, users);
  const token = signToken(user);
  res.status(201).json({ ok: true, token, user: { name, email } });
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password are required' });
  const users = readJson(USERS_FILE);
  const user = users.find(u => u.email.toLowerCase() === String(email).toLowerCase());
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  const ok = bcrypt.compareSync(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'invalid credentials' });
  const token = signToken(user);
  res.json({ ok: true, token, user: { name: user.name, email: user.email } });
});

// History endpoints
app.get('/api/history', (req, res) => {
  res.json(readJson(HISTORY_FILE));
});

app.post('/api/history', (req, res) => {
  const item = req.body;
  if (!item || !item.timestamp) item.timestamp = new Date().toISOString();
  if (req.user) item.userEmail = req.user.email;
  const list = readJson(HISTORY_FILE);
  list.push(item);
  writeJson(HISTORY_FILE, list);
  res.status(201).json({ ok: true });
});

// Heatmap endpoints
app.get('/api/heatmap', (req, res) => {
  res.json(readJson(HEATMAP_FILE));
});

app.post('/api/heatmap', (req, res) => {
  const item = req.body;
  if (!item || !item.timestamp) item.timestamp = new Date().toISOString();
  if (req.user) item.userEmail = req.user.email;
  const list = readJson(HEATMAP_FILE);
  list.push(item);
  writeJson(HEATMAP_FILE, list);
  res.status(201).json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Aquasnap server running on http://localhost:${PORT}`);
});
