// Old World data probe (see docs/old-world-spec.md section 10). Not part of the app build.
// Download https://github.com/Seshat-Global-History-Databank/cliopatria (v0.2.1 zip), unzip, then:
//   node --max-old-space-size=6144 scripts/old-world-probe.mjs cliopatria_polities_only_v021.geojson [historical-basemaps-geojson-dir]
import { readFile, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const f = JSON.parse(await readFile(process.argv[2], 'utf8')).features;
const round = (n) => Math.round(n * 100) / 100;
const roundGeom = (g) => {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.map((rings) => rings.map((ring) => {
    const out = [];
    for (const [x, y] of ring) { const p = [round(x), round(y)]; const l = out.at(-1); if (!l || l[0] !== p[0] || l[1] !== p[1]) out.push(p); }
    return out;
  }).filter((r) => r.length >= 4)).filter((r) => r.length);
};
const stats = (rows) => {
  let polys = 0, verts = 0, area = 0;
  for (const r of rows) {
    const g = r.geometry; const ps = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    polys += ps.length; for (const p of ps) for (const ring of p) verts += ring.length; area += r.properties.Area;
  }
  const raw = Buffer.byteLength(JSON.stringify(rows));
  const rounded = JSON.stringify(rows.map((r) => ({ p: r.properties.Name, g: roundGeom(r.geometry) })));
  return { rows: rows.length, polys, verts, areaMkm2: (area / 1e6).toFixed(2), rawKB: (raw / 1024).toFixed(0), roundedGzKB: (gzipSync(rounded).length / 1024).toFixed(0) };
};
const at = (year, test) => f.filter((x) => x.properties.FromYear <= year && year <= x.properties.ToYear && test(x.properties));

// Leaf polities only (wrappers like "(British Empire)" duplicate their components' geometry).
const leaf = (p) => !p.Name.startsWith('(');
const groups = {
  Ottoman: (p) => leaf(p) && (p.Wikidata === 'Q12560' || p.MemberOf === '(Ottoman Empire)' || /^Ottoman /.test(p.Name)),
  British: (p) => leaf(p) && (p.MemberOf === '(British Empire)' || p.Wikidata === 'Q8680' || /^British /.test(p.Name) || p.Name === 'Kingdom of Great Britain'),
  BritishWrapper: (p) => p.Name === '(British Empire)',
};
for (const year of [1600, 1750, 1850, 1914]) {
  for (const [name, test] of Object.entries(groups)) {
    const rows = at(year, test);
    console.log(year, name.padEnd(14), JSON.stringify(stats(rows)), rows.length ? [...new Set(rows.map((r) => r.properties.Name))].slice(0, 6).join('; ') : 'NONE');
  }
}

// Other named empires: does any leaf row exist at a representative year?
const probes = [
  ['Safavid', 1650, /Safavid/], ['Ayyubid', 1200, /Ayyubid/], ['Soviet', 1960, /Soviet/],
  ['French (colonial)', 1914, /French/], ['Spanish', 1700, /Spanish/], ['Mughal', 1700, /Mughal/],
  ['Achaemenid', -500, /Achaemenid/], ['Roman', 100, /^Roman Empire$/], ['Mongol', 1260, /^Mongol Empire$/],
];
for (const [n, y, re] of probes) { const rows = at(y, (p) => leaf(p) && re.test(p.Name)); console.log('probe', n, y, rows.length ? JSON.stringify(stats(rows)) : 'NONE'); }

// Whole dataset after the same rounding the country build uses.
const all = JSON.stringify(f.map((r) => ({ n: r.properties.Name, a: r.properties.FromYear, b: r.properties.ToYear, g: roundGeom(r.geometry) })));
console.log('whole dataset rounded: ', (all.length / 1048576).toFixed(1), 'MB raw,', (gzipSync(all).length / 1048576).toFixed(1), 'MB gzip');
const years = new Set(); for (const x of f) { years.add(x.properties.FromYear); years.add(x.properties.ToYear + 1); }
console.log('distinct change years', years.size);
// Densest single year
let worst = [0, 0]; for (const y of [-500, 100, 1000, 1200, 1500, 1700, 1800, 1900, 1914, 1950, 2000]) { const n = at(y, leaf).length; if (n > worst[1]) worst = [y, n]; console.log('leaf rows at', y, n, 'verts', stats(at(y, leaf)).verts); }

if (process.argv[3]) {
  const dir = process.argv[3];
  for (const file of (await readdir(dir)).filter((x) => x.endsWith('.geojson'))) {
    const hb = JSON.parse(await readFile(`${dir}/${file}`, 'utf8')).features;
    const ott = hb.filter((x) => /ottoman/i.test(`${x.properties.NAME} ${x.properties.SUBJECTO}`));
    const brit = hb.filter((x) => /brit|united kingdom|england/i.test(`${x.properties.NAME} ${x.properties.SUBJECTO}`));
    const names = (rs) => [...new Set(rs.map((x) => `${x.properties.NAME}/${x.properties.SUBJECTO}`))].slice(0, 4).join('; ');
    const prec = [...new Set(hb.map((x) => x.properties.BORDERPRECISION))].join(',');
    console.log('HB', file, 'features', hb.length, 'precision', prec, '| Ottoman', ott.length, names(ott), '| British', brit.length, names(brit));
  }
}
