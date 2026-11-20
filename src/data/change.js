/**
 * Change over N years, from two real data points per country: the target year (or the
 * latest reported year) and exactly N years before it. Nothing is interpolated; a country
 * without both points has no change value.
 *
 * Levels (GDP, population) change in percent; rates (growth, inflation, unemployment) in
 * percentage points, because "inflation up 300%" from 1% to 4% would mislead.
 */
export const SPANS = [5, 10, 20];

/** @returns {{value:number, fromYear:number, toYear:number}|null} */
export function changeFor(panel, metric, iso3, year, span) {
  const to = panel.get(iso3, year);
  if (!to) return null;
  const from = panel.get(iso3, to.year - span);
  if (!from) return null;
  if (metric.change === 'pct') {
    if (!(from.value > 0) || !(to.value > 0)) return null;
    return { value: (to.value / from.value - 1) * 100, fromYear: from.year, toYear: to.year };
  }
  return { value: to.value - from.value, fromYear: from.year, toYear: to.year };
}

/** @returns Map<iso3, {value, fromYear, toYear}> */
export function changeSnapshot(panel, metric, year, span) {
  const out = new Map();
  for (const iso3 of panel.series.keys()) {
    const point = changeFor(panel, metric, iso3, year, span);
    if (point) out.set(iso3, point);
  }
  return out;
}

/**
 * Diverging breaks around zero, sized from every N-year change in the panel (all years
 * pooled, so colours mean the same whichever year is shown). Points are symmetric; percent
 * changes are symmetric as ratios, so doubling (+100%) mirrors halving (−50%).
 * @returns number[] six breaks for the seven-colour diverging ramp
 */
export function changeBreaks(panel, metric, span) {
  const magnitudes = [];
  for (const [iso3, years] of panel.series) {
    for (const year of years.keys()) {
      const point = changeFor(panel, metric, iso3, year, span);
      if (!point) continue;
      // For percent, measure as the equivalent rise: −50% counts like +100%.
      const v = point.value;
      magnitudes.push(metric.change === 'pct' && v < 0 ? (100 / (1 + v / 100) - 100) : Math.abs(v));
    }
  }
  if (!magnitudes.length) return [-1, -0.3, -0.1, 0.1, 0.3, 1];
  magnitudes.sort((a, b) => a - b);
  const outer = nice(magnitudes[Math.floor(magnitudes.length * 0.8)]);
  const rises = [nice(outer / 12), nice(outer / 3), outer];
  const falls = metric.change === 'pct'
    ? rises.map((r) => Math.round((100 / (1 + r / 100) - 100) * 10) / 10) // +100% ↔ −50%
    : rises.map((r) => -r);
  return [...falls.reverse(), ...rises];
}

export function formatChange(metric, value) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 0 : 1;
  return metric.change === 'pct' ? `${sign}${abs.toFixed(digits)}%` : `${sign}${abs.toFixed(digits)} pp`;
}

/** Round to 1, 2 or 5 × a power of ten so legend ticks read cleanly. */
function nice(value) {
  if (!(value > 0)) return 0.1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((s) => value <= s * power * 1.5) ?? 10;
  return step * power;
}
