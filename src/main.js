/**
 * WorldView entry point: builds the globe, layers and UI, and routes input.
 */
import * as Cesium from 'cesium';
import './styles.css';
import { createGlobe, CameraDirector, pickLonLat } from './globe.js';
import { PostProcessing } from './effects/post-processing.js';
import { PhotorealTiles } from './layers/photoreal-tiles.js';
import { CountriesLayer } from './layers/countries.js';
import { CitiesLayer } from './layers/cities.js';
import { UserMarker } from './layers/user-marker.js';
import { METRICS, fetchLatest, fetchHistory } from './data/economy.js';
import { buildScale } from './data/color-scales.js';
import { Hud } from './ui/hud.js';
import { MetricBar } from './ui/metric-bar.js';
import { CountryCard } from './ui/country-card.js';
import cities from './data/cities.json';

const $ = (id) => document.getElementById(id);
const IDLE_SPIN_AFTER_MS = 45_000;

const state = {
  metric: METRICS[0],
  latest: new Map(), // metricId -> Map<iso3, {value, year}>
  ranks: new Map(), // metricId -> Map<iso3, rank>
  scale: null,
  a: null,
  b: null,
  comparing: false,
};
const historyCache = new Map();

function boot(message, progress) {
  $('boot-status').textContent = message;
  $('boot-bar').style.width = `${progress * 100}%`;
}

