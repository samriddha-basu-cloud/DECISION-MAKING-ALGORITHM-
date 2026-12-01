// Small helpers so the API works both on Vercel (Node runtime) and in the local dev server.

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const MAX_BODY = 2 * 1024 * 1024; // 2 MB

export async function readJson(req) {
  let pre;
  try { pre = req.body; } catch { throw new HttpError(400, 'Request body must be valid JSON.'); } // Vercel parses lazily and throws on bad JSON
  if (pre !== undefined && pre !== null && typeof pre === 'object' && !Buffer.isBuffer(pre)) return pre;
  if (typeof pre === 'string') return parse(pre);
  if (Buffer.isBuffer(pre)) return parse(pre.toString('utf8'));
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Request is too large.');
    chunks.push(chunk);
  }
  return parse(Buffer.concat(chunks).toString('utf8'));
}

function parse(text) {
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' ? v : {};
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON.');
  }
}

export function query(req) {
  if (req.query) return req.query;
  const u = new URL(req.url, 'http://localhost');
  return Object.fromEntries(u.searchParams);
}

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

export function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  const ip = (Array.isArray(fwd) ? fwd[0] : fwd || '').split(',')[0].trim() || req.headers['x-real-ip'] || req.socket?.remoteAddress || '';
  return String(ip).slice(0, 64);
}

export function bearer(req) {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1].trim() : '';
}

/** Wrap a handler: consistent JSON errors, no stack traces leaked. */
export function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { ok: false, error: e.message, ...e.extra });
      if (e && e.code === 'NO_DATABASE') return send(res, 503, { ok: false, error: 'The account service is not set up yet. Please try again later.', code: 'NO_DATABASE' });
      if (e && (e.code === 'ECONNREFUSED' || e.code === 'ETIMEDOUT' || e.code === '57P01' || /connect|timeout/i.test(e.message || ''))) {
        console.error('DB connection problem', e.message);
        return send(res, 503, { ok: false, error: 'The account service is temporarily unavailable. Please try again in a moment.', code: 'DB_UNAVAILABLE' });
      }
      console.error(e);
      return send(res, 500, { ok: false, error: 'Something went wrong on the server. Please try again.' });
    }
  };
}
