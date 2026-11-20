/**
 * Choropleth colour scales. Ramps are tuned for the near-black globe: dark = low,
 * bright = high. Contrast against the surface rises monotonically along each ramp.
 */
const RAMPS = {
  size: ['#0e3a47', '#13586a', '#1a7a8f', '#22a0b5', '#4cc6d6', '#9ae8f0'],
  stress: ['#47300e', '#6b4612', '#935f17', '#bd7c1d', '#e3a23a', '#f7cf86'],
  // negative arm (bright = most negative) → neutral → positive arm
  // Extra bins above the top quantile for metrics with a long tail (hyperinflation),
  // hotter rather than brighter so they read as a different regime.
  tail: ['#ff9150', '#ff5a3c', '#e8304f'],
  diverging: ['#f08a6e', '#c4614b', '#8a4638', '#3a3f47', '#2f6f7d', '#3ba4b8', '#7fe0ee'],
};
export const NO_DATA_COLOR = '#1b222c';

/** Fade a colour toward the no-data grey, for figures much older than the rest. */
export function dimColor(hex, amount = 0.6) {
  const parse = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = parse(hex);
  const b = parse(NO_DATA_COLOR);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Build a scale for one metric over the values currently loaded.
 * @returns {{ colorFor:(v:number|undefined)=>string, bins:Array<{color:string, from:number|null, to:number|null}> }}
 */
export function buildScale(metric, values) {
  let breaks = metric.scale === 'diverging'
    ? metric.breaks
    : quantileBreaks(values, RAMPS[metric.tone].length);
  let colors = metric.scale === 'diverging' ? RAMPS.diverging : RAMPS[metric.tone];

  // Quantile bins leave the top bin open-ended, so 14% and 220% inflation would share a
  // colour. Fixed log-spaced cut points above the top quantile split that tail.
  if (metric.tail && breaks.length) {
    const max = Math.max(...values);
    const top = breaks[breaks.length - 1];
    const extra = metric.tail.filter((cut) => cut > top && cut < max).slice(0, RAMPS.tail.length);
    breaks = [...breaks, ...extra];
    colors = [...colors, ...RAMPS.tail.slice(0, extra.length)];
  }

  const bins = colors.map((color, i) => ({
    color,
    from: i === 0 ? null : breaks[i - 1],
    to: i === colors.length - 1 ? null : breaks[i],
  }));

  const colorFor = (value) => {
    if (value === undefined || value === null || Number.isNaN(value)) return NO_DATA_COLOR;
    let i = 0;
    while (i < breaks.length && value >= breaks[i]) i++;
    return colors[i];
  };

  return { colorFor, bins };
}

function quantileBreaks(values, binCount) {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return [];
  const breaks = [];
  for (let i = 1; i < binCount; i++) {
    const position = (sorted.length - 1) * (i / binCount);
    const low = Math.floor(position);
    const high = Math.ceil(position);
    breaks.push(sorted[low] + (sorted[high] - sorted[low]) * (position - low));
  }
  return breaks.map(niceRound);
}

/** Round to 2 significant figures so legend labels read cleanly. */
function niceRound(value) {
  if (value === 0) return 0;
  const magnitude = 10 ** (Math.floor(Math.log10(Math.abs(value))) - 1);
  return Math.round(value / magnitude) * magnitude;
}
