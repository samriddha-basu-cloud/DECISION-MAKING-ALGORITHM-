// Outranking graph drawn as SVG. Nodes sit on a circle in rank order (rank 1 at the top,
// going clockwise); edges are the method's outranking relations.

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

export function renderGraph(container, ranking, edges) {
  const n = ranking.length;
  const size = 520;
  const cx = size / 2;
  const cy = size / 2;
  const nodeR = n > 16 ? 13 : 17;
  const R = size / 2 - nodeR - 70;
  const pos = new Map();
  ranking.forEach((r, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
    pos.set(r.index, { x: cx + R * Math.cos(angle), y: cy + R * Math.sin(angle), angle, rank: r.rank, name: r.name });
  });

  const svg = svgEl('svg', { viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': `Outranking graph with ${n} alternatives and ${edges.length} relations` });
  const defs = svgEl('defs');
  const marker = svgEl('marker', { id: 'arrow', viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' });
  marker.append(svgEl('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#2E5B88' }));
  defs.append(marker);
  svg.append(defs);

  const edgeLayer = svgEl('g', { stroke: '#2E5B88', 'stroke-width': n > 16 ? '1' : '1.4', fill: 'none', opacity: '0.7' });
  for (const [from, to] of edges) {
    const a = pos.get(from);
    const b = pos.get(to);
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    // Gentle curve so that opposite directions don't overlap.
    const mx = (a.x + b.x) / 2 - uy * len * 0.08;
    const my = (a.y + b.y) / 2 + ux * len * 0.08;
    const sx = a.x + ux * nodeR;
    const sy = a.y + uy * nodeR;
    const ex = b.x - ux * (nodeR + 2);
    const ey = b.y - uy * (nodeR + 2);
    edgeLayer.append(svgEl('path', { d: `M${sx},${sy} Q${mx},${my} ${ex},${ey}`, 'marker-end': 'url(#arrow)' }));
  }
  svg.append(edgeLayer);

  const nodeLayer = svgEl('g', { 'font-family': 'inherit' });
  for (const p of pos.values()) {
    const g = svgEl('g');
    const first = p.rank === 1;
    g.append(svgEl('circle', { cx: p.x, cy: p.y, r: nodeR, fill: first ? '#F2C230' : '#FAFBF8', stroke: '#16263A', 'stroke-width': '1.5' }));
    const num = svgEl('text', { x: p.x, y: p.y, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': n > 16 ? '11' : '13', 'font-weight': '700', fill: '#16263A' });
    num.textContent = String(p.rank);
    g.append(num);
    const lx = cx + (R + nodeR + 10) * Math.cos(p.angle);
    const ly = cy + (R + nodeR + 10) * Math.sin(p.angle);
    const cos = Math.cos(p.angle);
    const anchor = Math.abs(cos) < 0.3 ? 'middle' : cos > 0 ? 'start' : 'end';
    const label = svgEl('text', { x: lx, y: ly, 'text-anchor': anchor, 'dominant-baseline': 'central', 'font-size': '12', fill: '#4C5B6B' });
    label.textContent = p.name.length > 18 ? `${p.name.slice(0, 17)}…` : p.name;
    const title = svgEl('title');
    title.textContent = `${p.rank}. ${p.name}`;
    g.append(label, title);
    nodeLayer.append(g);
  }
  svg.append(nodeLayer);
  container.replaceChildren(svg);
}
