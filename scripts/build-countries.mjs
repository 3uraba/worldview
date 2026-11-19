/**
 * Builds public/data/countries.geojson from Natural Earth 1:50m admin-0 countries.
 * Keeps only the properties the app uses and rounds coordinates to ~1 km.
 *
 *   node scripts/build-countries.mjs            # downloads the source
 *   node scripts/build-countries.mjs local.geojson
 */
import { readFile, writeFile } from 'node:fs/promises';

const SOURCE_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';
const OUT = new URL('../public/data/countries.geojson', import.meta.url);

const valid = (code) => code && code !== '-99' ? code : null;
const round = (n) => Math.round(n * 100) / 100;

function roundRing(ring) {
  const out = [];
  for (const [lon, lat] of ring) {
    const point = [round(lon), round(lat)];
    const last = out.at(-1);
    if (!last || last[0] !== point[0] || last[1] !== point[1]) out.push(point);
  }
  return out;
}

function roundGeometry(geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const rounded = polygons
    .map((rings) => rings.map(roundRing).filter((ring) => ring.length >= 4))
    .filter((rings) => rings.length > 0);
  return { type: 'MultiPolygon', coordinates: rounded };
}

const source = process.argv[2]
  ? JSON.parse(await readFile(process.argv[2], 'utf8'))
  : await (await fetch(SOURCE_URL)).json();

const features = source.features
  .filter((feature) => feature.geometry)
  .map(({ properties: p, geometry }) => ({
    type: 'Feature',
    properties: {
      name: p.NAME,
      // World Bank code first: it is what the indicators API expects (e.g. Kosovo = XKX).
      iso3: valid(p.WB_A3) || valid(p.ISO_A3_EH) || valid(p.ISO_A3) || p.ADM0_A3,
      continent: p.CONTINENT,
      label: [round(p.LABEL_X), round(p.LABEL_Y)],
    },
    geometry: roundGeometry(geometry),
  }))
  .filter((feature) => feature.geometry.coordinates.length > 0 && feature.properties.continent !== 'Antarctica');

await writeFile(OUT, JSON.stringify({ type: 'FeatureCollection', features }));
console.log(`Wrote ${features.length} countries to ${OUT.pathname}`);
