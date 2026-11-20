/**
 * WorldView entry point: builds the globe, layers and UI, holds app state, routes input.
 */
import * as Cesium from 'cesium';
import './styles.css';
import { createGlobe, CameraDirector, pickLonLat } from './globe.js';
import { PostProcessing } from './effects/post-processing.js';
import { PhotorealTiles } from './layers/photoreal-tiles.js';
import { CountriesLayer } from './layers/countries.js';
import { CitiesLayer } from './layers/cities.js';
import { UserMarker } from './layers/user-marker.js';
import { METRICS, fetchPanel, prefetchPanel } from './data/economy.js';
import { buildScale, dimColor } from './data/color-scales.js';
import { fetchLatestRates, fetchYearRates, quote, currencyHome, FX_FIRST_YEAR } from './data/fx.js';
import { fetchCommodities, priceAt, commoditiesAvailable } from './data/commodities.js';
import { Timeline } from './data/timeline.js';
import { QualityController } from './quality.js';
import { Hud } from './ui/hud.js';
import { MetricBar } from './ui/metric-bar.js';
import { CountryCard } from './ui/country-card.js';
import { HubCard } from './ui/hub-card.js';
import { TimelineBar } from './ui/timeline-bar.js';
import { escapeHtml } from './ui/dom.js';
import cities from './data/cities.json';

const $ = (id) => document.getElementById(id);
const IDLE_SPIN_AFTER_MS = 45_000;
// In 'latest reported' mode, figures this many years behind the newest one are dimmed.
const STALE_AFTER_YEARS = 2;
const FX_POLL_MS = 15 * 60 * 1000;
const COMMODITY_POLL_MS = 10 * 60 * 1000;

const state = {
  metric: METRICS[0], // the selected tab; see active() for the panel actually shown
  realPrices: false, // money metrics in constant 2015 US$ instead of current US$
  panels: new Map(), // metricId -> Panel
  scales: new Map(), // metricId -> scale built over every year, so colours mean the same in 1995 and today
  snapshotCache: new Map(), // `${metricId}:${year}` -> { snapshot, ranks }
  a: null,
  b: null,
  comparing: false,
  hub: null, // city whose market card is open
  fx: new Map(), // 'live' | year -> rates table (or null before 1999)
  fxStatus: 'loading',
  commodities: null,
  commoditiesStatus: commoditiesAvailable ? 'loading' : 'off',
};
const timeline = new Timeline();
/** The metric whose panel is shown for a tab: its constant-price twin when that is switched on. */
const active = (metric) => (state.realPrices && metric.realVariant) || metric;

function boot(message, progress) {
  performance.mark(`boot:${message}`); // startup stages show up in DevTools' Performance panel
  $('boot-status').textContent = message;
  $('boot-bar').parentElement.style.setProperty('--p', `${progress * 100}%`);
  $('boot-pct').textContent = `${Math.round(progress * 100)}%`;
}

