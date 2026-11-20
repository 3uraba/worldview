/**
 * Choropleth colour scales. Ramps are tuned for the near-black globe: dark = low,
 * bright = high. Contrast against the surface rises monotonically along each ramp.
 *
 * Rate metrics (growth, inflation, unemployment) use fixed, human-meaningful breaks so
 * a 14% inflation and a 139% inflation never share a colour, and extreme values land in
 * an open-ended top band instead of stretching the scale. Size metrics (GDP, population)
 * use quantiles over every year, which are robust to outliers by construction.
 */
const ANCHORS = {
  size: ['#0c2f3b', '#13586a', '#1d86a0', '#3bb3cc', '#8fe6f2', '#e2fbff'],
  stress: ['#3a2a10', '#6b4612', '#a5661a', '#d98a26', '#f2b04a', '#ffd98a', '#fff3d6'],
  // bright = most negative → dark neutral
  negative: ['#ff8a6b', '#d9644b', '#a8483a', '#6e3a34'],
  // dark → bright = most positive
  positive: ['#2a5f6d', '#2f8aa0', '#45b8cf', '#8fe6f2'],
};
const NEUTRAL = '#3a3f47';
const DEFLATION = '#4f7f9c';
export const NO_DATA_COLOR = '#1b222c';
export const WAR_COLOR = '#ff4d3d';

/** Sample `count` colours evenly along a multi-stop ramp. */
export function rampOf(anchors, count) {
  if (count === 1) return [anchors[anchors.length - 1]];
  const rgb = anchors.map(hexToRgb);
  return Array.from({ length: count }, (_, i) => {
    const t = (i / (count - 1)) * (rgb.length - 1);
    const lo = Math.floor(t);
    const hi = Math.min(rgb.length - 1, lo + 1);
    const f = t - lo;
    return rgbToHex(rgb[lo].map((c, k) => c + (rgb[hi][k] - c) * f));
  });
}

function paletteFor(metric, binCount) {
  switch (metric.palette) {
    case 'diverging': {
      const arm = (binCount - 1) / 2;
      return [...rampOf(ANCHORS.negative, arm), NEUTRAL, ...rampOf(ANCHORS.positive, arm)];
    }
    // Deflation gets its own cool colour; everything above zero climbs the stress ramp.
    case 'inflation':
      return [DEFLATION, ...rampOf(ANCHORS.stress, binCount - 1)];
    default:
      return rampOf(ANCHORS[metric.palette], binCount);
  }
}

/**
 * Build a scale for one metric over the values currently loaded.
 * @returns {{ colorFor:(v:number|undefined)=>string, bins:Array<{color:string, from:number|null, to:number|null}> }}
 */
export function buildScale(metric, values) {
  const breaks = metric.breaks ?? quantileBreaks(values, metric.bins ?? 8);
  const colors = paletteFor(metric, breaks.length + 1);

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
  // Rounding can merge neighbouring breaks on clumped data; keep them strictly increasing.
  return [...new Set(breaks.map(niceRound))];
}

/** Round to 2 significant figures so legend labels read cleanly. */
function niceRound(value) {
  if (value === 0) return 0;
  const magnitude = 10 ** (Math.floor(Math.log10(Math.abs(value))) - 1);
  return Math.round(value / magnitude) * magnitude;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(rgb) {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}
