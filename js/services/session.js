// Signed-in user session. "Remember me" keeps it in localStorage, otherwise sessionStorage.
import { store } from './store.js';
import { api, ApiError } from './api.js';

const KEY = 'dma.session.v1';
let current = null; // { token, user, remember }
const listeners = new Set();
// Live class session announced by the server (not stored: it is re-checked on every visit)
let live = null;
const liveListeners = new Set();
function setLive(next, firstTime = false) {
  const changed = (live?.id ?? null) !== (next?.id ?? null) || live?.name !== next?.name;
  live = next ? { id: next.id, name: next.name, started_at: next.started_at } : null;
  if (changed || firstTime) liveListeners.forEach((f) => f(live, { firstTime: !!(next && (firstTime || next.firstTime)) }));
}

export const session = {
  get user() { return current?.user ?? null; },
  get token() { return current?.token ?? null; },
  get live() { return live; },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  onLive(fn) { liveListeners.add(fn); return () => liveListeners.delete(fn); },

  load() {
    current = store.get(KEY, 'local') || store.get(KEY, 'session');
    return current;
  },
  save(token, user, remember = current?.remember ?? true) {
    current = { token, user, remember };
    store.remove(KEY, remember ? 'session' : 'local');
    store.set(KEY, current, remember ? 'local' : 'session');
    listeners.forEach((f) => f(current));
  },
  clear() {
    current = null;
    setLive(null);
    store.remove(KEY, 'local');
    store.remove(KEY, 'session');
    listeners.forEach((f) => f(null));
  },

  /**
   * Check the stored session with the server.
   * Returns 'valid' | 'invalid' | 'offline' (server unreachable: keep working with the cached session).
   */
  async verify() {
    if (!current?.token) return 'invalid';
    try {
      const r = await api('/api/auth', { token: current.token, timeout: 8000, retries: 1 });
      if (r.user) this.save(current.token, r.user);
      setLive(r.live || null, !!r.live?.firstTime);
      return 'valid';
    } catch (e) {
      if (e instanceof ApiError && (e.kind === 'auth' || e.status === 403)) { this.clear(); return 'invalid'; }
      return 'offline';
    }
  },

  async signIn(email, password, remember) {
    const r = await api('/api/auth', { method: 'POST', body: { action: 'signin', email, password } });
    this.save(r.token, r.user, remember);
    setLive(r.live || null, !!r.live?.firstTime);
    return r.user;
  },
  async signUp(fields, remember) {
    const r = await api('/api/auth', { method: 'POST', body: { action: 'signup', ...fields } });
    this.save(r.token, r.user, remember);
    setLive(r.live || null, !!r.live?.firstTime);
    return r.user;
  },
  async updateProfile(name, institute) {
    const r = await api('/api/auth', { method: 'POST', token: this.token, body: { action: 'profile', name, institute } });
    this.save(this.token, r.user);
    return r.user;
  },
  async changePassword(current_, next) {
    const r = await api('/api/auth', { method: 'POST', token: this.token, body: { action: 'password', current: current_, next } });
    this.save(r.token, r.user);
  },
};
