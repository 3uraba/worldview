/**
 * Small SVG line chart with a crosshair tooltip. One or two series.
 */
const SVG = 'http://www.w3.org/2000/svg';
const W = 320;
const H = 120;
const PAD = { top: 10, right: 10, bottom: 18, left: 44 };

const svg = (tag, attrs = {}) => {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};

/**
 * @param series [{ name, slot: 'a'|'b', points: [{year, value}] }]
 * @param metric { format }
 * @param options { markYear } — draw a marker at this year (the timeline position)
 */
export function lineChart(series, metric, { markYear = null } = {}) {
  const all = series.flatMap((s) => s.points);
  const years = all.map((p) => p.year);
  const values = all.map((p) => p.value);
  const x0 = Math.min(...years);
  const x1 = Math.max(...years);
  let y0 = Math.min(...values);
  let y1 = Math.max(...values);
  if (metric.palette === 'diverging' || y0 < 0) {
    y0 = Math.min(y0, 0);
    y1 = Math.max(y1, 0);
  } else {
    y0 = Math.min(y0, 0); // magnitudes start at zero so slopes aren't exaggerated
  }
  if (y0 === y1) y1 = y0 + 1;

  const sx = (year) => PAD.left + ((year - x0) / Math.max(1, x1 - x0)) * (W - PAD.left - PAD.right);
  const sy = (value) => PAD.top + (1 - (value - y0) / (y1 - y0)) * (H - PAD.top - PAD.bottom);

  const wrap = document.createElement('div');
  wrap.className = 'line-chart';
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': describe(series, metric) });

  // Recessive axes: min/max value labels, start/end years, zero line when it matters.
  const axis = svg('g', { class: 'lc-axis' });
  for (const value of [y0, y1]) {
    axis.append(svg('line', { x1: PAD.left, x2: W - PAD.right, y1: sy(value), y2: sy(value), class: 'lc-grid' }));
    const label = svg('text', { x: PAD.left - 6, y: sy(value) + 3, 'text-anchor': 'end' });
    label.textContent = metric.format(value);
    axis.append(label);
  }
  if (y0 < 0 && y1 > 0) {
    axis.append(svg('line', { x1: PAD.left, x2: W - PAD.right, y1: sy(0), y2: sy(0), class: 'lc-zero' }));
  }
  for (const [year, anchor] of [[x0, 'start'], [x1, 'end']]) {
    const label = svg('text', { x: sx(year), y: H - 4, 'text-anchor': anchor });
    label.textContent = year;
    axis.append(label);
  }
  root.append(axis);

  if (markYear !== null && markYear >= x0 && markYear <= x1) {
    const x = sx(markYear);
    root.append(svg('line', { x1: x, x2: x, y1: PAD.top, y2: H - PAD.bottom, class: 'lc-mark' }));
    const label = svg('text', { x, y: PAD.top - 2, 'text-anchor': 'middle', class: 'lc-mark-label' });
    label.textContent = markYear;
    root.append(label);
  }

  for (const s of series) {
    if (s.points.length < 2) continue;
    const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.year).toFixed(1)},${sy(p.value).toFixed(1)}`).join('');
    root.append(svg('path', { d, class: `lc-line slot-${s.slot}` }));
  }

  // Hover layer
  const cursor = svg('line', { y1: PAD.top, y2: H - PAD.bottom, class: 'lc-cursor', visibility: 'hidden' });
  const dots = series.map((s) => svg('circle', { r: 3.5, class: `lc-dot slot-${s.slot}`, visibility: 'hidden' }));
  const hit = svg('rect', { x: PAD.left, y: 0, width: W - PAD.left - PAD.right, height: H, class: 'lc-hit' });
  root.append(cursor, ...dots, hit);

  const tip = document.createElement('div');
  tip.className = 'lc-tip';
  tip.hidden = true;

  hit.addEventListener('pointermove', (event) => {
    const box = root.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    const year = Math.round(x0 + ((px - PAD.left) / (W - PAD.left - PAD.right)) * (x1 - x0));
    const rows = [];
    series.forEach((s, i) => {
      const point = s.points.find((p) => p.year === year);
      dots[i].setAttribute('visibility', point ? 'visible' : 'hidden');
      if (!point) return;
      dots[i].setAttribute('cx', sx(point.year));
      dots[i].setAttribute('cy', sy(point.value));
      rows.push(`<div><i class="slot-${s.slot}"></i>${escapeHtml(s.name)} <b>${metric.format(point.value)}</b></div>`);
    });
    if (!rows.length) {
      tip.hidden = true;
      cursor.setAttribute('visibility', 'hidden');
      return;
    }
    cursor.setAttribute('x1', sx(year));
    cursor.setAttribute('x2', sx(year));
    cursor.setAttribute('visibility', 'visible');
    tip.innerHTML = `<div class="lc-tip-year">${year}</div>${rows.join('')}`;
    tip.hidden = false;
    const left = (sx(year) / W) * box.width;
    tip.style.left = `${Math.min(Math.max(left, 60), box.width - 60)}px`;
  });
  hit.addEventListener('pointerleave', () => {
    tip.hidden = true;
    cursor.setAttribute('visibility', 'hidden');
    dots.forEach((dot) => dot.setAttribute('visibility', 'hidden'));
  });

  wrap.append(root, tip);

  if (series.length > 1) {
    const legend = document.createElement('div');
    legend.className = 'lc-legend';
    legend.innerHTML = series.map((s) => `<span><i class="slot-${s.slot}"></i>${escapeHtml(s.name)}</span>`).join('');
    wrap.append(legend);
  }
  return wrap;
}

function describe(series, metric) {
  return series.map((s) => {
    const first = s.points[0];
    const last = s.points.at(-1);
    return first && last
      ? `${s.name}: ${metric.format(first.value)} in ${first.year} to ${metric.format(last.value)} in ${last.year}`
      : `${s.name}: no data`;
  }).join('. ');
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
