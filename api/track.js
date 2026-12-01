// POST /api/track  { events: [...] }          record usage events for the signed-in user
// GET  /api/track?action=history&method=...   recent calculations (with inputs) for the History panel
import { handle, readJson, send, HttpError, clientIp, query } from '../lib/http.js';
import { sql } from '../lib/db.js';
import { requireUser } from '../lib/users.js';
import { markAttendance } from '../lib/sessions.js';

const TYPES = new Set([
  'session_start', 'method_open', 'example', 'calculate', 'clear', 'show_steps', 'save_steps', 'print_steps',
  'plot', 'copy_table', 'import_csv', 'export_csv', 'save_problem', 'open_problem', 'copy_result',
  'download_result', 'restore_history', 'restore_draft', 'error', 'signout', 'equal_weights', 'undo_clear',
  'save_chart',
]);
const METHODS = new Set(['electre1', 'topsis', 'promethee']);
const MAX_EVENTS = 50;
const MAX_PAYLOAD = 256 * 1024;

function cleanEvent(e) {
  if (!e || typeof e !== 'object' || !TYPES.has(e.type)) return null;
  let payload = e.payload && typeof e.payload === 'object' ? e.payload : null;
  if (payload) {
    let json = JSON.stringify(payload);
    if (json.length > MAX_PAYLOAD) {
      // keep the settings and the result, drop the large matrices
      const { tables, steps, ...rest } = payload;
      payload = { ...rest, truncated: true, tablesSize: json.length };
      json = JSON.stringify(payload);
      if (json.length > MAX_PAYLOAD) payload = { truncated: true };
    }
  }
  const t = Date.parse(e.time);
  return {
    type: e.type,
    method: METHODS.has(e.method) ? e.method : null,
    ok: typeof e.ok === 'boolean' ? e.ok : null,
    duration: Number.isFinite(e.duration) ? Math.max(0, Math.min(2147483647, Math.round(e.duration))) : null,
    summary: e.summary ? String(e.summary).slice(0, 500) : null,
    payload,
    session: e.session ? String(e.session).slice(0, 64) : null,
    clientId: e.id ? String(e.id).slice(0, 64) : null,
    time: Number.isFinite(t) && Math.abs(t - Date.now()) < 30 * 86400e3 ? new Date(t).toISOString() : null,
  };
}

export default handle(async (req, res) => {
  const u = await requireUser(req);
  if (req.method === 'GET') {
    const q = query(req);
    if (q.action !== 'history') throw new HttpError(400, 'Unknown action.');
    const params = [u.id];
    let filter = '';
    if (METHODS.has(q.method)) { params.push(q.method); filter = 'AND method = $2'; }
    const { rows } = await sql(
      `SELECT id, method, ok, summary, payload, created_at FROM events
       WHERE user_id = $1 AND type = 'calculate' AND ok = true AND payload IS NOT NULL ${filter}
       ORDER BY created_at DESC LIMIT 40`, params);
    return send(res, 200, { ok: true, items: rows.map((r) => ({ ...r, id: Number(r.id) })) });
  }
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
  const body = await readJson(req);
  const list = Array.isArray(body.events) ? body.events.slice(0, MAX_EVENTS).map(cleanEvent).filter(Boolean) : [];
  const ip = clientIp(req);
  // activity during a live session counts as attendance, and is tagged with the session
  const att = list.length ? await markAttendance(u.id, 'activity', ip) : { session: null };
  const live = att.session?.id ?? null;
  const since = att.session ? new Date(att.session.started_at).getTime() : 0;
  // events queued offline before the session started are not part of it
  const tag = (e) => (live && (!e.time || Date.parse(e.time) >= since - 60e3) ? live : null);
  if (list.length) {
    const ua = String(req.headers['user-agent'] || '').slice(0, 300);
    const values = [];
    const params = [];
    list.forEach((e, i) => {
      const b = i * 13;
      values.push(`(${Array.from({ length: 13 }, (_, k) => `$${b + k + 1}`).join(',')})`);
      params.push(u.id, e.type, e.method, e.ok, e.duration, e.summary, e.payload ? JSON.stringify(e.payload) : null, e.session, e.time, ip, ua, e.clientId, tag(e));
    });
    // client_id makes retries safe: an event delivered twice is stored once
    await sql(`INSERT INTO events (user_id, type, method, ok, duration_ms, summary, payload, session_id, client_time, ip, ua, client_id, class_session_id)
      VALUES ${values.join(',')} ON CONFLICT (client_id) DO NOTHING`, params);
  }
  await sql('UPDATE users SET last_seen_at = now() WHERE id = $1', [u.id]);
  send(res, 200, { ok: true, stored: list.length });
});
