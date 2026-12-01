// ChartViewPopup.qml: QtCharts BarSeries, theme ChartThemeBlueCerulean,
// one category "Alternatives", one bar set per alternative, y axis 0..1 with 10 ticks.
const NS = 'http://www.w3.org/2000/svg';
const SERIES_COLORS = ['#c7e85b', '#1cb54f', '#5cbf9b', '#009fbf', '#ee7392', '#6e7bad', '#613f9c'];
const svg = (tag, attrs = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

/**
 * @param {HTMLElement} host       element that receives the chart (inside a horizontal ScrollView)
 * @param {number[]} values        closeness coefficients per alternative
 * @param {number[]} ranks         rank per alternative
 * @param {string[]} names         alternative names (tooltips)
 * @param {number} pageHeight
 */
export function renderChart(host, values, ranks, names, pageHeight, { fit = false } = {}) {
  const W = Math.max(500, 40 * values.length);
  // Qt sizes it to 95% of the page; with fit the caller passes the exact space available
  const H = fit ? Math.round(Math.max(220, pageHeight)) : Math.max(500, Math.min(pageHeight * 0.95, pageHeight - 61));
  const m = { left: 54, right: 21, top: 28, bottom: 44 };
  const pw = W - m.left - m.right;
  const ph = H - m.top - m.bottom;
  const root = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Bar chart of alternative scores' });
  const defs = svg('defs');
  const grad = svg('linearGradient', { id: 'cerulean', x1: '0', y1: '0', x2: '0', y2: '1' });
  grad.append(svg('stop', { offset: '0', 'stop-color': '#056189' }), svg('stop', { offset: '1', 'stop-color': '#101a31' }));
  defs.append(grad);
  root.append(defs);
  root.append(svg('rect', { x: 0.5, y: 0.5, width: W - 1, height: H - 1, rx: 5, fill: 'url(#cerulean)' }));

  // grid + y labels
  const ticks = 10;
  for (let i = 0; i < ticks; i++) {
    const v = i / (ticks - 1);
    const y = m.top + ph - v * ph;
    root.append(svg('line', { x1: m.left, x2: m.left + pw, y1: y, y2: y, stroke: '#86a5bb', 'stroke-opacity': 0.75, 'stroke-width': 1 }));
    root.append(svg('line', { x1: m.left - 5, x2: m.left, y1: y, y2: y, stroke: '#d6d6d6', 'stroke-width': 1 }));
    const t = svg('text', { x: m.left - 7, y: y + 4, 'text-anchor': 'end', fill: '#ffffff', 'font-size': 11, 'font-family': 'Roboto, Arial, sans-serif' });
    t.textContent = v.toFixed(2);
    root.append(t);
  }
  // right border of plot area + x axis
  root.append(svg('line', { x1: m.left + pw, x2: m.left + pw, y1: m.top, y2: m.top + ph, stroke: '#86a5bb', 'stroke-opacity': 0.75 }));
  root.append(svg('line', { x1: m.left, x2: m.left, y1: m.top, y2: m.top + ph, stroke: '#d6d6d6' }));
  root.append(svg('line', { x1: m.left, x2: m.left + pw, y1: m.top + ph, y2: m.top + ph, stroke: '#d6d6d6' }));
  root.append(svg('line', { x1: m.left + pw, x2: m.left + pw, y1: m.top + ph, y2: m.top + ph + 5, stroke: '#d6d6d6' }));
  root.append(svg('line', { x1: m.left, x2: m.left, y1: m.top + ph, y2: m.top + ph + 5, stroke: '#d6d6d6' }));
  const xl = svg('text', { x: m.left + pw / 2, y: m.top + ph + 18, 'text-anchor': 'middle', fill: '#ffffff', 'font-size': 11, 'font-family': 'Roboto, Arial, sans-serif' });
  xl.textContent = 'Alternatives';
  root.append(xl);

  // bars: 80% of the single category, split evenly between the bar sets
  const n = values.length;
  const groupX = m.left + pw * 0.1;
  const bw = (pw * 0.8) / Math.max(n, 1);
  const bars = [];
  values.forEach((v, i) => {
    const h = Math.max(0, Math.min(1, v)) * ph;
    const r = svg('rect', {
      x: groupX + i * bw, y: m.top + ph - h, width: bw, height: h,
      fill: SERIES_COLORS[i % SERIES_COLORS.length], stroke: '#ffffff', 'stroke-opacity': 0.55, 'stroke-width': 1,
    });
    bars.push(r);
    root.append(r);
  });

  host.replaceChildren(root);
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  host.append(tip);
  host.style.position = 'relative';
  host.style.width = `${W}px`;
  host.style.height = `${H}px`;

  let current = -1;
  root.addEventListener('mousemove', (e) => {
    const box = root.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    const idx = Math.floor((x - groupX) / bw);
    if (idx >= 0 && idx < n) {
      const top = m.top + ph - Math.max(0, Math.min(1, values[idx])) * ph;
      if (y >= top && y <= m.top + ph) {
        if (current !== idx) {
          current = idx;
          tip.textContent = `${names[idx]}(${ranks[idx]})`;
          tip.hidden = false;
          tip.style.left = `${groupX + idx * bw}px`;
          tip.style.top = `${top - tip.offsetHeight}px`;
        }
        return;
      }
    }
    current = -1;
  });
  root.addEventListener('mouseleave', () => { current = -1; });
  return { width: W, height: H };
}
