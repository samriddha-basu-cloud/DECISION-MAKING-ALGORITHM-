// Fault-tolerant storage: localStorage / sessionStorage when available, memory otherwise
// (private browsing, disabled cookies, quota exceeded...).
const memory = { local: new Map(), session: new Map() };

function area(kind) {
  try {
    const s = kind === 'session' ? window.sessionStorage : window.localStorage;
    const k = '__dma_probe__';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    return null;
  }
}
const areas = { local: area('local'), session: area('session') };

export const store = {
  get(key, kind = 'local') {
    try {
      const raw = areas[kind] ? areas[kind].getItem(key) : memory[kind].get(key);
      return raw == null ? null : JSON.parse(raw);
    } catch {
      return null;
    }
  },
  set(key, value, kind = 'local') {
    const raw = JSON.stringify(value);
    try {
      if (areas[kind]) areas[kind].setItem(key, raw);
      else memory[kind].set(key, raw);
      return true;
    } catch {
      memory[kind].set(key, raw); // quota exceeded: keep it for this visit at least
      return false;
    }
  },
  remove(key, kind = 'local') {
    try { areas[kind]?.removeItem(key); } catch { /* ignore */ }
    memory[kind].delete(key);
  },
};
