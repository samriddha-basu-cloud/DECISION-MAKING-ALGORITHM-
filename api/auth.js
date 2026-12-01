// POST /api/auth  { action: 'signup' | 'signin' | 'profile' | 'password' }
// GET  /api/auth  -> current user (requires Bearer token)
import { handle, readJson, send, HttpError, clientIp } from '../lib/http.js';
import { sql, rateLimited, recordAttempt, clearAttempts } from '../lib/db.js';
import { hashPassword, verifyPassword } from '../lib/security.js';
import { publicUser, userToken, requireUser } from '../lib/users.js';
import { markAttendance } from '../lib/sessions.js';
import { checkName, checkInstitute, checkEmail, checkPassword, clean, normalizeEmail } from '../js/shared/validate.js';

const fieldError = (field, message) => new HttpError(400, message, { field });

// What the client needs to show the "live session" chip.
const liveInfo = ({ session, firstTime }) => (session ? { id: session.id, name: session.name, started_at: session.started_at, firstTime } : null);

function waitText(sec) {
  const m = Math.ceil(sec / 60);
  return m <= 1 ? 'about a minute' : `${m} minutes`;
}

async function signup(req, res, body) {
  const name = clean(body.name);
  const institute = clean(body.institute);
  const email = normalizeEmail(body.email);
  const password = String(body.password ?? '');
  for (const [field, err] of [['name', checkName(name)], ['institute', checkInstitute(institute)], ['email', checkEmail(email)], ['password', checkPassword(password)]]) {
    if (err) throw fieldError(field, err);
  }
  const ip = clientIp(req);
  const wait = await rateLimited(`signup:${ip}`, 100, 3600);
  if (wait) throw new HttpError(429, `Too many accounts created from this network. Try again in ${waitText(wait)}.`);

  const exists = await sql('SELECT 1 FROM users WHERE email = $1', [email]);
  if (exists.rowCount) throw new HttpError(409, 'An account with this email already exists. Please sign in instead.', { field: 'email' });

  const hash = await hashPassword(password);
  let row;
  try {
    const r = await sql(
      `INSERT INTO users (name, institute, email, password_hash, login_count, last_login_at, last_seen_at, signup_ip, signup_ua)
       VALUES ($1,$2,$3,$4,1,now(),now(),$5,$6) RETURNING *`,
      [name, institute, email, hash, ip, String(req.headers['user-agent'] || '').slice(0, 300)],
    );
    row = r.rows[0];
  } catch (e) {
    if (e.code === '23505') throw new HttpError(409, 'An account with this email already exists. Please sign in instead.', { field: 'email' });
    throw e;
  }
  await recordAttempt(`signup:${ip}`);
  const att = await markAttendance(row.id, 'signup', ip);
  await sql(`INSERT INTO events (user_id, type, ok, summary, ip, ua, class_session_id) VALUES ($1,'signup',true,$2,$3,$4,$5)`,
    [row.id, `${name} (${institute})`, ip, String(req.headers['user-agent'] || '').slice(0, 300), att.session?.id ?? null]);
  send(res, 201, { ok: true, token: userToken(row), user: publicUser(row), live: liveInfo(att) });
}

async function signin(req, res, body) {
  const email = normalizeEmail(body.email);
  const password = String(body.password ?? '');
  const e1 = checkEmail(email);
  if (e1) throw fieldError('email', e1);
  const e2 = checkPassword(password, { forSignIn: true });
  if (e2) throw fieldError('password', e2);

  const ip = clientIp(req);
  const wait = Math.max(await rateLimited(`signin:${ip}`, 100, 900), await rateLimited(`signin:${email}`, 8, 900));
  if (wait) throw new HttpError(429, `Too many failed sign-in attempts. Try again in ${waitText(wait)}.`);

  const { rows } = await sql('SELECT * FROM users WHERE email = $1', [email]);
  const u = rows[0];
  const ok = u ? await verifyPassword(password, u.password_hash) : await verifyPassword(password, 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAA');
  if (!u || !ok) {
    await recordAttempt(`signin:${ip}`);
    await recordAttempt(`signin:${email}`);
    if (!u) throw new HttpError(401, 'No account found with this email. Check the address or sign up.', { field: 'email' });
    throw new HttpError(401, 'Incorrect password. Please try again.', { field: 'password' });
  }
  if (u.status !== 'active') throw new HttpError(403, 'Your account has been disabled. Please contact the administrator.');
  await clearAttempts(`signin:${email}`);
  const r = await sql('UPDATE users SET login_count = login_count + 1, last_login_at = now(), last_seen_at = now() WHERE id = $1 RETURNING *', [u.id]);
  const att = await markAttendance(u.id, 'signin', ip);
  await sql(`INSERT INTO events (user_id, type, ok, ip, ua, class_session_id) VALUES ($1,'signin',true,$2,$3,$4)`,
    [u.id, ip, String(req.headers['user-agent'] || '').slice(0, 300), att.session?.id ?? null]);
  send(res, 200, { ok: true, token: userToken(r.rows[0]), user: publicUser(r.rows[0]), live: liveInfo(att) });
}

async function profile(req, res, body) {
  const u = await requireUser(req);
  const name = clean(body.name);
  const institute = clean(body.institute);
  const e1 = checkName(name); if (e1) throw fieldError('name', e1);
  const e2 = checkInstitute(institute); if (e2) throw fieldError('institute', e2);
  const r = await sql('UPDATE users SET name = $1, institute = $2 WHERE id = $3 RETURNING *', [name, institute, u.id]);
  send(res, 200, { ok: true, user: publicUser(r.rows[0]) });
}

async function password(req, res, body) {
  const u = await requireUser(req);
  const current = String(body.current ?? '');
  const next = String(body.next ?? '');
  if (!current) throw fieldError('current', 'Please enter your current password.');
  const wait = await rateLimited(`pw:${u.id}`, 8, 900);
  if (wait) throw new HttpError(429, `Too many attempts. Try again in ${waitText(wait)}.`);
  if (!(await verifyPassword(current, u.password_hash))) {
    await recordAttempt(`pw:${u.id}`);
    throw fieldError('current', 'Current password is incorrect.');
  }
  const e = checkPassword(next); if (e) throw fieldError('next', e);
  if (next === current) throw fieldError('next', 'New password must be different from the current one.');
  const r = await sql('UPDATE users SET password_hash = $1, token_version = token_version + 1 WHERE id = $2 RETURNING *', [await hashPassword(next), u.id]);
  send(res, 200, { ok: true, token: userToken(r.rows[0]), user: publicUser(r.rows[0]) });
}

export default handle(async (req, res) => {
  if (req.method === 'GET' && String(req.query?.health ?? new URL(req.url, 'http://x').searchParams.get('health')) === '1') {
    const t0 = Date.now();
    await sql('SELECT 1'); // also creates the tables on first use
    return send(res, 200, { ok: true, database: 'ok', ms: Date.now() - t0 });
  }
  if (req.method === 'GET') {
    const u = await requireUser(req);
    await sql('UPDATE users SET last_seen_at = now() WHERE id = $1', [u.id]);
    // called when the app opens and every minute while it is open: counts as being present
    const att = await markAttendance(u.id, 'open', clientIp(req));
    return send(res, 200, { ok: true, user: publicUser(u), live: liveInfo(att) });
  }
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
  const body = await readJson(req);
  switch (body.action) {
    case 'signup': return signup(req, res, body);
    case 'signin': return signin(req, res, body);
    case 'profile': return profile(req, res, body);
    case 'password': return password(req, res, body);
    default: throw new HttpError(400, 'Unknown action.');
  }
});
