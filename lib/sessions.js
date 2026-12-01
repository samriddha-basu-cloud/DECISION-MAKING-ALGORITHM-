// Class sessions run by the admin: while one is live, every signed-in user who opens the app
// is marked present and everything they do is tagged with the session.
import { sql } from './db.js';

let cache = { at: 0, value: null };
const TTL = 3000;

/** The live session { id, name, started_at } or null. Cached briefly per server instance. */
export async function liveSession({ fresh = false } = {}) {
  if (!fresh && Date.now() - cache.at < TTL) return cache.value;
  const { rows } = await sql('SELECT id, name, started_at FROM class_sessions WHERE ended_at IS NULL ORDER BY started_at DESC LIMIT 1');
  const s = rows[0] ? { id: Number(rows[0].id), name: rows[0].name, started_at: rows[0].started_at } : null;
  cache = { at: Date.now(), value: s };
  return s;
}

export function forgetLiveSession() { cache = { at: 0, value: null }; }

/**
 * Mark the user present in the live session (no-op when none is running).
 * Returns { session, firstTime } so the caller can tell the user.
 */
export async function markAttendance(userId, via, ip) {
  const s = await liveSession();
  if (!s) return { session: null, firstTime: false };
  const { rows } = await sql(
    `INSERT INTO attendance (session_id, user_id, via, ip) VALUES ($1, $2, $3, $4)
     ON CONFLICT (session_id, user_id) DO UPDATE SET last_seen_at = now()
     RETURNING (xmax = 0) AS inserted`,
    [s.id, userId, via, ip || null],
  ).catch((e) => {
    // the session was deleted a moment ago
    if (e.code === '23503') { forgetLiveSession(); return { rows: [] }; }
    throw e;
  });
  return { session: rows.length ? s : null, firstTime: !!rows[0]?.inserted };
}
