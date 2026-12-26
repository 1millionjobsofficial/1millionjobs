const express = require('express'), multer = require('multer'), cors = require('cors');
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const { PAYSTACK_SECRET_KEY: PSK, ADMIN_EMAIL, ADMIN_PASSWORD, BASE_URL: URL_SET, RAILWAY_PUBLIC_DOMAIN: RD, DATA_DIR, RAILWAY_VOLUME_MOUNT_PATH: VOL, RAILWAY_ENVIRONMENT, PORT = 3000, DEV_FAKE_PAY, NODE_ENV } = process.env;
const BASE_URL = (URL_SET || (RD ? 'https://' + RD : 'http://localhost:' + PORT)).replace(/\/$/, '');
const PROD = NODE_ENV === 'production' || !!RAILWAY_ENVIRONMENT;
if (RAILWAY_ENVIRONMENT && !DATA_DIR && !VOL) throw new Error('Add a Railway volume first, or your data is lost on every deploy.');
const DATA = DATA_DIR || VOL || __dirname;
// Separate Frontend and Admin services. Each variable may list several addresses, comma separated.
const origins = v => String(v || '').split(',').map(s => s.trim()).filter(Boolean)
  .map(s => new URL(/^https?:\/\//.test(s) ? s : 'https://' + s).origin);
const FRONTENDS = origins(process.env.FRONTEND_URL), ADMINS = origins(process.env.ADMIN_URL);
const PROXY_SECRET = process.env.PROXY_SECRET;
if (PROD && (!FRONTENDS.length || !ADMINS.length)) console.warn('FRONTEND_URL or ADMIN_URL is not set: that site cannot call this API from another address.');
if (RAILWAY_ENVIRONMENT && DATA_DIR && VOL && !path.resolve(DATA_DIR).startsWith(path.resolve(VOL))) console.warn('WARNING: DATA_DIR is outside the volume. Data will be lost on redeploy.');
const FEES = [20, 50]; // GH₵: local, international
const STATUSES = ['Submitted', 'In review', 'Interview', 'Offer', 'Rejected'];
const UP = path.join(DATA, 'uploads'); fs.mkdirSync(UP, { recursive: true });

const db = new DatabaseSync(path.join(DATA, 'data.db'));
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, login TEXT UNIQUE, salt TEXT, hash TEXT, data TEXT DEFAULT '{}');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, expires INTEGER);
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, grp TEXT, body TEXT);
CREATE TABLE IF NOT EXISTS apps(id INTEGER PRIMARY KEY, user_id INTEGER, job_id TEXT, form TEXT, cv_file TEXT, cv_name TEXT,
  fee INTEGER, paid INTEGER DEFAULT 0, withdrawn INTEGER DEFAULT 0, status TEXT DEFAULT 'Submitted', created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS payments(ref TEXT PRIMARY KEY, app_id INTEGER);`);
const get = (q, ...a) => db.prepare(q).get(...a), all = (q, ...a) => db.prepare(q).all(...a), run = (q, ...a) => db.prepare(q).run(...a);

// Seed once with the jobs already written in the page
if (!get('SELECT 1 FROM jobs')) {
  const src = fs.readFileSync(path.join(__dirname, '../frontend/index.html'), 'utf8').match(/var JOBS=(\{intl:\[[\s\S]*?\]\});/)[1];
  const seed = vm.runInNewContext('(' + src + ')');
  for (const grp of ['intl', 'local']) for (const j of seed[grp])
    run('INSERT INTO jobs VALUES(?,?,?)', j.id, grp, JSON.stringify({ pub: '2026-12-21', exp: '2027-01-31', ...j }));
}
const job = id => { const r = get('SELECT body FROM jobs WHERE id=?', String(id)); return r && JSON.parse(r.body); };
const isLive = j => { const d = new Date().toISOString().slice(0, 10); return j && !j.closed && !(j.pub > d) && !(j.exp && j.exp < d); };

const app = express();
app.set('trust proxy', 1);

app.get('/api/health', (req, res) => res.json({ ok: true, status: 'API is running' }));

// CORS. Requests with no Origin (Paystack, curl, link clicks) pass. Unknown browser origins are refused,
// which also blocks cross-site form posts now that cookies can be SameSite=None.
app.use((req, res, next) => {
  const o = req.get('origin');
  const list = req.path.toLowerCase().startsWith('/api/admin') ? ADMINS : FRONTENDS;
  const self = req.protocol + '://' + req.get('host');
  if (o && o !== self && !list.includes(o)) return res.status(403).json({ error: 'This website address is not allowed to use the API: ' + o });
  cors({ origin: o || false, credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], allowedHeaders: ['Content-Type'] })(req, res, next);
});

// Paystack webhook needs the raw body, so it comes before express.json()
app.post('/api/paystack/webhook', express.raw({ type: '*/*' }), async (req, res) => {
  if (!PSK) return res.sendStatus(503);
  const sig = crypto.createHmac('sha512', PSK).update(req.body).digest('hex');
  if (sig !== req.get('x-paystack-signature')) return res.sendStatus(401);
  const e = JSON.parse(req.body);
  if (e.event === 'charge.success') await verify(e.data.reference);
  res.sendStatus(200);
});
app.use(express.json({ limit: '50kb' }));
app.use((req, res, next) => { req.body ||= {}; next(); });

async function paystack(url, body) {
  const r = await fetch('https://api.paystack.co' + url, { method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + PSK, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const j = await r.json();
  if (!j.status) throw new Error(j.message);
  return j.data;
}
async function verify(ref) {
  const a = get('SELECT a.* FROM payments p JOIN apps a ON a.id=p.app_id WHERE p.ref=?', String(ref));
  if (!a) return false;
  const d = await paystack('/transaction/verify/' + encodeURIComponent(ref));
  if (d.status !== 'success' || d.currency !== 'GHS' || d.amount < a.fee * 100) return false;
  run('UPDATE apps SET paid=1, withdrawn=0 WHERE id=?', a.id);
  return true;
}

// Sessions
const cookie = (split, fallback) => ({ httpOnly: true, secure: PROD, sameSite: PROD && split.length ? 'none' : fallback, path: '/' });
const userCookie = cookie(FRONTENDS, 'lax'), adminCookie = cookie(ADMINS, 'strict');
function startSession(res, id) {
  const token = crypto.randomBytes(32).toString('hex');
  run('INSERT INTO sessions VALUES(?,?,?)', token, id, Date.now() + 7 * 864e5);
  res.cookie('sid', token, { ...userCookie, maxAge: 7 * 864e5 });
}
const token = req => (req.headers.cookie || '').match(/(?:^|; )sid=([a-f0-9]{64})/)?.[1] || '';
function auth(req, res, next) {
  const s = get('SELECT user_id FROM sessions WHERE token=? AND expires>?', token(req), Date.now());
  if (!s) return res.status(401).json({ error: 'Please log in.' });
  req.uid = s.user_id; next();
}
const tries = new Map();
function limit(req, res, next) {
  const ip = PROXY_SECRET && req.get('x-proxy-secret') === PROXY_SECRET ? req.get('x-client-ip') || req.ip : req.ip;
  const now = Date.now(), t = tries.get(ip);
  if (!t || t.until < now) tries.set(ip, { n: 1, until: now + 9e5 });
  else if (++t.n > 20) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
  next();
}
const clean = v => String(v || '').trim().toLowerCase().replace(/[\s()-]/g, '').replace(/^\+?233(?=\d{9}$)/, '0');
const scrypt = (pw, salt) => new Promise((ok, no) => crypto.scrypt(pw, salt, 64, (e, k) => e ? no(e) : ok(k)));

app.post('/api/signup', limit, async (req, res) => {
  const login = clean(req.body.login), pw = String(req.body.password || '');
  if (!/^(\S+@\S+\.\S+|\+?\d{9,15})$/.test(login)) return res.status(400).json({ error: 'Enter a valid email or phone number.' });
  if (pw.length < 8 || pw.length > 200) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  const salt = crypto.randomBytes(16).toString('hex'), hash = (await scrypt(pw, salt)).toString('hex');
  if (get('SELECT 1 FROM users WHERE login=?', login)) return res.status(409).json({ error: 'Account already exists. Log in instead.' });
  startSession(res, run('INSERT INTO users(login,salt,hash) VALUES(?,?,?)', login, salt, hash).lastInsertRowid);
  res.json({ ok: true });
});
app.post('/api/login', limit, async (req, res) => {
  const pwIn = String(req.body.password || '');
  if (!clean(req.body.login) || !pwIn || pwIn.length > 200) return res.status(400).json({ error: 'Enter your email or phone number and password.' });
  const u = get('SELECT * FROM users WHERE login=?', clean(req.body.login));
  const ok = u && crypto.timingSafeEqual(await scrypt(String(req.body.password || ''), u.salt), Buffer.from(u.hash, 'hex'));
  if (!ok) return res.status(401).json({ error: 'Wrong login or password.' });
  startSession(res, u.id); res.json({ ok: true });
});
app.post('/api/logout', (req, res) => { run('DELETE FROM sessions WHERE token=?', token(req)); res.clearCookie('sid', userCookie).json({ ok: true }); });

app.get('/api/jobs', (req, res) => {
  const out = { intl: [], local: [] };
  for (const r of all('SELECT grp, body FROM jobs')) out[r.grp].push(JSON.parse(r.body));
  res.json({ jobs: out, fees: FEES });
});
app.get('/api/me', auth, (req, res) => {
  const data = JSON.parse(get('SELECT data FROM users WHERE id=?', req.uid).data);
  const apps = all('SELECT * FROM apps WHERE user_id=? AND paid=1 AND withdrawn=0 ORDER BY id DESC', req.uid)
    .map(a => ({ key: String(a.id), id: a.job_id, status: a.status, cv: a.cv_name,
      at: new Date(a.created + 'Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }));
  res.json({ saved: data.saved || [], p: data.p || {}, apps });
});
app.put('/api/me', auth, (req, res) => {
  run('UPDATE users SET data=? WHERE id=?', JSON.stringify({ saved: req.body.saved, p: req.body.p }), req.uid);
  res.json({ ok: true });
});

// Apply and pay
const upload = multer({
  storage: multer.diskStorage({ destination: UP, filename: (q, f, cb) => cb(null, crypto.randomUUID() + path.extname(f.originalname).toLowerCase()) }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 20 },
  fileFilter: (q, f, cb) => cb(null, /\.(pdf|docx?)$/i.test(f.originalname))
});
app.post('/api/apply', auth, upload.single('cv'), async (req, res) => {
  const drop = () => req.file && fs.rmSync(req.file.path, { force: true });
  const fail = (code, error) => { drop(); res.status(code).json({ error }); };
  const { jobId, name, email, phone, address, gender, note, extra } = req.body;
  const j = job(jobId);
  if (!isLive(j)) return fail(400, 'This job is closed.');
  if (!req.file || !name || !phone || !address || !/^\S+@\S+\.\S+$/.test(email || '')) return fail(400, 'Fill in every field and attach a PDF or Word CV.');
  if (!PSK && (PROD || DEV_FAKE_PAY !== '1')) return fail(503, 'Payments are not set up yet.');
  let a = get('SELECT * FROM apps WHERE user_id=? AND job_id=? AND (withdrawn=0 OR paid=1)', req.uid, jobId);
  if (a?.paid) return fail(409, a.withdrawn ? 'You withdrew this application. Contact support.' : 'You already applied.');
  const fee = FEES[jobId[0] === 'i' ? 1 : 0];
  const vals = [JSON.stringify({ name, email, phone, address, gender, note, extra }), req.file.filename, req.file.originalname, fee];
  if (a) { run('UPDATE apps SET form=?, cv_file=?, cv_name=?, fee=? WHERE id=?', ...vals, a.id); fs.rmSync(path.join(UP, a.cv_file), { force: true }); }
  else a = { id: run('INSERT INTO apps(form,cv_file,cv_name,fee,user_id,job_id) VALUES(?,?,?,?,?,?)', ...vals, req.uid, jobId).lastInsertRowid };
  if (!PSK) { run('UPDATE apps SET paid=1 WHERE id=?', a.id); return res.json({ url: null }); }
  const reference = 'mj-' + a.id + '-' + crypto.randomBytes(6).toString('hex');
  run('INSERT INTO payments VALUES(?,?)', reference, a.id);
  let d;
  try { d = await paystack('/transaction/initialize', { email, amount: fee * 100, currency: 'GHS', reference, callback_url: BASE_URL + '/pay/callback' }); }
  catch (e) { console.error(e); return res.status(502).json({ error: 'Could not start the payment. Please try again.' }); }
  res.json({ url: d.authorization_url });
});
app.get('/pay/callback', async (req, res) => {
  const ok = await verify(req.query.reference);
  res.redirect((FRONTENDS[0] || '') + '/?paid=' + (ok ? 1 : 0) + '#intl-apps');
});
app.delete('/api/applications/:jobId', auth, (req, res) => {
  run('UPDATE apps SET withdrawn=1 WHERE user_id=? AND job_id=?', req.uid, req.params.jobId); res.json({ ok: true });
});

// Admin: own login, own cookie, own session table
db.exec('CREATE TABLE IF NOT EXISTS admin_sessions(token TEXT PRIMARY KEY, expires INTEGER)');
const same = (x, y) => crypto.timingSafeEqual(...[x, y].map(v => crypto.createHash('sha256').update(String(v || '')).digest()));
const adminToken = req => (req.headers.cookie || '').match(/(?:^|; )asid=([a-f0-9]{64})/)?.[1] || '';
app.post('/api/admin/login', limit, (req, res) => {
  const okEmail = same(req.body.email, ADMIN_EMAIL), okPw = same(req.body.password, ADMIN_PASSWORD);
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !okEmail || !okPw) return res.status(401).json({ error: 'Wrong email or password.' });
  const t = crypto.randomBytes(32).toString('hex');
  run('INSERT INTO admin_sessions VALUES(?,?)', t, Date.now() + 8 * 36e5);
  res.cookie('asid', t, { ...adminCookie, maxAge: 8 * 36e5 }).json({ ok: true });
});
app.use('/api/admin', (req, res, next) => get('SELECT 1 FROM admin_sessions WHERE token=? AND expires>?', adminToken(req), Date.now()) ? next() : res.status(401).json({ error: 'Please log in.' }));
app.post('/api/admin/logout', (req, res) => { run('DELETE FROM admin_sessions WHERE token=?', adminToken(req)); res.clearCookie('asid', adminCookie).json({ ok: true }); });
app.get('/api/admin/overview', (req, res) => res.json({
  statuses: STATUSES,
  users: get('SELECT COUNT(*) n FROM users').n,
  revenue: get('SELECT COALESCE(SUM(fee),0) n FROM apps WHERE paid=1').n,
  jobs: all('SELECT body FROM jobs').map(r => JSON.parse(r.body)),
  apps: all('SELECT id, job_id, form, fee, status, withdrawn, created FROM apps WHERE paid=1 ORDER BY id DESC')
    .map(({ form, ...a }) => ({ ...a, ...JSON.parse(form), job: job(a.job_id)?.t || a.job_id }))
}));
app.get('/api/admin/applications/:id/cv', (req, res) => {
  const a = get('SELECT * FROM apps WHERE id=?', req.params.id);
  a ? res.download(path.join(UP, a.cv_file), a.cv_name) : res.sendStatus(404);
});
app.patch('/api/admin/applications/:id', (req, res) => {
  if (!STATUSES.includes(req.body.status)) return res.status(400).json({ error: STATUSES });
  run('UPDATE apps SET status=? WHERE id=?', req.body.status, req.params.id); res.json({ ok: true });
});
app.put('/api/admin/jobs/:id', (req, res) => {
  const id = req.params.id;
  if (!/^[il][\w]{1,20}$/.test(id)) return res.status(400).json({ error: 'Id must start with i or l' });
  const j = { pub: new Date().toISOString().slice(0, 10), ...job(id), ...req.body, id };
  if (['t', 'co', 'loc', 'cat', 'type', 'pay', 'd'].some(k => typeof j[k] !== 'string' || !j[k].trim())) return res.status(400).json({ error: 'Fill in all job fields.' });
  run('INSERT OR REPLACE INTO jobs VALUES(?,?,?)', id, id[0] === 'i' ? 'intl' : 'local', JSON.stringify(j));
  res.json({ ok: true });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'No such API endpoint.' }));
// Serve the pages from here only when they have no service of their own (local development)
if (!ADMINS.length) app.use('/admin', express.static(path.join(__dirname, '../admin')));
if (!FRONTENDS.length) app.use(express.static(path.join(__dirname, '../frontend')));
else app.get('/', (req, res) => res.json({ service: '2 Million Jobs API', health: '/api/health' }));
app.use((err, req, res, next) => { console.error(err); const status = err.name === 'MulterError' ? 400 : err.status || 500;
  res.status(status).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'CV is larger than 5 MB.' : status < 500 ? 'The request was not valid.' : 'Something went wrong. Please try again.' }); });
app.listen(PORT, '0.0.0.0', () => console.log('Running on ' + BASE_URL));