async function init() {
  boot('INITIALISING RENDERER', 0.15);
  const viewer = createGlobe('globe');
  const effects = new PostProcessing(viewer);
  const tiles = new PhotorealTiles(viewer);
  const director = new CameraDirector(viewer, {
    onFlightStart: () => tiles.suspend(),
    onFlightEnd: () => tiles.resume(),
  });
  const hud = new Hud(viewer);
  const marker = new UserMarker(viewer);
  tiles.onVisibilityChange((visible) => marker.setSurface(visible));
  tiles.init();

  boot('LOADING BORDERS', 0.35);
  const countries = await new CountriesLayer(viewer).load(`${import.meta.env.BASE_URL}data/countries.geojson`);
  const cityLayer = new CitiesLayer(viewer, cities);

  const card = new CountryCard($('country-card'), {
    onClose: () => closeCard(),
    onCompare: () => {
      state.comparing = !state.comparing;
      renderCard();
    },
    onFlyTo: (country) => director.frame(...padBox(country.frameBox)),
    onClearB: () => setB(null),
  });

  const metricBar = new MetricBar(
    { tabs: $('metric-tabs'), bins: $('legend-bins'), caption: $('legend-caption') },
    METRICS,
    (metric) => selectMetric(metric),
  );

  // ── Data
  async function loadMetric(metric) {
    if (state.latest.has(metric.id)) return state.latest.get(metric.id);
    const raw = await fetchLatest(metric);
    // Keep only codes we can draw; this drops World Bank aggregates like "World" or "High income".
    const latest = new Map([...raw].filter(([iso3]) => countries.get(iso3)));
    state.latest.set(metric.id, latest);
    const ranked = [...latest].sort((x, y) => y[1].value - x[1].value);
    state.ranks.set(metric.id, new Map(ranked.map(([iso3], i) => [iso3, i + 1])));
    return latest;
  }

  async function selectMetric(metric) {
    state.metric = metric;
    metricBar.setActive(metric);
    refreshHover();
    metricBar.setLoading(metric);
    try {
      const latest = await loadMetric(metric);
      if (state.metric !== metric) return;
      state.scale = buildScale(metric, [...latest.values()].map((p) => p.value));
      countries.setColors((iso3) => state.scale.colorFor(latest.get(iso3)?.value));
      const years = [...latest.values()].map((p) => Number(p.year));
      metricBar.setLegend(metric, state.scale, { year: Math.max(...years), count: latest.size });
    } catch (error) {
      console.warn(`[WorldView] ${metric.label} unavailable:`, error);
      if (state.metric === metric) metricBar.setError(metric);
    }
    updateFeed();
    refreshHover();
    if (card.open) renderCard();
  }

  function updateFeed() {
    const loaded = state.latest.size;
    if (loaded === 0) hud.setFeed('OFFLINE', 'error');
    else hud.setFeed(`WORLD BANK ${loaded}/${METRICS.length}`, loaded === METRICS.length ? 'ok' : 'partial');
  }

  function history(metric, country) {
    if (!country) return null;
    const key = `${metric.id}:${country.iso3}`;
    if (!historyCache.has(key)) {
      const request = fetchHistory(metric, country.iso3).catch((error) => {
        historyCache.delete(key);
        throw error;
      });
      historyCache.set(key, request);
    }
    return historyCache.get(key);
  }

  // ── Selection
  function renderCard() {
    if (!state.a) return;
    card.render({
      ...state,
      history: { a: history(state.metric, state.a), b: history(state.metric, state.b) },
    });
    document.body.classList.add('has-card');
  }

  function setA(country) {
    state.a = country;
    state.comparing = false;
    countries.setSelected('a', country.iso3);
    setB(null, false);
    renderCard();
  }

  function setB(country, render = true) {
    state.b = country;
    state.comparing = false;
    countries.setSelected('b', country?.iso3 ?? null);
    if (render) renderCard();
  }

  function closeCard() {
    state.a = state.b = null;
    state.comparing = false;
    countries.setSelected('a', null);
    countries.setSelected('b', null);
    card.hide();
    document.body.classList.remove('has-card');
  }

  function selectCountry(country, { compare = false } = {}) {
    if (state.a && (compare || state.comparing) && country.iso3 !== state.a.iso3) setB(country);
    else setA(country);
  }

  // ── Pointer input
  const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
  const hoverLabel = $('hover-label');
  let pendingMove = null;
  let lastPointer = null;
  const refreshHover = () => {
    if (lastPointer && !hoverLabel.hidden) handleHover(lastPointer);
  };
  let idleSince = performance.now();

  handler.setInputAction((movement) => {
    idleSince = performance.now();
    if (!pendingMove) requestAnimationFrame(() => handleHover(pendingMove));
    pendingMove = movement.endPosition.clone();
  }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

  function handleHover(position) {
    pendingMove = null;
    lastPointer = position;
    const city = cityLayer.pick(position);
    const point = pickLonLat(viewer, position);
    hud.setCursor(point);
    const country = !city && point ? countries.countryAt(point.lon, point.lat) : null;
    countries.setHovered(country?.iso3 ?? null);
    viewer.canvas.style.cursor = city || country ? 'pointer' : '';

    if (city) {
      showHoverLabel(position, `<b>${city.name}</b><span>CLICK TO FLY IN</span>`);
    } else if (country) {
      const datum = state.latest.get(state.metric.id)?.get(country.iso3);
      const value = datum ? `${state.metric.format(datum.value)} <em>${datum.year}</em>` : 'No data';
      const hint = state.a && state.a.iso3 !== country.iso3
        ? (state.comparing ? 'CLICK TO COMPARE' : 'SHIFT + CLICK TO COMPARE')
        : '';
      showHoverLabel(position, `<b>${escapeHtml(country.name)}</b><span>${state.metric.label}: ${value}</span>${hint ? `<span class="hint">${hint}</span>` : ''}`);
    } else {
      hoverLabel.hidden = true;
    }
  }

  function showHoverLabel(position, html) {
    hoverLabel.innerHTML = html;
    hoverLabel.hidden = false;
    const x = Math.min(position.x + 16, window.innerWidth - hoverLabel.offsetWidth - 12);
    const y = Math.min(position.y + 16, window.innerHeight - hoverLabel.offsetHeight - 12);
    hoverLabel.style.transform = `translate(${x}px, ${y}px)`;
  }

  const onClick = (compare) => (click) => {
    idleSince = performance.now();
    const city = cityLayer.pick(click.position);
    if (city) {
      director.focus(city.lon, city.lat, city.zoom);
      return;
    }
    const point = pickLonLat(viewer, click.position);
    const country = point && countries.countryAt(point.lon, point.lat);
    if (country) selectCountry(country, { compare });
    else if (state.comparing) {
      state.comparing = false;
      renderCard();
    } else if (card.open) closeCard();
  };
  handler.setInputAction(onClick(false), Cesium.ScreenSpaceEventType.LEFT_CLICK);
  handler.setInputAction(onClick(true), Cesium.ScreenSpaceEventType.LEFT_CLICK, Cesium.KeyboardEventModifier.SHIFT);

  handler.setInputAction((click) => {
    // On photoreal tiles the depth buffer gives the true surface; otherwise use the ellipsoid.
    let cartesian = tiles.visible && viewer.scene.pickPositionSupported
      ? viewer.scene.pickPosition(click.position)
      : undefined;
    cartesian ??= pickLonLat(viewer, click.position)?.cartesian;
    if (cartesian) marker.place(cartesian, { onTiles: tiles.visible });
  }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);

  for (const type of ['WHEEL', 'LEFT_DOWN', 'RIGHT_DOWN', 'MIDDLE_DOWN', 'PINCH_START']) {
    handler.setInputAction(() => { idleSince = performance.now(); }, Cesium.ScreenSpaceEventType[type]);
  }
  viewer.canvas.addEventListener('pointerleave', () => {
    hoverLabel.hidden = true;
    countries.setHovered(null);
    hud.setCursor(null);
  });

  // Slow orbit when nobody is touching the globe.
  let lastFrame = performance.now();
  viewer.scene.preRender.addEventListener(() => {
    const now = performance.now();
    const dt = (now - lastFrame) / 1000;
    lastFrame = now;
    const idle = now - idleSince > IDLE_SPIN_AFTER_MS;
    if (idle && !director.flying && !card.open && director.altitude > 8_000_000 && document.hasFocus()) {
      viewer.camera.rotate(Cesium.Cartesian3.UNIT_Z, -0.02 * dt);
    }
  });

  // ── Keyboard
  const help = $('help');
  const toggleHelp = (show = help.hidden) => {
    help.hidden = !show;
    if (show) help.querySelector('[data-close]').focus();
  };
  help.addEventListener('click', (event) => {
    if (event.target === help || event.target.closest('[data-close]')) toggleHelp(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest?.('input, textarea, select')) return;
    idleSince = performance.now();
    const key = event.key.toLowerCase();

    if (key === 'escape') {
      if (!help.hidden) toggleHelp(false);
      else if (state.comparing) { state.comparing = false; renderCard(); }
      else if (state.b) setB(null);
      else if (card.open) closeCard();
      return;
    }
    if (!help.hidden && key !== '?') return;

    const metricIndex = Number(key) - 1;
    if (Number.isInteger(metricIndex) && METRICS[metricIndex]) {
      selectMetric(METRICS[metricIndex]);
      return;
    }
    switch (key) {
      case '?':
      case 'h':
        toggleHelp();
        break;
      case 'r':
        director.home();
        break;
      case 'm':
        if (marker.placed) {
          const { lon, lat, cameraAltitude, onTiles } = marker.placement;
          director.focus(lon, lat, Math.min(cameraAltitude, 1_500_000), { pitchDegrees: onTiles ? -45 : -89.9 });
        }
        break;
      case 'x':
        effects.toggle();
        break;
      case 'f':
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen().catch(() => {});
        break;
      default:
    }
  });

  // ── Data: active metric first, the rest in the background for the country card.
  boot('CONNECTING TO WORLD BANK', 0.7);
  await selectMetric(state.metric);
  Promise.allSettled(METRICS.slice(1).map(loadMetric)).then(() => {
    updateFeed();
    if (card.open) renderCard();
  });

  boot('ONLINE', 1);
  setTimeout(() => $('boot').classList.add('is-done'), 300);
  setTimeout(() => $('boot').remove(), 1300);

  if (import.meta.env.DEV) window.__worldview = { viewer, countries, state };
}

function padBox([west, south, east, north]) {
  const padLon = (east - west) * 0.15;
  const padLat = (north - south) * 0.15;
  return [west - padLon, Math.max(-89, south - padLat), east + padLon, Math.min(89, north + padLat)];
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

init().catch((error) => {
  console.error('[WorldView] Initialisation failed:', error);
  $('boot-status').textContent = `FAILED: ${error.message}`;
  $('boot').classList.add('is-error');
});
