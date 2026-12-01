// Postgres access (Neon on Vercel: DATABASE_URL / POSTGRES_URL). Creates the schema on first use.
import pg from 'pg';

// Return DATE columns as 'YYYY-MM-DD' strings instead of shifted JS Dates.
pg.types.setTypeParser(1082, (v) => v);

let pool = null;
let migrated = null;

function connectionString() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || '';
  // pg already treats sslmode=require as verify-full; say so explicitly (same security, no warning)
  return url.replace(/([?&])sslmode=(prefer|require|verify-ca)\b/, '$1sslmode=verify-full');
}

function getPool() {
  const url = connectionString();
  if (!url) {
    const e = new Error('No database configured');
    e.code = 'NO_DATABASE';
    throw e;
  }
  if (!pool) {
    const local = /@(localhost|127\.0\.0\.1)|host=\/|\/tmp/.test(url);
    pool = new pg.Pool({
      connectionString: url,
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 8000,
      ssl: local ? false : { rejectUnauthorized: true },
    });
    pool.on('error', (err) => { console.error('pg pool error', err.message); });
  }
  return pool;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  institute TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  token_version INT NOT NULL DEFAULT 0,
  login_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ,
  signup_ip TEXT,
  signup_ua TEXT
);
CREATE TABLE IF NOT EXISTS events (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  method TEXT,
  ok BOOLEAN,
  duration_ms INT,
  summary TEXT,
  payload JSONB,
  session_id TEXT,
  client_time TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ip TEXT,
  ua TEXT
);
CREATE INDEX IF NOT EXISTS events_user_time ON events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS events_time ON events (created_at DESC);
CREATE INDEX IF NOT EXISTS events_type ON events (type);
ALTER TABLE events ADD COLUMN IF NOT EXISTS client_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS events_client_id ON events (client_id);
CREATE TABLE IF NOT EXISTS auth_attempts (
  id BIGSERIAL PRIMARY KEY,
  key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_attempts_key ON auth_attempts (key, created_at);
CREATE TABLE IF NOT EXISTS class_sessions (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS class_sessions_one_live ON class_sessions ((true)) WHERE ended_at IS NULL;
CREATE TABLE IF NOT EXISTS attendance (
  session_id BIGINT NOT NULL REFERENCES class_sessions(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  via TEXT,
  ip TEXT,
  PRIMARY KEY (session_id, user_id)
);
ALTER TABLE events ADD COLUMN IF NOT EXISTS class_session_id BIGINT REFERENCES class_sessions(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS events_class_session ON events (class_session_id, created_at DESC) WHERE class_session_id IS NOT NULL;
`;

async function migrate() {
  if (!migrated) {
    migrated = getPool().query(SCHEMA).catch((e) => { migrated = null; throw e; });
  }
  return migrated;
}

export async function sql(text, params = []) {
  await migrate();
  return getPool().query(text, params);
}

/** Simple sliding-window limiter stored in Postgres. Returns seconds to wait (0 = allowed). */
export async function rateLimited(key, max, windowSeconds) {
  const { rows } = await sql(
    `SELECT count(*)::int AS n, min(created_at) AS first FROM auth_attempts WHERE key = $1 AND created_at > now() - ($2 || ' seconds')::interval`,
    [key, String(windowSeconds)],
  );
  if (rows[0].n < max) return 0;
  const first = new Date(rows[0].first).getTime();
  return Math.max(1, Math.ceil((first + windowSeconds * 1000 - Date.now()) / 1000));
}

export async function recordAttempt(key) {
  await sql('INSERT INTO auth_attempts (key) VALUES ($1)', [key]);
  // keep the table small
  if (Math.random() < 0.05) await sql(`DELETE FROM auth_attempts WHERE created_at < now() - interval '1 day'`);
}

export async function clearAttempts(key) {
  await sql('DELETE FROM auth_attempts WHERE key = $1', [key]);
}
