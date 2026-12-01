import { sql } from './db.js';
import { verifyToken, signToken } from './security.js';
import { HttpError, bearer } from './http.js';

export const USER_TTL = 30 * 24 * 3600; // 30 days
export const ADMIN_TTL = 12 * 3600;     // 12 hours

export const publicUser = (u) => ({
  id: Number(u.id), name: u.name, institute: u.institute, email: u.email,
  created_at: u.created_at, last_login_at: u.last_login_at, login_count: u.login_count,
});

export const userToken = (u) => signToken({ uid: Number(u.id), v: u.token_version, role: 'user' }, USER_TTL);

/** Resolve the signed-in user from the Authorization header, or throw 401/403. */
export async function requireUser(req) {
  const t = verifyToken(bearer(req));
  if (!t || t.role !== 'user') throw new HttpError(401, 'Your session has expired. Please sign in again.', { code: 'AUTH' });
  const { rows } = await sql('SELECT * FROM users WHERE id = $1', [t.uid]);
  const u = rows[0];
  if (!u || u.token_version !== t.v) throw new HttpError(401, 'Your session has expired. Please sign in again.', { code: 'AUTH' });
  if (u.status !== 'active') throw new HttpError(403, 'Your account has been disabled. Please contact the administrator.', { code: 'DISABLED' });
  return u;
}

export function requireAdmin(req) {
  const t = verifyToken(bearer(req));
  if (!t || t.role !== 'admin') throw new HttpError(401, 'Admin session expired. Please sign in again.', { code: 'AUTH' });
  return t;
}
