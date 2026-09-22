import * as Cesium from 'cesium';

const COUNTRIES_URL = 'https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson';
const WORLD_BANK_URL = 'https://api.worldbank.org/v2/country';

const INDICATORS = {
  gdp: { code: 'NY.GDP.MKTP.CD', label: 'GDP', format: formatCurrency },
  unemployment: { code: 'SL.UEM.TOTL.ZS', label: 'Unemployment', format: formatPercent },
  inflation: { code: 'FP.CPI.TOTL.ZG', label: 'Inflation', format: formatPercent },
};

export async function createCountriesLayer(viewer, onCountrySelected) {
  const response = await fetch(COUNTRIES_URL);
  if (!response.ok) throw new Error(`Country boundaries returned ${response.status}`);
  const geojson = await response.json();
  const dataSource = new Cesium.CustomDataSource('countries');
  const countryFeatures = geojson.features.filter((feature) => feature.geometry?.coordinates);

  for (const feature of countryFeatures) {
    const properties = feature.properties || {};
    const name = properties.name || 'Unknown country';
    const iso3 = properties['ISO3166-1-Alpha-3'];
    for (const ring of getRings(feature.geometry)) {
      if (ring.length < 2) continue;
      dataSource.entities.add({
        name,
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArray(ring.flat()),
          width: 1.5,
          material: Cesium.Color.BLACK,
          clampToGround: true,
        },
        properties: { layerType: 'country', countryName: name, iso3 },
      });
    }
  }

  viewer.dataSources.add(dataSource);
  const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
  handler.setInputAction((click) => {
    const picked = viewer.scene.pick(click.position);
    const pickedEntity = picked?.id;
    const pickedCountry = pickedEntity?.properties?.layerType?.getValue?.() === 'country'
      ? { name: getProperty(pickedEntity.properties, 'countryName'), iso3: getProperty(pickedEntity.properties, 'iso3') }
      : null;
    const cartesian = viewer.camera.getPickRay(click.position)
      && viewer.scene.globe.pick(viewer.camera.getPickRay(click.position), viewer.scene);
    const cartographic = cartesian && Cesium.Cartographic.fromCartesian(cartesian);
    const clickedCountry = pickedCountry || (cartographic && findCountryAt(geojson.features, Cesium.Math.toDegrees(cartographic.longitude), Cesium.Math.toDegrees(cartographic.latitude)));
    if (clickedCountry?.iso3 && clickedCountry.iso3 !== '-99') onCountrySelected(clickedCountry);
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

  return dataSource;
}

function getRings(geometry) {
  return geometry.type === 'Polygon'
    ? geometry.coordinates
    : geometry.coordinates.flat(1);
}

function findCountryAt(features, longitude, latitude) {
  for (const feature of features) {
    const polygons = feature.geometry.type === 'Polygon'
      ? [feature.geometry.coordinates]
      : feature.geometry.coordinates;
    if (polygons.some((rings) => pointInPolygon([longitude, latitude], rings))) {
      const properties = feature.properties || {};
      return {
        name: properties.name || 'Selected country',
        iso3: properties['ISO3166-1-Alpha-3'],
      };
    }
  }
  return null;
}

function pointInPolygon(point, rings) {
  if (!pointInRing(point, rings[0])) return false;
  return !rings.slice(1).some((hole) => pointInRing(point, hole));
}

function pointInRing([longitude, latitude], ring) {
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const [currentLongitude, currentLatitude] = ring[index];
    const [previousLongitude, previousLatitude] = ring[previous];
    const intersects = currentLatitude > latitude !== previousLatitude > latitude
      && longitude < ((previousLongitude - currentLongitude) * (latitude - currentLatitude))
        / (previousLatitude - currentLatitude) + currentLongitude;
    if (intersects) inside = !inside;
  }
  return inside;
}

export async function fetchEconomicData(iso3) {
  const entries = await Promise.all(Object.entries(INDICATORS).map(async ([key, indicator]) => {
    try {
      const response = await fetch(`${WORLD_BANK_URL}/${iso3}/indicator/${indicator.code}?format=json&per_page=20`);
      if (!response.ok) throw new Error(`World Bank returned ${response.status}`);
      const payload = await response.json();
      const row = payload[1]?.find((item) => item.value !== null);
      return [key, row ? { value: row.value, year: row.date, label: indicator.label, format: indicator.format } : null];
    } catch (error) {
      console.warn(`[WorldView] ${indicator.label} unavailable for ${iso3}:`, error);
      return [key, null];
    }
  }));

  return Object.fromEntries(entries);
}

function getProperty(properties, key) {
  return properties[key]?.getValue?.() || properties[key];
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }).format(value);
}

function formatPercent(value) {
  return `${Number(value).toFixed(2)}%`;
}