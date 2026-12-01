// Runs a calculation off the main thread so large problems never freeze the page.
import { electre1 } from './core/electre1.js';
import { topsis } from './core/topsis.js';
import { promethee } from './core/promethee.js';

const RUN = { electre1, topsis, promethee };
let ctx = null;
try { ctx = new OffscreenCanvas(1, 1).getContext('2d'); } catch { ctx = null; }

function elide(text, kind) {
  if (!ctx) return text;
  ctx.font = '12px "Segoe UI", Roboto, Arial, sans-serif';
  const w = (s) => ctx.measureText(s).width;
  const max = w(kind === 'alt' ? 'Alternative 10' : 'Criteria 10');
  if (w(text) <= max) return text;
  const chars = [...text];
  for (let keep = chars.length - 1; keep > 0; keep--) {
    const left = Math.ceil(keep / 2);
    const cand = `${chars.slice(0, left).join('')}…${chars.slice(chars.length - (keep - left)).join('')}`;
    if (w(cand) <= max) return cand;
  }
  return '…';
}

self.onmessage = (e) => {
  const { id, method, params } = e.data;
  const t0 = performance.now();
  try {
    const result = RUN[method]({ ...params, elide });
    self.postMessage({ id, ok: true, result, ms: performance.now() - t0 });
  } catch (err) {
    self.postMessage({ id, ok: false, error: { message: err?.message || String(err), name: err?.name, cell: err?.cell || null }, ms: performance.now() - t0 });
  }
};
