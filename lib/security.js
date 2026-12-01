// Password hashing (scrypt), signed session tokens (HMAC-SHA256) and the admin password check.
import crypto from 'node:crypto';

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

// The admin password is fixed (as requested) but only its salted scrypt hash is stored here,
// because this repository is public. Set ADMIN_PASSWORD in Vercel to override it.
const ADMIN_HASH = 'scrypt$16384$8$1$7k3ehOpFWHo9EnRYCH40VA$yuob3EffTz5bwJp3h5xcjxwGneMRPaDz4sPuzbrIzhkPAqDg5cJzTWfaZhMrgK8jngg5PzAQfKtfbhoMhg62VQ';

function scrypt(password, salt, { N, r, p, keylen }) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, { N, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('base64url');
  const key = await scrypt(password, salt, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt}$${key.toString('base64url')}`;
}

export async function verifyPassword(password, stored) {
  try {
    const [algo, N, r, p, salt, hash] = String(stored).split('$');
    if (algo !== 'scrypt') return false;
    const expected = Buffer.from(hash, 'base64url');
    const key = await scrypt(String(password), salt, { N: +N, r: +r, p: +p, keylen: expected.length });
    return key.length === expected.length && crypto.timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

export async function verifyAdminPassword(password) {
  if (process.env.ADMIN_PASSWORD) {
    const a = Buffer.from(String(password));
    const b = Buffer.from(process.env.ADMIN_PASSWORD);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return verifyPassword(password, ADMIN_HASH);
}

function secret() {
  const s = process.env.AUTH_SECRET || process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!s) {
    const e = new Error('No AUTH_SECRET configured');
    e.code = 'NO_DATABASE';
    throw e;
  }
  return crypto.createHash('sha256').update(`dma-auth:${s}`).digest();
}

export function signToken(payload, ttlSeconds) {
  const body = { ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const data = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string' || token.length > 2048) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expected = crypto.createHmac('sha256', secret()).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const body = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!body.exp || body.exp < Math.floor(Date.now() / 1000)) return null;
    return body;
  } catch {
    return null;
  }
}

/** Readable temporary password for admin resets, e.g. "Kite-4821-Moss". */
export function temporaryPassword() {
  const words = ['Kite', 'Moss', 'River', 'Cedar', 'Amber', 'Delta', 'Maple', 'Orbit', 'Pearl', 'Quartz', 'Sigma', 'Tiger'];
  const pick = () => words[crypto.randomInt(words.length)];
  return `${pick()}-${crypto.randomInt(1000, 10000)}-${pick()}`;
}
