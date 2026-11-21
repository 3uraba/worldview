/**
 * Helpers for the peek chip's trend row (peek-stages-brief): the country's real data points
 * for one metric over a window, the change between the first and last of them, and an SVG
 * path for a sparkline that breaks at missing years instead of joining across them.
 */

/**
 * @param panel Panel for the metric
 * @param year the timeline year, or null for the latest reported
 * @param span window length in years, ending at the shown point's year
 * @returns {{points:{year:number,value:number}[], fromYear:number, toYear:number, change:number|null}|null}
 */
export function trendFor(panel, metric, iso3, year, span) {
  const to = panel?.get(iso3, year);
  if (!to) return null;
  const points = panel.history(iso3).filter((p) => p.year <= to.year && p.year >= to.year - span);
  if (points.length < 2) return null;
  const from = points[0];
  let change = null;
  if (metric.change === 'pct') {
    if (from.value > 0 && to.value > 0) change = (to.value / from.value - 1) * 100;
  } else {
    change = to.value - from.value;
  }
  return { points, fromYear: from.year, toYear: to.year, change };
}

/**
 * @param points [{year, value}] oldest first
 * @returns {{d:string, first:[number,number], last:[number,number]}}
 */
export function sparklinePath(points, width, height, pad = 3) {
  const years = points.map((p) => p.year);
  const values = points.map((p) => p.value);
  const x0 = Math.min(...years);
  const x1 = Math.max(...years);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const x = (year) => pad + ((year - x0) / (x1 - x0 || 1)) * (width - 2 * pad);
  const y = (value) => (hi === lo ? height / 2 : pad + (1 - (value - lo) / (hi - lo)) * (height - 2 * pad));
  let d = '';
  points.forEach((p, i) => {
    const gap = i === 0 || p.year - points[i - 1].year > 1;
    d += `${gap ? 'M' : 'L'}${x(p.year).toFixed(1)} ${y(p.value).toFixed(1)}`;
  });
  const end = (p) => [Number(x(p.year).toFixed(1)), Number(y(p.value).toFixed(1))];
  return { d, first: end(points[0]), last: end(points[points.length - 1]) };
}
