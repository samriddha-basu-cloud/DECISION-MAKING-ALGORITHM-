// fetch wrapper: timeouts, safe JSON parsing, retries for transient failures, clear error kinds.
export class ApiError extends Error {
  constructor(message, { status = 0, kind = 'server', field = null, code = null } = {}) {
    super(message);
    this.status = status;
    this.kind = kind;   // 'network' | 'server' | 'client' | 'auth' | 'unavailable'
    this.field = field;
    this.code = code;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function api(path, { method = 'GET', body, token, timeout = 15000, retries = method === 'GET' ? 2 : 0, keepalive = false } = {}) {
  let attempt = 0;
  for (;;) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(path, {
        method,
        headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
        keepalive,
        cache: 'no-store',
      });
      clearTimeout(timer);
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : {}; } catch { data = null; }
      if (res.ok && data) return data;
      if (res.ok && !data) return { ok: true, text };
      const message = data?.error || (res.status === 404 ? 'The service could not be found. Please refresh the page.' : `The server responded with an error (${res.status}).`);
      const kind = res.status === 401 ? 'auth' : res.status === 503 ? 'unavailable' : res.status >= 500 ? 'server' : 'client';
      if ((kind === 'server' || kind === 'unavailable') && attempt < retries) { attempt++; await sleep(600 * attempt); continue; }
      throw new ApiError(message, { status: res.status, kind, field: data?.field ?? null, code: data?.code ?? null });
    } catch (e) {
      clearTimeout(timer);
      if (e instanceof ApiError) throw e;
      if (attempt < retries) { attempt++; await sleep(600 * attempt); continue; }
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      throw new ApiError(
        offline ? 'You appear to be offline. Check your internet connection and try again.'
          : e.name === 'AbortError' ? 'The server took too long to respond. Please try again.'
            : 'Could not reach the server. Please check your connection and try again.',
        { kind: 'network' },
      );
    }
  }
}
