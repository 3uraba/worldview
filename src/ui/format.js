const compactMoney = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1,
});
const fullMoney = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
});
const compactCount = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export function formatMoney(value) {
  return Math.abs(value) < 100_000 ? fullMoney.format(value) : compactMoney.format(value);
}

export function formatCount(value) {
  return compactCount.format(value);
}

export function formatPercent(value, signed = false) {
  const sign = signed && value > 0 ? '+' : '';
  return `${sign}${Number(value).toFixed(1)}%`;
}

export function formatLatLon(lat, lon, digits = 2) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(digits)}°${ns} ${Math.abs(lon).toFixed(digits)}°${ew}`;
}

export function formatAltitude(metres) {
  return metres >= 10_000
    ? `${Math.round(metres / 1000).toLocaleString('en-US')} km`
    : `${Math.round(metres).toLocaleString('en-US')} m`;
}

export function ordinal(n) {
  const suffix = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (suffix[(v - 20) % 10] || suffix[v] || suffix[0]);
}

/** Exchange rates: enough precision to see daily moves at any magnitude. */
export function formatRate(value) {
  const digits = value >= 1000 ? 0 : value >= 10 ? 2 : 4;
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Prices: compact for big numbers, two decimals otherwise. */
export function formatPrice(value) {
  return value >= 10_000
    ? value.toLocaleString('en-US', { maximumFractionDigits: 0 })
    : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
