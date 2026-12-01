// Port of FDGLayout (force-directed graph window) used by ELECTRE-1 / PROMETHEE "Plot Graph".
// MIT License, Copyright (c) 2021 Ramesh Choudhary (original C++/Qt implementation).

const COLORS = ['red', 'green', 'blue', 'yellow', 'purple', 'orange', '#00ff7f', '#007fff', '#96111e', '#c71585', '#800000', '#f032e6', '#e6194B', '#aaffc3'];
const MECHANICAL_K = 0.005;
const ELECTRIC_K = 1;

let win = null; // single window, reused like fdgLayoutWindow

class Layout {
  constructor() {
    this.nodes = [];
    this.edges = [];
    this.springs = [];
    this.restingLength = 500;  // mechanicalForceSlider initial value
    this.charge = 1353383;     // electricalForceSlider initial value
    this.drag = 0.004;         // dragSpinBox 4 * 0.001
    this.maxSpeed = 70;
    this.nodeFactor = 20;
    this.edgeFactor = 3;
    this.scale = 1;            // view transform m11
    this.tx = 0; this.ty = 0;  // view translation (screen = scene*scale + t)
  }

  load(adj, names) {
    this.nodes = [];
    this.edges = [];
    this.springs = [];
    const n = adj.length;
    for (let i = 0; i < n; i++) {
      this.nodes.push({
        x: Math.floor(Math.random() * 200) - 100, y: Math.floor(Math.random() * 200) - 100,
        vx: 0, vy: 0, ax: 0, ay: 0, color: COLORS[i % COLORS.length], index: i + 1, name: names[i] ?? String(i + 1),
      });
    }
    const has = (s, d) => s !== d && !!adj[s][d];
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        const v12 = has(a, b), v21 = has(b, a);
        if (v12 || v21) {
          if (v12 && !v21) this.edges.push({ from: a, to: b, arrow: true, color: this.nodes[a].color });
          else if (!v12 && v21) this.edges.push({ from: b, to: a, arrow: true, color: this.nodes[b].color });
          else this.edges.push({ from: a, to: b, arrow: false, color: 'white' });
          this.springs.push({ a, b, mech: true });
        } else this.springs.push({ a, b, mech: false });
      }
    for (let i = 0; i < 1000; i++) this.balance();
  }

  update(node) {
    node.vx += node.ax; node.vy += node.ay;
    node.vx -= node.vx * this.drag; node.vy -= node.vy * this.drag;
    const sp = Math.hypot(node.vx, node.vy);
    if (sp > this.maxSpeed) { node.vx = (node.vx / sp) * this.maxSpeed; node.vy = (node.vy / sp) * this.maxSpeed; }
    if (!node.held) { node.x += node.vx; node.y += node.vy; }
    node.ax = 0; node.ay = 0;
  }

  balance() {
    // iterate springs in the order each node owns them (node1 side)
    for (const s of this.springs) {
      const n1 = this.nodes[s.a], n2 = this.nodes[s.b];
      let fx = n2.x - n1.x, fy = n2.y - n1.y;
      const dist = Math.hypot(fx, fy);
      const mag = s.mech ? MECHANICAL_K * (dist - this.restingLength) : -(ELECTRIC_K * this.charge) / (dist * dist || 1e-9);
      if (dist > 0) { fx /= dist; fy /= dist; } else { fx = 0; fy = 0; }
      n1.ax += fx * mag; n1.ay += fy * mag;
      n2.ax -= fx * mag; n2.ay -= fy * mag;
      this.update(n1);
      this.update(n2);
    }
  }

  radius() { return Math.trunc(Math.trunc(this.nodeFactor / 3) + this.nodeFactor / (this.scale * 1.414)); }
  edgeWidth() { return Math.max(1, Math.trunc(Math.trunc(this.edgeFactor / 3) + this.edgeFactor / (this.scale * 1.414))); }

  bounds() {
    const r = this.radius();
    const pen = Math.trunc(r / 6);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of this.nodes) {
      x0 = Math.min(x0, n.x - r - pen); y0 = Math.min(y0, n.y - r - pen);
      x1 = Math.max(x1, n.x + r + pen); y1 = Math.max(y1, n.y + r + pen);
    }
    const em = 10 + 8 * this.edgeWidth();
    for (const e of this.edges) {
      if (!e.arrow) continue;
      const a = this.nodes[e.from], b = this.nodes[e.to];
      x0 = Math.min(x0, Math.min(a.x, b.x) - em); y0 = Math.min(y0, Math.min(a.y, b.y) - em);
      x1 = Math.max(x1, Math.max(a.x, b.x) + em); y1 = Math.max(y1, Math.max(a.y, b.y) + em);
    }
    return { x0: x0 - 50, y0: y0 - 50, x1: x1 + 50, y1: y1 + 50 };
  }

  fit(w, h) {
    if (!this.nodes.length) return;
    // two passes: node radius depends on scale
    for (let k = 0; k < 2; k++) {
      const b = this.bounds();
      const s = Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0));
      this.scale = s;
      this.tx = w / 2 - ((b.x0 + b.x1) / 2) * s;
      this.ty = h / 2 - ((b.y0 + b.y1) / 2) * s;
    }
  }
}

