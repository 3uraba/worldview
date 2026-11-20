// Rank Cliopatria polity groups by peak area (docs/old-world-spec.md D12). Not part of the app build.
//   node --max-old-space-size=4096 scripts/old-world-rank.mjs cliopatria_polities_only_v021.geojson
// Rank polity groups by peak area. Group = MemberOf wrapper if present, else the row's own Name. Wrappers themselves skipped.
import { readFile } from 'node:fs/promises';
const f = JSON.parse(await readFile(process.argv[2], 'utf8')).features.map((x) => x.properties);
const groups = new Map();
for (const p of f) {
  if (p.Name.startsWith('(')) continue;
  const key = p.MemberOf ? p.MemberOf.split(';')[0] : p.Name;
  (groups.get(key) || groups.set(key, []).get(key)).push(p);
}
const out = [];
for (const [k, rows] of groups) {
  let peak = 0, peakYear = 0;
  for (const y of new Set(rows.map((r) => r.FromYear))) {
    const a = rows.filter((r) => r.FromYear <= y && y <= r.ToYear).reduce((s, r) => s + r.Area, 0);
    if (a > peak) { peak = a; peakYear = y; }
  }
  out.push({ k, peak, peakYear, from: Math.min(...rows.map((r) => r.FromYear)), to: Math.max(...rows.map((r) => r.ToYear)), rows: rows.length });
}
out.sort((a, b) => b.peak - a.peak);
for (const t of [3, 2, 1, 0.5]) console.log(`>= ${t}M km2:`, out.filter((o) => o.peak >= t * 1e6).length);
console.log('total groups', out.length);
for (const o of out.filter((o) => o.peak >= 1e6)) console.log(`${(o.peak / 1e6).toFixed(2)}\t${o.peakYear}\t${o.from}..${o.to}\t${o.k}`);
