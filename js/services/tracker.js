// Usage analytics: events are queued (and kept in storage while offline), sent in batches,
// and never block or break the calculator.
import { store } from './store.js';
import { api } from './api.js';
import { session } from './session.js';

const KEY = 'dma.events.v1';
const MAX_QUEUE = 300;
const sessionId = (crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`).slice(0, 36);
let queue = store.get(KEY) || [];
let timer = null;
let due = Infinity;
let sending = false;
let failures = 0;
let onAuthLost = () => {};

function persist() {
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
  if (!store.set(KEY, queue)) {
    // storage full (usually huge matrices): drop the inputs of the oldest events
    queue = queue.map((e, i) => (i < queue.length - 5 ? { ...e, payload: e.payload ? { truncated: true } : undefined } : e));
    store.set(KEY, queue);
  }
}

// keep the earliest deadline so steady activity cannot postpone sending forever
function schedule(ms) {
  const at = Date.now() + ms;
  if (timer && at >= due) return;
  clearTimeout(timer);
  due = at;
  timer = setTimeout(() => { timer = null; due = Infinity; flush(); }, ms);
}
const uid = () => (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);

export function track(type, data = {}) {
  try {
    if (!session.token) return;
    queue.push({ id: uid(), type, time: new Date().toISOString(), session: sessionId, ...data });
    persist();
    schedule(type === 'calculate' || type === 'error' ? 1500 : 5000);
  } catch { /* analytics must never throw */ }
}

export async function flush({ keepalive = false } = {}) {
  if (sending || !queue.length || !session.token) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  sending = true;
  const batch = queue.slice(0, 25);
  try {
    await api('/api/track', { method: 'POST', token: session.token, body: { events: batch }, timeout: 15000, keepalive: keepalive && JSON.stringify(batch).length < 60000 });
    queue = queue.slice(batch.length);
    persist();
    failures = 0;
    if (queue.length) schedule(500);
  } catch (e) {
    if (e.kind === 'auth') { onAuthLost(e); }
    else if (e.kind === 'client' && e.status === 413) { queue = queue.slice(batch.length); persist(); }
    else { failures++; schedule(Math.min(60000, 2000 * 2 ** failures)); }
  } finally {
    sending = false;
  }
}

export function setAuthLostHandler(fn) { onAuthLost = fn; }
export function clearQueue() { queue = []; persist(); }

addEventListener('online', () => schedule(500));
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush({ keepalive: true }); });
addEventListener('pagehide', () => flush({ keepalive: true }));
