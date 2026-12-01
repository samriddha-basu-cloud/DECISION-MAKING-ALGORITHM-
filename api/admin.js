// Admin API (all actions except "login" need an admin Bearer token)
// POST { action: 'login' | 'setStatus' | 'resetPassword' | 'deleteUser' | 'updateUser' | 'deleteEvent'
//        | 'startSession' | 'endSession' | 'renameSession' | 'deleteSession' }
// GET  ?action=overview | users | user | events | event | export | sessions | session
import { handle, readJson, send, HttpError, clientIp, query } from '../lib/http.js';
import { sql, rateLimited, recordAttempt, clearAttempts } from '../lib/db.js';
import { verifyAdminPassword, signToken, hashPassword, temporaryPassword } from '../lib/security.js';
import { requireAdmin, ADMIN_TTL } from '../lib/users.js';
import { liveSession, forgetLiveSession } from '../lib/sessions.js';
import { checkName, checkInstitute, checkEmail, clean, normalizeEmail } from '../js/shared/validate.js';

const int = (v, d, lo, hi) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const TEXT_KEYS = new Set(['name', 'email', 'institute', 'summary', 'ip', 'signup_ip', 'signup_ua', 'ua', 'type', 'method', 'status', 'session_id', 'favourite_method', 'via', 'methods']);
// Postgres returns bigint/numeric as strings; convert counts back to numbers.
const num = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'string' && !TEXT_KEYS.has(k) && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v]));

async function overview(q) {
  const days = int(q.days, 30, 7, 365);
  const [totals, series, methods, institutes, types, topUsers, recent, sizes, hours] = await Promise.all([
    sql(`SELECT
        (SELECT count(*) FROM users) AS users,
        (SELECT count(*) FROM users WHERE status <> 'active') AS disabled,
        (SELECT count(*) FROM users WHERE created_at > now() - interval '7 days') AS new_users_7d,
        (SELECT count(DISTINCT user_id) FROM events WHERE created_at > now() - interval '1 day') AS active_1d,
        (SELECT count(DISTINCT user_id) FROM events WHERE created_at > now() - interval '7 days') AS active_7d,
        (SELECT count(DISTINCT user_id) FROM events WHERE created_at > now() - interval '30 days') AS active_30d,
        (SELECT count(*) FROM events WHERE type = 'calculate') AS calculations,
        (SELECT count(*) FROM events WHERE type = 'calculate' AND ok) AS calculations_ok,
        (SELECT count(*) FROM events WHERE type = 'calculate' AND created_at > now() - interval '7 days') AS calculations_7d,
        (SELECT count(*) FROM events WHERE type = 'error') AS errors,
        (SELECT count(*) FROM events WHERE type = 'error' AND created_at > now() - interval '7 days') AS errors_7d,
        (SELECT count(*) FROM events WHERE type IN ('signin','session_start')) AS sessions,
        (SELECT count(DISTINCT institute) FROM users) AS institutes`),
    // daily buckets in India time
    sql(`WITH days AS (
        SELECT generate_series((now() AT TIME ZONE 'Asia/Kolkata')::date - ($1::int - 1), (now() AT TIME ZONE 'Asia/Kolkata')::date, interval '1 day')::date AS day)
      SELECT d.day,
        (SELECT count(*) FROM users u WHERE (u.created_at AT TIME ZONE 'Asia/Kolkata')::date = d.day) AS signups,
        (SELECT count(*) FROM events e WHERE e.type = 'calculate' AND (e.created_at AT TIME ZONE 'Asia/Kolkata')::date = d.day) AS calculations,
        (SELECT count(DISTINCT user_id) FROM events e WHERE (e.created_at AT TIME ZONE 'Asia/Kolkata')::date = d.day) AS active
      FROM days d ORDER BY d.day`, [days]),
    sql(`SELECT method, count(*) AS runs, count(*) FILTER (WHERE ok) AS ok, count(*) FILTER (WHERE NOT ok) AS failed,
        round(avg(duration_ms))::int AS avg_ms, count(DISTINCT user_id) AS users
      FROM events WHERE type = 'calculate' AND method IS NOT NULL GROUP BY method ORDER BY runs DESC`),
    sql(`SELECT u.institute, count(DISTINCT u.id) AS users, count(e.id) AS calculations
      FROM users u LEFT JOIN events e ON e.user_id = u.id AND e.type = 'calculate'
      GROUP BY u.institute ORDER BY users DESC, calculations DESC LIMIT 10`),
    sql(`SELECT type, count(*) AS n FROM events GROUP BY type ORDER BY n DESC`),
    sql(`SELECT u.id, u.name, u.email, u.institute, count(e.id) AS calculations, max(e.created_at) AS last_run
      FROM users u JOIN events e ON e.user_id = u.id AND e.type = 'calculate'
      GROUP BY u.id ORDER BY calculations DESC LIMIT 10`),
    sql(`SELECT e.id, e.type, e.method, e.ok, e.summary, e.created_at, u.name, u.email
      FROM events e LEFT JOIN users u ON u.id = e.user_id ORDER BY e.created_at DESC LIMIT 15`),
    sql(`SELECT method, round(avg((payload->>'alternatives')::numeric), 1) AS alternatives, round(avg((payload->>'criteria')::numeric), 1) AS criteria,
        round(avg((payload->>'subgroups')::numeric), 1) AS subgroups, round(avg((payload->>'decisionMakers')::numeric), 1) AS decision_makers,
        max((payload->>'alternatives')::int) AS max_alternatives
      FROM events WHERE type = 'calculate' AND payload ? 'alternatives' AND method IS NOT NULL GROUP BY method`),
    sql(`SELECT extract(hour FROM created_at AT TIME ZONE 'Asia/Kolkata')::int AS hour, count(*) AS n
      FROM events WHERE type = 'calculate' GROUP BY 1 ORDER BY 1`),
  ]);
  return {
    totals: num(totals.rows[0]),
    series: series.rows.map(num),
    methods: methods.rows.map(num),
    institutes: institutes.rows.map(num),
    types: types.rows.map(num),
    topUsers: topUsers.rows.map(num),
    recent: recent.rows.map(num),
    sizes: sizes.rows.map(num),
    hours: hours.rows.map(num),
  };
}

