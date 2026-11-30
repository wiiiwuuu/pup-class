const express = require('express'), fs = require('fs'), crypto = require('crypto'), path = require('path');
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---- tiny JSON-file database (swap for SQLite/Postgres later) ----
const F = path.join(__dirname, 'db.json');
let db = { users: [], sessions: {}, classes: [], members: [], posts: [], work: [], subs: [] };
if (fs.existsSync(F)) db = JSON.parse(fs.readFileSync(F));
const save = () => fs.writeFileSync(F, JSON.stringify(db, null, 1));
const id = () => crypto.randomBytes(6).toString('hex');
const hash = (p, s) => crypto.scryptSync(p, s, 32).toString('hex');
const pub = u => ({ id: u.id, name: u.name, email: u.email });
const role = (c, u) => (db.members.find(m => m.classId === c && m.userId === u) || {}).role;
const bad = (r, code, error) => r.status(code).json({ error });

// ---- middleware ----
const auth = (q, r, n) => {
  const uid = db.sessions[(q.headers.authorization || '').slice(7)];
  q.user = db.users.find(x => x.id === uid);
  q.user ? n() : bad(r, 401, 'Please log in');
};
const need = (q, r, n) => { q.role = role(q.params.id, q.user.id); q.role ? n() : bad(r, 403, 'You are not in this class'); };
const teacher = (q, r, n) => q.role === 'teacher' ? n() : bad(r, 403, 'Teachers only');
const wk = (q, r, n) => {
  q.w = db.work.find(w => w.id === q.params.wid);
  q.role = q.w && role(q.w.classId, q.user.id);
  q.role ? n() : bad(r, 403, 'No access');
};

// ---- auth ----
const startSession = (u, r) => {
  const t = crypto.randomBytes(24).toString('hex');
  db.sessions[t] = u.id; save();
  r.json({ token: t, user: pub(u) });
};
app.post('/api/register', (q, r) => {
  const { name, email, password } = q.body;
  if (!name || !email || !password) return bad(r, 400, 'Name, email and password are required');
  if (db.users.find(u => u.email === email.toLowerCase())) return bad(r, 400, 'That email is already registered');
  const salt = id(), u = { id: id(), name, email: email.toLowerCase(), salt, hash: hash(password, salt) };
  db.users.push(u); startSession(u, r);
});
app.post('/api/login', (q, r) => {
  const u = db.users.find(x => x.email === (q.body.email || '').toLowerCase());
  if (!u || u.hash !== hash(q.body.password || '', u.salt)) return bad(r, 401, 'Wrong email or password');
  startSession(u, r);
});
app.get('/api/me', auth, (q, r) => r.json(pub(q.user)));

// ---- classes ----
app.get('/api/classes', auth, (q, r) => r.json(
  db.members.filter(m => m.userId === q.user.id).map(m => {
    const c = db.classes.find(c => c.id === m.classId);
    return { ...c, role: m.role, teacher: db.users.find(u => u.id === c.ownerId).name };
  })));
app.post('/api/classes', auth, (q, r) => {
  if (!q.body.name) return bad(r, 400, 'Class name is required');
  const c = { id: id(), name: q.body.name, section: q.body.section || '', subject: q.body.subject || '',
    code: id().slice(0, 6).toUpperCase(), ownerId: q.user.id };
  db.classes.push(c); db.members.push({ classId: c.id, userId: q.user.id, role: 'teacher' }); save(); r.json(c);
});
app.post('/api/classes/join', auth, (q, r) => {
  const c = db.classes.find(c => c.code === (q.body.code || '').trim().toUpperCase());
  if (!c) return bad(r, 404, 'No class found with that code');
  if (role(c.id, q.user.id)) return bad(r, 400, 'You already joined this class');
  db.members.push({ classId: c.id, userId: q.user.id, role: 'student' }); save(); r.json(c);
});
app.get('/api/classes/:id', auth, need, (q, r) => {
  const c = db.classes.find(c => c.id === q.params.id);
  r.json({ ...c, role: q.role, people: db.members.filter(m => m.classId === c.id)
    .map(m => ({ ...pub(db.users.find(u => u.id === m.userId)), role: m.role })) });
});

// ---- stream (announcements + comments) ----
app.get('/api/classes/:id/posts', auth, need, (q, r) =>
  r.json(db.posts.filter(p => p.classId === q.params.id).reverse()));
app.post('/api/classes/:id/posts', auth, need, (q, r) => {
  if (!q.body.text) return bad(r, 400, 'Write something first');
  const p = { id: id(), classId: q.params.id, author: q.user.name, authorId: q.user.id, text: q.body.text, at: Date.now(), comments: [] };
  db.posts.push(p); save(); r.json(p);
});
app.post('/api/posts/:pid/comments', auth, (q, r) => {
  const p = db.posts.find(p => p.id === q.params.pid);
  if (!p || !role(p.classId, q.user.id)) return bad(r, 403, 'No access');
  if (!q.body.text) return bad(r, 400, 'Comment is empty');
  p.comments.push({ id: id(), author: q.user.name, text: q.body.text, at: Date.now() }); save(); r.json(p);
});

// ---- classwork ----
app.get('/api/classes/:id/work', auth, need, (q, r) => r.json(
  db.work.filter(w => w.classId === q.params.id)
    .map(w => ({ ...w, mine: db.subs.find(s => s.workId === w.id && s.userId === q.user.id) }))));
app.post('/api/classes/:id/work', auth, need, teacher, (q, r) => {
  const { title, description, type, due, points } = q.body;
  if (!title) return bad(r, 400, 'Title is required');
  const w = { id: id(), classId: q.params.id, title, description: description || '',
    type: type === 'material' ? 'material' : 'assignment', due: due || null, points: +points || 100, at: Date.now() };
  db.work.push(w);
  db.posts.push({ id: id(), classId: w.classId, author: q.user.name, authorId: q.user.id,
    text: `Posted new ${w.type}: ${w.title}`, at: Date.now(), comments: [] });
  save(); r.json(w);
});
app.post('/api/work/:wid/submit', auth, wk, (q, r) => {
  if (q.role !== 'student') return bad(r, 403, 'Only students can turn in work');
  let s = db.subs.find(s => s.workId === q.w.id && s.userId === q.user.id);
  if (!s) db.subs.push(s = { id: id(), workId: q.w.id, userId: q.user.id, grade: null, feedback: '' });
  Object.assign(s, { text: q.body.text || '', link: q.body.link || '', at: Date.now() });
  save(); r.json(s);
});
app.get('/api/work/:wid/subs', auth, wk, (q, r) => r.json(q.role === 'teacher'
  ? db.subs.filter(s => s.workId === q.w.id).map(s => ({ ...s, student: db.users.find(u => u.id === s.userId).name }))
  : db.subs.filter(s => s.workId === q.w.id && s.userId === q.user.id)));
app.post('/api/subs/:sid/grade', auth, (q, r) => {
  const s = db.subs.find(s => s.id === q.params.sid), w = s && db.work.find(w => w.id === s.workId);
  if (!w || role(w.classId, q.user.id) !== 'teacher') return bad(r, 403, 'Teachers only');
  s.grade = +q.body.grade; s.feedback = q.body.feedback || ''; save(); r.json(s);
});

app.listen(process.env.PORT || 3000, () => console.log('PUPClass running on http://localhost:3000'));