async function init() {
  boot('Starting renderer…', 0.15);
  const viewer = createGlobe('globe');
  if (import.meta.env.DEV) window.__viewer = viewer; // for profiling in dev builds only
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
  const qualityToast = $('quality-toast');
  let toastTimer = 0;
  const quality = new QualityController(viewer, {
    tiles,
    onChange: (q) => {
      if (!q.announce) return; // quiet at start-up; speaks on key presses and automatic step-downs
      qualityToast.textContent = `Graphics: ${q.label}`;
      qualityToast.title = q.reason;
      qualityToast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { qualityToast.hidden = true; }, 2200);
    },
  });
  quality.announce = true;
  if (import.meta.env.DEV) window.__quality = quality;

  boot('Loading borders…', 0.35);
  prefetchPanel(state.metric); // the World Bank request runs while the borders build
  const countries = await new CountriesLayer(viewer).load(`${import.meta.env.BASE_URL}data/countries.geojson`);
  const cityLayer = new CitiesLayer(viewer, cities);

  const cardRoot = $('country-card');
  const countryCard = new CountryCard(cardRoot, {
    onClose: () => closeCard(),
    onCompare: () => {
      state.comparing = !state.comparing;
      renderCard();
    },
    onFlyTo: (country) => director.frame(...padBox(country.frameBox)),
    onClearB: () => setB(null),
  });
  const hubCard = new HubCard(cardRoot, {
    onClose: () => closeCard(),
    onFlyTo: (city) => director.focus(city.lon, city.lat, city.zoom),
  });

  const metricBar = new MetricBar(
    { tabs: $('metric-tabs'), bins: $('legend-bins'), caption: $('legend-caption') },
    METRICS,
    (metric) => selectMetric(metric),
  );
  new TimelineBar($('timeline'), timeline);

  const realToggle = document.createElement('button');
  realToggle.type = 'button';
  realToggle.className = 'real-toggle';
  realToggle.title = 'Adjust for US dollar inflation (constant 2015 US$), so rewinding shows real growth';
  $('metric-tabs').after(realToggle);
  const renderRealToggle = () => {
    realToggle.hidden = !state.metric.real;
    realToggle.textContent = state.realPrices ? 'Real · 2015 US$' : 'Nominal · current US$';
    realToggle.setAttribute('aria-pressed', String(state.realPrices));
  };
  realToggle.addEventListener('click', () => {
    state.realPrices = !state.realPrices;
    selectMetric(state.metric);
    // The card lists both money metrics, so fetch the other twin too.
    Promise.allSettled(METRICS.filter((m) => m.real).map((m) => loadPanel(active(m)))).then(() => renderCard());
  });

  // ── Economic panels
  async function loadPanel(metric) {
    if (state.panels.has(metric.id)) return state.panels.get(metric.id);
    const panel = await fetchPanel(metric, (iso3) => Boolean(countries.get(iso3)));
    state.panels.set(metric.id, panel);
    state.scales.set(metric.id, buildScale(metric, panel.allValues()));
    return panel;
  }

  function snapshotFor(metric, year) {
    const key = `${metric.id}:${year ?? 'live'}`;
    if (!state.snapshotCache.has(key)) {
      const panel = state.panels.get(metric.id);
      if (!panel) return null;
      const snapshot = panel.snapshot(year);
      const ranked = [...snapshot].sort((x, y) => y[1].value - x[1].value);
      state.snapshotCache.set(key, { snapshot, ranks: new Map(ranked.map(([iso3], i) => [iso3, i + 1])) });
    }
    return state.snapshotCache.get(key);
  }

  /** In 'latest reported' mode, the first year that is not dimmed as out of date; else null. */
  function staleCutoff(metric) {
    const panel = state.panels.get(metric.id);
    return timeline.year === null && panel ? panel.lastYear - STALE_AFTER_YEARS : null;
  }

  function recolor({ animate = true } = {}) {
    const metric = active(state.metric);
    const entry = snapshotFor(metric, timeline.year);
    const scale = state.scales.get(metric.id);
    if (!entry || !scale) return;
    const cutoff = staleCutoff(metric);
    let staleCount = 0;
    countries.setColors((iso3) => {
      const point = entry.snapshot.get(iso3);
      const color = scale.colorFor(point?.value);
      if (point && cutoff !== null && point.year < cutoff) {
        staleCount++;
        return dimColor(color);
      }
      return color;
    }, { animate });
    metricBar.setLegend(metric, scale, {
      count: entry.snapshot.size,
      staleBefore: staleCount ? cutoff : null,
      staleCount,
      cachedAt: state.panels.get(metric.id)?.cachedAt ?? null,
      when: timeline.year === null ? 'latest reported' : String(timeline.year),
    });
  }

  async function selectMetric(metric) {
    state.metric = metric;
    metricBar.setActive(metric);
    renderRealToggle();
    const shown = active(metric);
    if (!state.panels.has(shown.id)) metricBar.setLoading(shown);
    try {
      await loadPanel(shown);
      if (active(state.metric) !== shown) return;
      recolor();
    } catch (error) {
      console.warn(`[WorldView] ${shown.label} unavailable:`, error);
      if (active(state.metric) === shown) metricBar.setError(shown);
    }
    updateFeed();
    refreshHover();
    renderCard();
  }

  // ── FX and commodities
  async function ensureFx(year) {
    const key = year ?? 'live';
    if (state.fx.has(key)) {
      state.fxStatus = state.fx.get(key) ? 'ok' : 'none';
      return state.fx.get(key);
    }
    state.fxStatus = 'loading';
    try {
      const table = year === null ? await fetchLatestRates() : await fetchYearRates(year);
      state.fx.set(key, table);
      if (timeline.year === year) state.fxStatus = table ? 'ok' : 'none';
      return table;
    } catch (error) {
      console.warn('[WorldView] FX unavailable:', error);
      if (timeline.year === year) state.fxStatus = 'error';
      return null;
    }
  }

  async function pollFx() {
    const previous = state.fx.get('live');
    state.fx.delete('live');
    const table = await ensureFx(null);
    if (!table) {
      if (previous) state.fx.set('live', previous);
      return;
    }
    if (timeline.live && previous && previous.date !== table.date) rippleHubs();
    if (timeline.live) renderCard();
    updateFeed();
  }

  async function pollCommodities() {
    if (!commoditiesAvailable) return;
    try {
      const fresh = await fetchCommodities();
      const before = state.commodities;
      state.commodities = fresh;
      state.commoditiesStatus = 'ok';
      if (before && timeline.live) {
        const changed = [...fresh.keys()].filter((id) => priceAt(fresh.get(id))?.value !== priceAt(before.get(id))?.value);
        if (changed.length) rippleHubs((city) => city.market.commodities.some((id) => changed.includes(id)));
      }
    } catch (error) {
      console.warn('[WorldView] Market feed unavailable:', error);
      if (!state.commodities) state.commoditiesStatus = 'error';
    }
    updateFeed();
    renderCard();
  }

  /** Send a ripple from hubs, coloured by how their currency (or first commodity) moved. */
  function rippleHubs(filter = () => true) {
    const year = timeline.year;
    const fx = state.fx.get(year ?? 'live');
    for (const city of cityLayer.hubs) {
      if (!filter(city)) continue;
      const { currency, commodities: ids } = city.market;
      let change = null;
      if (currency !== 'USD') change = quote(fx, currencyHome(currency), year)?.change ?? null;
      if (change === null && ids.length) change = priceAt(state.commodities?.get(ids[0]), year)?.change ?? null;
      setTimeout(() => cityLayer.ripple(city, change ?? 0), Math.random() * 500);
    }
  }

  function updateFeed() {
    const sources = [
      ['World Bank', state.panels.size > 0],
      ['ECB FX', state.fx.has('live') && state.fx.get('live') !== null],
      ...(commoditiesAvailable ? [['Commodities', state.commoditiesStatus === 'ok']] : []),
    ];
    const up = sources.filter(([, ok]) => ok).length;
    const title = sources.map(([name, ok]) => `${name}: ${ok ? 'connected' : 'unavailable'}`).join('\n');
    if (!timeline.live) hud.setFeed(`ARCHIVE ${timeline.year}`, 'archive', title);
    else if (up === 0) hud.setFeed('OFFLINE', 'error', title);
    else hud.setFeed(`LIVE ${up}/${sources.length}`, up === sources.length ? 'ok' : 'partial', title);
  }

  // ── Timeline
  timeline.onChange(async () => {
    const year = timeline.year;
    document.body.classList.toggle('is-archive', year !== null);
    $('epoch').textContent = year ?? '';
    cityLayer.setArchive(year !== null);
    recolor();
    updateFeed();
    refreshHover();
    renderCard();
    if (year !== null && year < FX_FIRST_YEAR) state.fxStatus = 'none';
    await ensureFx(year);
    if (timeline.year !== year) return;
    renderCard();
    rippleHubs();
  });

  // ── Cards
  function renderCard() {
    const year = timeline.year;
    if (state.hub) {
      hubCard.render({
        city: state.hub, year,
        fx: state.fx.get(year ?? 'live') ?? null, fxStatus: state.fxStatus,
        commodities: state.commodities, commoditiesStatus: state.commoditiesStatus,
      });
    } else if (state.a) {
      const snapshots = new Map();
      const ranks = new Map();
      for (const metric of METRICS.map(active)) {
        const entry = snapshotFor(metric, year);
        if (!entry) continue;
        snapshots.set(metric.id, entry.snapshot);
        ranks.set(metric.id, entry.ranks);
      }
      countryCard.render({
        a: state.a, b: state.b, comparing: state.comparing, metric: active(state.metric), metrics: METRICS.map(active), year,
        snapshots, ranks, panels: state.panels,
        fx: state.fx.get(year ?? 'live') ?? null, fxStatus: state.fxStatus,
      });
    } else {
      return;
    }
    document.body.classList.add('has-card');
  }

  function setA(country) {
    state.hub = null;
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

  function openHub(city) {
    closeCard();
    state.hub = city;
    renderCard();
  }

  function closeCard() {
    state.a = state.b = state.hub = null;
    state.comparing = false;
    countries.setSelected('a', null);
    countries.setSelected('b', null);
    cardRoot.hidden = true;
    cardRoot.replaceChildren();
    document.body.classList.remove('has-card');
  }

  function selectCountry(country, { compare = false } = {}) {
    if (state.a && (compare || state.comparing) && country.iso3 !== state.a.iso3) setB(country);
    else setA(country);
    refreshHover(); // the label's compare hint depends on the selection
  }

  // ── Pointer input
  const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
  const hoverLabel = $('hover-label');
  let latestMove = null;
  let hoverScheduled = false;
  let lastPointer = null;
  let pointerInside = false; // a frame-delayed hover must not reopen the label after the pointer has left
  let idleSince = performance.now();
  const refreshHover = () => {
    if (pointerInside && lastPointer && !hoverLabel.hidden) handleHover(lastPointer);
  };

  // At most one hover update per frame, always for the latest pointer position.
  const onMove = (movement) => {
    idleSince = performance.now();
    pointerInside = true;
    latestMove = movement.endPosition.clone();
    if (hoverScheduled) return;
    hoverScheduled = true;
    requestAnimationFrame(() => {
      hoverScheduled = false;
      if (pointerInside) handleHover(latestMove);
    });
  };
  // Cesium dispatches per modifier, so hovering with Shift held (to compare) needs its own registration.
  handler.setInputAction(onMove, Cesium.ScreenSpaceEventType.MOUSE_MOVE);
  handler.setInputAction(onMove, Cesium.ScreenSpaceEventType.MOUSE_MOVE, Cesium.KeyboardEventModifier.SHIFT);

  function handleHover(position) {
    lastPointer = position;
    const city = cityLayer.pick(position);
    const point = pickLonLat(viewer, position);
    hud.setCursor(point);
    const country = !city && point ? countries.countryAt(point.lon, point.lat) : null;
    countries.setHovered(country?.iso3 ?? null);
    viewer.canvas.style.cursor = city || country ? 'pointer' : '';

    if (city) {
      showHoverLabel(position, `<b>${escapeHtml(city.name)}</b><span>${city.market ? 'Market hub · click for prices' : 'Click to fly in'}</span>`);
    } else if (country) {
      const metric = active(state.metric);
      const datum = snapshotFor(metric, timeline.year)?.snapshot.get(country.iso3);
      const cutoff = staleCutoff(metric);
      const old = datum && cutoff !== null && datum.year < cutoff ? ' · older figure' : '';
      const value = datum ? `${metric.format(datum.value)} <em>${datum.year}${old}</em>` : 'No data';
      const hint = state.a && state.a.iso3 !== country.iso3
        ? (state.comparing ? 'Click to compare' : 'Shift + click to compare')
        : '';
      showHoverLabel(position, `<b>${escapeHtml(country.name)}</b><span>${metric.label}: ${value}</span>${hint ? `<span class="hint">${hint}</span>` : ''}`);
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
      if (city.market) openHub(city);
      else director.focus(city.lon, city.lat, city.zoom);
      return;
    }
    const point = pickLonLat(viewer, click.position);
    const country = point && countries.countryAt(point.lon, point.lat);
    if (country) selectCountry(country, { compare });
    else if (state.comparing) {
      state.comparing = false;
      renderCard();
    } else if (!cardRoot.hidden) closeCard();
  };
  handler.setInputAction(onClick(false), Cesium.ScreenSpaceEventType.LEFT_CLICK);
  handler.setInputAction(onClick(true), Cesium.ScreenSpaceEventType.LEFT_CLICK, Cesium.KeyboardEventModifier.SHIFT);

  handler.setInputAction((click) => {
    // On photoreal tiles the depth buffer gives the true surface; otherwise use the ellipsoid.
    let cartesian = tiles.visible && viewer.scene.pickPositionSupported
      ? viewer.scene.pickPosition(click.position)
      : undefined;
    cartesian ??= pickLonLat(viewer, click.position)?.cartesian;
    if (cartesian) {
      marker.place(cartesian, { onTiles: tiles.visible });
      viewer.scene.requestRender();
    }
  }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);

  for (const type of ['WHEEL', 'LEFT_DOWN', 'RIGHT_DOWN', 'MIDDLE_DOWN', 'PINCH_START']) {
    handler.setInputAction(() => { idleSince = performance.now(); }, Cesium.ScreenSpaceEventType[type]);
  }
  const clearHover = () => {
    pointerInside = false;
    lastPointer = null;
    hoverLabel.hidden = true;
    countries.setHovered(null);
    hud.setCursor(null);
    viewer.canvas.style.cursor = '';
  };
  viewer.canvas.addEventListener('pointerleave', clearHover);
  // Switching window or tab can skip pointerleave entirely.
  window.addEventListener('blur', clearHover);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearHover(); });

  // Slow orbit when nobody is touching the globe. Decorative, so it steps at the ambient
  // rate and stays off for reduced motion; the camera change itself triggers the redraw.
  let lastSpin = performance.now();
  viewer.renderLoop.onTick((now, loop) => {
    if (!loop.ambientDue) return false;
    const dt = Math.min(0.1, (now - lastSpin) / 1000);
    lastSpin = now;
    const idle = now - idleSince > IDLE_SPIN_AFTER_MS;
    if (idle && !loop.reducedMotion && !director.flying && cardRoot.hidden && director.altitude > 8_000_000 && document.hasFocus()) {
      viewer.camera.rotate(Cesium.Cartesian3.UNIT_Z, -0.02 * dt);
    }
    return false;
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
    if (event.target.closest?.('input:not([type=range]), textarea, select')) return;
    idleSince = performance.now();
    const key = event.key.toLowerCase();

    if (key === 'escape') {
      if (!help.hidden) toggleHelp(false);
      else if (state.comparing) { state.comparing = false; renderCard(); }
      else if (state.b) setB(null);
      else if (!cardRoot.hidden) closeCard();
      return;
    }
    if (!help.hidden && key !== '?') return;

    const metricIndex = Number(key) - 1;
    if (Number.isInteger(metricIndex) && METRICS[metricIndex]) {
      selectMetric(METRICS[metricIndex]);
      return;
    }
    switch (key) {
      case 'arrowleft':
      case 'arrowright':
        // The slider handles its own arrows when focused.
        if (event.target.matches?.('input[type=range]')) return;
        event.preventDefault();
        timeline.pause();
        timeline.step(key === 'arrowleft' ? -1 : 1);
        break;
      case ' ':
        if (event.target.closest?.('button')) return;
        event.preventDefault();
        timeline.toggle();
        break;
      case 'l':
        timeline.pause();
        timeline.set(null);
        break;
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
      case 'q':
        quality.cycle();
        break;
      case 'f':
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen().catch(() => {});
        break;
      default:
    }
  });

  // ── Data: active metric first, everything else in the background.
  boot('Connecting to data…', 0.7);
  await selectMetric(state.metric);
  Promise.allSettled(METRICS.slice(1).map(loadPanel)).then(() => {
    updateFeed();
    renderCard();
  });
  pollFx();
  pollCommodities();
  setInterval(pollFx, FX_POLL_MS);
  setInterval(pollCommodities, COMMODITY_POLL_MS);

  boot('Ready', 1);
  setTimeout(() => $('boot').classList.add('is-done'), 300);
  setTimeout(() => $('boot').remove(), 1300);

  if (import.meta.env.MODE !== 'production') window.__worldview = { viewer, countries, cityLayer, state, timeline };
}

function padBox([west, south, east, north]) {
  const padLon = (east - west) * 0.15;
  const padLat = (north - south) * 0.15;
  return [west - padLon, Math.max(-89, south - padLat), east + padLon, Math.min(89, north + padLat)];
}

init().catch((error) => {
  console.error('[WorldView] Initialisation failed:', error);
  $('boot-status').textContent = `Couldn't start: ${error.message}`;
  $('boot').classList.add('is-error');
});