const USER_SORT = { name: 'u.name', email: 'u.email', institute: 'u.institute', created_at: 'u.created_at', last_seen_at: 'u.last_seen_at', login_count: 'u.login_count', calculations: 'calculations' };

async function users(q) {
  const page = int(q.page, 1, 1, 100000);
  const size = int(q.size, 25, 5, 200);
  const sort = USER_SORT[q.sort] || 'u.created_at';
  const dir = q.dir === 'asc' ? 'ASC' : 'DESC';
  const params = [];
  let where = 'TRUE';
  if (q.q) { params.push(`%${String(q.q).slice(0, 100)}%`); where += ` AND (u.name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR u.institute ILIKE $${params.length})`; }
  if (q.status === 'active' || q.status === 'disabled') { params.push(q.status); where += ` AND u.status = $${params.length}`; }
  const total = await sql(`SELECT count(*)::int AS n FROM users u WHERE ${where}`, params);
  params.push(size, (page - 1) * size);
  const { rows } = await sql(`SELECT u.id, u.name, u.institute, u.email, u.status, u.login_count, u.created_at, u.last_login_at, u.last_seen_at,
      (SELECT count(*) FROM events e WHERE e.user_id = u.id AND e.type = 'calculate') AS calculations,
      (SELECT count(*) FROM events e WHERE e.user_id = u.id AND e.type = 'error') AS errors,
      (SELECT mode() WITHIN GROUP (ORDER BY method) FROM events e WHERE e.user_id = u.id AND e.type = 'calculate') AS favourite_method
    FROM users u WHERE ${where} ORDER BY ${sort} ${dir} NULLS LAST, u.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  return { total: total.rows[0].n, page, size, items: rows.map(num) };
}

async function user(q) {
  const id = int(q.id, 0, 0, Number.MAX_SAFE_INTEGER);
  const { rows } = await sql(`SELECT id, name, institute, email, status, login_count, created_at, last_login_at, last_seen_at, signup_ip, signup_ua FROM users WHERE id = $1`, [id]);
  if (!rows[0]) throw new HttpError(404, 'User not found.');
  const [methods, types] = await Promise.all([
    sql(`SELECT method, count(*) AS runs, count(*) FILTER (WHERE ok) AS ok FROM events WHERE user_id = $1 AND type = 'calculate' GROUP BY method`, [id]),
    sql(`SELECT type, count(*) AS n FROM events WHERE user_id = $1 GROUP BY type ORDER BY n DESC`, [id]),
  ]);
  return { user: num(rows[0]), methods: methods.rows.map(num), types: types.rows.map(num) };
}

function eventFilter(q) {
  const params = [];
  let where = 'TRUE';
  const add = (cond, v) => { params.push(v); where += ` AND ${cond.replace('?', `$${params.length}`)}`; };
  if (q.type) add('e.type = ?', String(q.type));
  if (q.method) add('e.method = ?', String(q.method));
  if (q.user) add('e.user_id = ?', int(q.user, 0, 0, Number.MAX_SAFE_INTEGER));
  if (q.session) add('e.class_session_id = ?', int(q.session, 0, 0, Number.MAX_SAFE_INTEGER));
  if (q.ok === 'true' || q.ok === 'false') add('e.ok = ?', q.ok === 'true');
  if (q.from && !Number.isNaN(Date.parse(q.from))) add('e.created_at >= ?', new Date(q.from).toISOString());
  if (q.to && !Number.isNaN(Date.parse(q.to))) add('e.created_at < ?', new Date(Date.parse(q.to) + 86400e3).toISOString());
  if (q.q) {
    params.push(`%${String(q.q).slice(0, 100)}%`);
    const p = `$${params.length}`;
    where += ` AND (e.summary ILIKE ${p} OR u.email ILIKE ${p} OR u.name ILIKE ${p} OR u.institute ILIKE ${p})`;
  }
  return { where, params };
}

async function events(q) {
  const page = int(q.page, 1, 1, 100000);
  const size = int(q.size, 50, 10, 200);
  const { where, params } = eventFilter(q);
  const total = await sql(`SELECT count(*)::int AS n FROM events e LEFT JOIN users u ON u.id = e.user_id WHERE ${where}`, params);
  params.push(size, (page - 1) * size);
  const { rows } = await sql(`SELECT e.id, e.user_id, e.type, e.method, e.ok, e.duration_ms, e.summary, e.created_at, e.ip, (e.payload IS NOT NULL) AS has_payload,
      u.name, u.email, u.institute
    FROM events e LEFT JOIN users u ON u.id = e.user_id WHERE ${where}
    ORDER BY e.created_at DESC, e.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  return { total: total.rows[0].n, page, size, items: rows.map(num) };
}

async function event(q) {
  const { rows } = await sql(`SELECT e.*, u.name, u.email, u.institute FROM events e LEFT JOIN users u ON u.id = e.user_id WHERE e.id = $1`, [int(q.id, 0, 0, Number.MAX_SAFE_INTEGER)]);
  if (!rows[0]) throw new HttpError(404, 'Event not found.');
  return { event: num(rows[0]) };
}

/* ---------------- class sessions & attendance */
const sessionName = (v) => {
  const name = clean(v);
  if (name.length < 2) throw new HttpError(400, 'Give the session a name of at least 2 characters, for example "MBA Batch A – Lab 3".', { field: 'name' });
  if (name.length > 100) throw new HttpError(400, 'Session name must be 100 characters or fewer.', { field: 'name' });
  return name;
};

const SESSION_COLS = `s.id, s.name, s.started_at, s.ended_at, (s.ended_at IS NULL) AS live,
  extract(epoch FROM (coalesce(s.ended_at, now()) - s.started_at))::int AS seconds,
  (SELECT count(*) FROM attendance a WHERE a.session_id = s.id) AS attendees,
  (SELECT count(*) FROM events e WHERE e.class_session_id = s.id) AS events,
  (SELECT count(*) FROM events e WHERE e.class_session_id = s.id AND e.type = 'calculate') AS calculations`;

async function sessions(q) {
  const page = int(q.page, 1, 1, 100000);
  const size = int(q.size, 20, 5, 100);
  const total = await sql('SELECT count(*)::int AS n FROM class_sessions');
  const { rows } = await sql(`SELECT ${SESSION_COLS} FROM class_sessions s ORDER BY s.started_at DESC LIMIT $1 OFFSET $2`, [size, (page - 1) * size]);
  const live = rows.find((r) => r.live) || (await sql(`SELECT ${SESSION_COLS} FROM class_sessions s WHERE s.ended_at IS NULL`)).rows[0] || null;
  return { total: total.rows[0].n, page, size, items: rows.map(num), live: live ? num(live) : null };
}

const ATTENDANCE_SQL = `SELECT u.id AS user_id, u.name, u.email, u.institute, a.first_seen_at, a.last_seen_at, a.via,
    (SELECT count(*) FROM events e WHERE e.class_session_id = a.session_id AND e.user_id = a.user_id AND e.type NOT IN ('signin', 'signup', 'session_start')) AS actions,
    (SELECT count(*) FROM events e WHERE e.class_session_id = a.session_id AND e.user_id = a.user_id AND e.type = 'calculate') AS calculations,
    (SELECT string_agg(DISTINCT e.method, ', ') FROM events e WHERE e.class_session_id = a.session_id AND e.user_id = a.user_id AND e.type = 'calculate') AS methods
  FROM attendance a JOIN users u ON u.id = a.user_id WHERE a.session_id = $1`;

async function sessionDetail(q) {
  const id = int(q.id, 0, 0, Number.MAX_SAFE_INTEGER);
  const s = await sql(`SELECT ${SESSION_COLS} FROM class_sessions s WHERE s.id = $1`, [id]);
  if (!s.rows[0]) throw new HttpError(404, 'Session not found. It may have been deleted.');
  const [att, methods] = await Promise.all([
    sql(`${ATTENDANCE_SQL} ORDER BY a.first_seen_at ASC`, [id]),
    sql(`SELECT method, count(*) AS runs, count(*) FILTER (WHERE ok) AS ok, count(DISTINCT user_id) AS users
      FROM events WHERE class_session_id = $1 AND type = 'calculate' AND method IS NOT NULL GROUP BY method ORDER BY runs DESC`, [id]),
  ]);
  return { session: num(s.rows[0]), attendance: att.rows.map(num), methods: methods.rows.map(num) };
}

const csvCell = (v) => {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // avoid formula injection in Excel
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows, cols) => [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\r\n');

async function exportData(req, res, q) {
  if (q.what === 'users') {
    const { rows } = await sql(`SELECT u.id, u.name, u.institute, u.email, u.status, u.login_count, u.created_at, u.last_login_at, u.last_seen_at,
        (SELECT count(*) FROM events e WHERE e.user_id = u.id AND e.type = 'calculate') AS calculations
      FROM users u ORDER BY u.created_at DESC`);
    return send(res, 200, toCsv(rows, ['id', 'name', 'institute', 'email', 'status', 'login_count', 'calculations', 'created_at', 'last_login_at', 'last_seen_at']),
      { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="dma-users.csv"' });
  }
  if (q.what === 'events') {
    const { where, params } = eventFilter(q);
    const withInputs = q.inputs === '1';
    const { rows } = await sql(`SELECT e.id, e.created_at, u.name, u.email, u.institute, e.type, e.method, e.ok, e.duration_ms, e.summary${withInputs ? ', e.payload' : ''}
      FROM events e LEFT JOIN users u ON u.id = e.user_id WHERE ${where} ORDER BY e.created_at DESC LIMIT 50000`, params);
    const cols = ['id', 'created_at', 'name', 'email', 'institute', 'type', 'method', 'ok', 'duration_ms', 'summary'];
    if (withInputs) cols.push('payload');
    return send(res, 200, toCsv(rows, cols), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="dma-activity.csv"' });
  }
  if (q.what === 'attendance') {
    const id = int(q.session, 0, 0, Number.MAX_SAFE_INTEGER);
    const s = await sql('SELECT id, name, started_at, ended_at FROM class_sessions WHERE id = $1', [id]);
    if (!s.rows[0]) throw new HttpError(404, 'Session not found.');
    const ist = (col) => `to_char(${col} AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS')`;
    const { rows } = await sql(`SELECT $2::text AS session, x.name, x.email, x.institute,
        ${ist('x.first_seen_at')} AS time, ${ist('x.last_seen_at')} AS last_active,
        CASE x.via WHEN 'signin' THEN 'Signed in' WHEN 'signup' THEN 'Signed up' WHEN 'open' THEN 'Opened the app' ELSE 'Was active' END AS joined_by,
        x.actions, x.calculations, coalesce(x.methods, '') AS methods,
        ${ist('$3::timestamptz')} AS session_started, coalesce(${ist('$4::timestamptz')}, 'Still running') AS session_ended
      FROM (${ATTENDANCE_SQL}) x ORDER BY x.first_seen_at ASC`, [id, s.rows[0].name, s.rows[0].started_at, s.rows[0].ended_at]);
    const PRETTY = { electre1: 'ELECTRE-1', topsis: 'TOPSIS', promethee: 'PROMETHEE' };
    rows.forEach((r) => { r.methods = r.methods ? r.methods.split(', ').map((m) => PRETTY[m] || m).join('; ') : ''; });
    const header = ['Session name', 'Name', 'Email', 'Institute', 'Time (IST)', 'Last active (IST)', 'Joined by', 'Actions', 'Calculations', 'Methods used', 'Session started (IST)', 'Session ended (IST)'];
    const cols = ['session', 'name', 'email', 'institute', 'time', 'last_active', 'joined_by', 'actions', 'calculations', 'methods', 'session_started', 'session_ended'];
    const csv = [header.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\r\n');
    const slug = s.rows[0].name.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || `session-${id}`;
    return send(res, 200, `\uFEFF${csv}`, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="attendance-${slug}.csv"` });
  }
  throw new HttpError(400, 'Unknown export.');
}

export default handle(async (req, res) => {
  if (req.method === 'POST') {
    const body = await readJson(req);
    if (body.action === 'login') {
      const ip = clientIp(req);
      const wait = await rateLimited(`admin:${ip}`, 10, 900);
      if (wait) throw new HttpError(429, `Too many failed attempts. Try again in ${Math.ceil(wait / 60)} minute(s).`);
      if (!(await verifyAdminPassword(String(body.password ?? '').slice(0, 200)))) {
        await recordAttempt(`admin:${ip}`);
        throw new HttpError(401, 'Incorrect admin password.', { field: 'password' });
      }
      await clearAttempts(`admin:${ip}`);
      return send(res, 200, { ok: true, token: signToken({ role: 'admin' }, ADMIN_TTL) });
    }
    requireAdmin(req);
    const id = int(body.id, 0, 0, Number.MAX_SAFE_INTEGER);
    switch (body.action) {
      case 'setStatus': {
        const status = body.status === 'disabled' ? 'disabled' : 'active';
        const r = await sql('UPDATE users SET status = $1, token_version = token_version + 1 WHERE id = $2', [status, id]);
        if (!r.rowCount) throw new HttpError(404, 'User not found.');
        return send(res, 200, { ok: true });
      }
      case 'resetPassword': {
        const temp = temporaryPassword();
        const r = await sql('UPDATE users SET password_hash = $1, token_version = token_version + 1 WHERE id = $2', [await hashPassword(temp), id]);
        if (!r.rowCount) throw new HttpError(404, 'User not found.');
        return send(res, 200, { ok: true, password: temp });
      }
      case 'updateUser': {
        const name = clean(body.name), institute = clean(body.institute), email = normalizeEmail(body.email);
        for (const [field, err] of [['name', checkName(name)], ['institute', checkInstitute(institute)], ['email', checkEmail(email)]]) if (err) throw new HttpError(400, err, { field });
        try {
          const r = await sql('UPDATE users SET name = $1, institute = $2, email = $3 WHERE id = $4', [name, institute, email, id]);
          if (!r.rowCount) throw new HttpError(404, 'User not found.');
        } catch (e) {
          if (e.code === '23505') throw new HttpError(409, 'Another account already uses this email.', { field: 'email' });
          throw e;
        }
        return send(res, 200, { ok: true });
      }
      case 'deleteUser': {
        const r = await sql('DELETE FROM users WHERE id = $1', [id]);
        if (!r.rowCount) throw new HttpError(404, 'User not found.');
        return send(res, 200, { ok: true });
      }
      case 'startSession': {
        const name = sessionName(body.name);
        try {
          const { rows } = await sql('INSERT INTO class_sessions (name) VALUES ($1) RETURNING id, name, started_at', [name]);
          forgetLiveSession();
          return send(res, 201, { ok: true, session: num(rows[0]) });
        } catch (e) {
          if (e.code === '23505') {
            const live = await liveSession({ fresh: true });
            throw new HttpError(409, `"${live?.name ?? 'Another session'}" is still running. End it before starting a new one.`);
          }
          throw e;
        }
      }
      case 'endSession': {
        const r = await sql('UPDATE class_sessions SET ended_at = now() WHERE id = $1 AND ended_at IS NULL RETURNING id', [id]);
        forgetLiveSession();
        if (!r.rowCount) throw new HttpError(409, 'This session has already ended.');
        return send(res, 200, { ok: true });
      }
      case 'renameSession': {
        const r = await sql('UPDATE class_sessions SET name = $1 WHERE id = $2', [sessionName(body.name), id]);
        forgetLiveSession();
        if (!r.rowCount) throw new HttpError(404, 'Session not found.');
        return send(res, 200, { ok: true });
      }
      case 'deleteSession': {
        const r = await sql('DELETE FROM class_sessions WHERE id = $1', [id]);
        forgetLiveSession();
        if (!r.rowCount) throw new HttpError(404, 'Session not found.');
        return send(res, 200, { ok: true });
      }
      case 'deleteEvent': {
        await sql('DELETE FROM events WHERE id = $1', [id]);
        return send(res, 200, { ok: true });
      }
      default: throw new HttpError(400, 'Unknown action.');
    }
  }
  if (req.method !== 'GET') throw new HttpError(405, 'Method not allowed.');
  requireAdmin(req);
  const q = query(req);
  switch (q.action) {
    case 'overview': return send(res, 200, { ok: true, ...(await overview(q)) });
    case 'users': return send(res, 200, { ok: true, ...(await users(q)) });
    case 'user': return send(res, 200, { ok: true, ...(await user(q)) });
    case 'events': return send(res, 200, { ok: true, ...(await events(q)) });
    case 'event': return send(res, 200, { ok: true, ...(await event(q)) });
    case 'export': return exportData(req, res, q);
    case 'sessions': return send(res, 200, { ok: true, ...(await sessions(q)) });
    case 'session': return send(res, 200, { ok: true, ...(await sessionDetail(q)) });
    default: throw new HttpError(400, 'Unknown action.');
  }
});