function draw(ctx, L, w, h, dpr) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.setTransform(dpr * L.scale, 0, 0, dpr * L.scale, dpr * L.tx, dpr * L.ty);
  const r = L.radius();
  const ew = L.edgeWidth();
  for (const e of L.edges) {
    const a = L.nodes[e.from], b = L.nodes[e.to];
    ctx.strokeStyle = e.color; ctx.fillStyle = e.color; ctx.lineWidth = ew;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    if (e.arrow) {
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      const tip = 2 * r + 4 * ew;   // nodeRect.width() + 4*shift
      const base = 2 * r;
      const p1 = [a.x + ux * tip, a.y + uy * tip];
      const c = [a.x + ux * base, a.y + uy * base];
      const nx = -uy, ny = ux;
      ctx.beginPath();
      ctx.moveTo(p1[0], p1[1]);
      ctx.lineTo(c[0] + nx * 2 * ew, c[1] + ny * 2 * ew);
      ctx.lineTo(c[0] - nx * 2 * ew, c[1] - ny * 2 * ew);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  const pen = Math.trunc(r / 6);
  ctx.font = `${r}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const n of L.nodes) {
    ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.lineWidth = pen; ctx.strokeStyle = n.color; ctx.stroke();
    ctx.fillStyle = '#000';
    ctx.fillText(String(n.index), n.x, n.y + r * 0.05);
  }
}

function buildWindow() {
  const el = document.createElement('div');
  el.className = 'fdg';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'FDG Layout');
  el.innerHTML = `
    <div class="fdg-title"><span>FDG Layout</span><button class="x" title="Close" aria-label="Close">✕</button></div>
    <div class="fdg-menu">
      <button data-a="setting" title="Ctrl+S">Setting</button>
      <button data-a="in" title="Ctrl++">zoom in</button>
      <button data-a="out" title="Ctrl+-">zoom out</button>
      <button data-a="fit" title="Ctrl+F">Fit-In-View</button>
      <button data-a="close" title="Ctrl+W">close window</button>
    </div>
    <div class="fdg-settings" hidden>
      <label title="Force Applied between every adjacent Node according to hook's law.">Resting Length <input type="range" data-k="rest" min="0" max="6000" value="500"></label>
      <label title="Force Applied between every non-adjacent Node according to coulomb law.">Electric charge <input type="range" data-k="charge" min="0" max="99999999" value="1353383"></label>
      <label>Node Size <input type="number" data-k="node" min="1" max="50" value="20"></label>
      <label>Edge Size <input type="number" data-k="edge" min="1" max="25" value="3"></label>
      <label title="Reduce velocity of each Node in each animation frame by specified factor.">DRAG <input type="number" data-k="drag" min="0" max="1000" value="4"></label>
      <label title="Maintain each Node velocity less than equal to specified.">Max Speed <input type="number" data-k="speed" min="1" max="1000" value="70"></label>
      <label>Animation-Speed <input type="number" data-k="anim" min="0" max="50" value="48"></label>
    </div>
    <div class="fdg-canvas-wrap"><canvas></canvas><div class="fdg-tip" hidden></div></div>
    <div class="fdg-resize"></div>`;
  document.body.append(el);
  const L = new Layout();
  const canvas = el.querySelector('canvas');
  const wrap = el.querySelector('.fdg-canvas-wrap');
  const tip = el.querySelector('.fdg-tip');
  const ctx = canvas.getContext('2d');
  let timer = null;
  let interval = 1001 - 48 * 20;

  const size = () => ({ w: wrap.clientWidth, h: wrap.clientHeight });
  const redraw = () => {
    const { w, h } = size();
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    draw(ctx, L, w, h, dpr);
  };
  const fit = () => { const { w, h } = size(); L.fit(w, h); redraw(); };
  const start = () => {
    clearInterval(timer);
    timer = interval > 0 && interval <= 1000 ? setInterval(() => { L.balance(); redraw(); }, interval) : null;
  };
  const close = () => { clearInterval(timer); timer = null; el.hidden = true; };

  // zoom like View::scaleView (animated, ~1.058x per step)
  const zoom = (steps) => {
    const { w, h } = size();
    const cx = w / 2, cy = h / 2;
    let k = 0;
    const id = setInterval(() => {
      const f = 1 + Math.abs(steps) / 300;
      const factor = steps > 0 ? f : 1 / f;
      L.tx = cx - (cx - L.tx) * factor; L.ty = cy - (cy - L.ty) * factor; L.scale *= factor;
      redraw();
      if (++k >= 17) clearInterval(id);
    }, 20);
  };

  el.querySelector('.x').onclick = close;
  el.querySelector('.fdg-menu').addEventListener('click', (e) => {
    const a = e.target.dataset.a;
    if (a === 'setting') { const s = el.querySelector('.fdg-settings'); s.hidden = !s.hidden; requestAnimationFrame(fit); }
    else if (a === 'in') zoom(1);
    else if (a === 'out') zoom(-1);
    else if (a === 'fit') fit();
    else if (a === 'close') close();
  });
  el.querySelector('.fdg-settings').addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    const v = Number(e.target.value);
    if (k === 'rest') { L.restingLength = v; setTimeout(fit, 100); }
    else if (k === 'charge') { L.charge = v; setTimeout(fit, 100); }
    else if (k === 'node') { L.nodeFactor = v; redraw(); }
    else if (k === 'edge') { L.edgeFactor = v; redraw(); }
    else if (k === 'drag') L.drag = v * 0.001;
    else if (k === 'speed') L.maxSpeed = v;
    else if (k === 'anim') { interval = v === 0 ? 0 : 1001 - v * 20; start(); }
  });
  el.addEventListener('keydown', (e) => {
    if (!e.ctrlKey) return;
    if (e.key === 'w' || e.key === 'W') { e.preventDefault(); close(); }
    else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); fit(); }
    else if (e.key === 's' || e.key === 'S') { e.preventDefault(); el.querySelector('[data-a=setting]').click(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoom(1); }
    else if (e.key === '-') { e.preventDefault(); zoom(-1); }
  });
  el.tabIndex = -1;

  // node dragging, ctrl+drag panning, ctrl+wheel zoom, hover tooltip
  const toScene = (e) => {
    const b = canvas.getBoundingClientRect();
    return { sx: e.clientX - b.left, sy: e.clientY - b.top, x: (e.clientX - b.left - L.tx) / L.scale, y: (e.clientY - b.top - L.ty) / L.scale };
  };
  const nodeAt = (p) => {
    const r = L.radius() + Math.trunc(L.radius() / 6);
    for (let i = L.nodes.length - 1; i >= 0; i--) if (Math.hypot(L.nodes[i].x - p.x, L.nodes[i].y - p.y) <= r) return L.nodes[i];
    return null;
  };
  let held = null, pan = null;
  canvas.addEventListener('pointerdown', (e) => {
    const p = toScene(e);
    if (e.ctrlKey) pan = { x: p.sx, y: p.sy };
    else { held = nodeAt(p); if (held) { held.held = true; held.dx = held.x - p.x; held.dy = held.y - p.y; } }
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = toScene(e);
    if (held) { held.x = p.x + held.dx; held.y = p.y + held.dy; redraw(); }
    else if (pan) { L.tx += p.sx - pan.x; L.ty += p.sy - pan.y; pan = { x: p.sx, y: p.sy }; redraw(); }
    const n = nodeAt(p);
    if (n) { tip.textContent = n.name; tip.hidden = false; tip.style.left = `${p.sx + 12}px`; tip.style.top = `${p.sy + 16}px`; }
    else tip.hidden = true;
  });
  const release = () => { if (held) held.held = false; held = null; pan = null; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
  canvas.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1 : -1); } }, { passive: false });

  // window move / resize
  const title = el.querySelector('.fdg-title');
  title.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const ox = e.clientX - el.offsetLeft, oy = e.clientY - el.offsetTop;
    const move = (ev) => { el.style.left = `${Math.max(0, ev.clientX - ox)}px`; el.style.top = `${Math.max(0, ev.clientY - oy)}px`; };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
  el.querySelector('.fdg-resize').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY, w0 = el.offsetWidth, h0 = el.offsetHeight;
    const move = (ev) => { el.style.width = `${Math.max(320, w0 + ev.clientX - sx)}px`; el.style.height = `${Math.max(240, h0 + ev.clientY - sy)}px`; redraw(); };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); setTimeout(fit, 100); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
  new ResizeObserver(() => { if (!el.hidden) redraw(); }).observe(wrap);

  return { el, L, fit, start, redraw };
}

/**
 * Show the graph for a ranking. `order` = alternative indices from best to worst,
 * `names` = vertical header names. Mirrors Electre1Method::plotGraph().
 */
export function plotGraph(order, names) {
  const n = order.length;
  const adj = Array.from({ length: n }, () => Array(n).fill(false));
  const nodeNames = [];
  for (const alt of order) {
    for (let a = 0; a < alt; a++) { adj[alt][a] = false; adj[a][alt] = true; }
    nodeNames.push(names[alt]);
  }
  if (!win) win = buildWindow();
  const { el } = win;
  if (el.hidden || !el.style.left) {
    const w = Math.min(900, window.innerWidth - 20);
    const h = Math.min(800, window.innerHeight - 20);
    el.style.width = `${w}px`; el.style.height = `${h}px`;
    el.style.left = `${Math.max(10, (window.innerWidth - w) / 2)}px`;
    el.style.top = `${Math.max(10, (window.innerHeight - h) / 2)}px`;
  }
  el.hidden = false;
  win.L.load(adj, nodeNames);
  requestAnimationFrame(() => { win.fit(); win.start(); el.focus(); });
}
