/**
 * WorldView entry point: builds the globe, layers and UI, holds app state, routes input.
 */
import * as Cesium from 'cesium';
import './styles.css';
import { createGlobe, CameraDirector, pickLonLat } from './globe.js';
import { PostProcessing } from './effects/post-processing.js';
import { PhotorealTiles, SHOW_BELOW_METRES } from './layers/photoreal-tiles.js';
import { CountriesLayer } from './layers/countries.js';
import { CitiesLayer } from './layers/cities.js';
import { UserMarker } from './layers/user-marker.js';
import { METRICS, FIRST_YEAR, fetchPanel, prefetchPanel } from './data/economy.js';
import { buildScale, dimColor } from './data/color-scales.js';
import { SPANS, changeSnapshot, changeBreaks, formatChange } from './data/change.js';
import { fetchLatestRates, fetchYearRates, quote, currencyHome, FX_FIRST_YEAR } from './data/fx.js';
import { fetchCommodities, priceAt, commoditiesAvailable } from './data/commodities.js';
import { Timeline, LAST_YEAR } from './data/timeline.js';
import { QualityController } from './quality.js';
import { Hud } from './ui/hud.js';
import { MetricBar } from './ui/metric-bar.js';
import { CountryCard } from './ui/country-card.js';
import { HubCard } from './ui/hub-card.js';
import { TimelineBar } from './ui/timeline-bar.js';
import { escapeHtml } from './ui/dom.js';
import { ordinal } from './ui/format.js';
import { trendFor, sparklinePath } from './ui/peek.js';
import cities from './data/cities.json';

const $ = (id) => document.getElementById(id);
const IDLE_SPIN_AFTER_MS = 45_000;
// In 'latest reported' mode, figures this many years behind the newest one are dimmed.
const STALE_AFTER_YEARS = 2;
const SHORT_FLIGHT_METRES = 60_000;
const PLACE_CITY_RADIUS_KM = 40;
const ZOOM_HINT_BELOW_METRES = 30_000;
const FX_POLL_MS = 15 * 60 * 1000;
const COMMODITY_POLL_MS = 10 * 60 * 1000;

const state = {
  metric: METRICS[0], // the selected tab; see active() for the panel actually shown
  realPrices: false, // money metrics in constant 2015 US$ instead of current US$
  span: null, // null = level view; 5 | 10 | 20 = change over that many years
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

/**
 * Shareable view in the URL hash: #m=inflation&y=2015&d=10&r=1&c=EGY,SDN
 * (metric, year, change span, real prices, selected countries). Unknown values are ignored.
 */
function readSharedView() {
  const params = new URLSearchParams(location.hash.slice(1));
  const year = Number(params.get('y'));
  const span = Number(params.get('d'));
  return {
    metric: METRICS.find((m) => m.id === params.get('m')) ?? null,
    year: Number.isInteger(year) && year > 0 ? year : null,
    span: SPANS.includes(span) ? span : null,
    real: params.get('r') === '1',
    countries: (params.get('c') || '').split(',').filter((code) => /^[A-Z]{3}$/.test(code)).slice(0, 2),
  };
}

function writeSharedView() {
  const params = new URLSearchParams();
  params.set('m', state.metric.id);
  if (timeline.year !== null) params.set('y', timeline.year);
  if (state.span) params.set('d', state.span);
  if (state.realPrices) params.set('r', '1');
  const selected = [state.a?.iso3, state.b?.iso3].filter(Boolean);
  if (selected.length) params.set('c', selected.join(','));
  // replaceState: scrubbing the timeline shouldn't fill the back button with every year.
  history.replaceState(null, '', `${location.pathname}${location.search}#${params}`);
}

function boot(message, progress) {
  performance.mark(`boot:${message}`); // startup stages show up in DevTools' Performance panel
  $('boot-status').textContent = message;
  $('boot-bar').parentElement.style.setProperty('--p', `${progress * 100}%`);
  $('boot-pct').textContent = `${Math.round(progress * 100)}%`;
}

async function init() {
  const shared = readSharedView(); // a link someone sent: applied as data arrives
  if (shared.metric) state.metric = shared.metric;
  state.span = shared.span;
  state.realPrices = shared.real;
  boot('Starting renderer…', 0.15);
  const viewer = createGlobe('globe');
  if (import.meta.env.DEV) window.__viewer = viewer; // for profiling in dev builds only
  const effects = new PostProcessing(viewer);
  const tiles = new PhotorealTiles(viewer);
  const director = new CameraDirector(viewer, {
    // Long flights drop the tiles so they don't stream for every city passed over; short hops
    // (M back to a nearby marker) keep them.
    onFlightStart: ({ distance }) => { if (distance > SHORT_FLIGHT_METRES) tiles.suspend(); },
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
  realToggle.className = 'metric-chip';
  realToggle.title = 'Adjust for US dollar inflation (constant 2015 US$), so rewinding shows real growth';
  // One Range button cycles level → 5y → 10y → 20y → level (D on the keyboard). Spans that would
  // start before the data does (1990) are skipped.
  const viewButton = document.createElement('button');
  viewButton.type = 'button';
  viewButton.className = 'metric-chip view-cycle';
  const allowedSpans = () => {
    const end = timeline.year ?? LAST_YEAR;
    return SPANS.filter((span) => end - span >= FIRST_YEAR);
  };
  const cycleView = () => {
    const order = [null, ...allowedSpans()];
    state.span = order[(order.indexOf(state.span) + 1) % order.length];
    renderViewToggle();
    recolor();
    refreshHover();
  };
  viewButton.addEventListener('click', cycleView);
  const renderViewToggle = () => {
    if (state.span && !allowedSpans().includes(state.span)) state.span = null;
    viewButton.textContent = state.span ? `Range ${state.span}y` : 'Range';
    viewButton.setAttribute('aria-pressed', String(Boolean(state.span)));
    const next = [null, ...allowedSpans()][([null, ...allowedSpans()].indexOf(state.span) + 1) % (allowedSpans().length + 1)];
    viewButton.title = `${state.span ? `Change over ${state.span} years` : 'Showing levels'} · click for ${next ? `${next}-year change` : 'levels'} (D)`;
    viewButton.setAttribute('aria-label', viewButton.title);
    renderMoreDot();
  };
  // Tabs and the two chips share one row.
  const metricRow = document.createElement('div');
  metricRow.className = 'metric-row';
  $('metric-tabs').before(metricRow);
  // Range and Real/Nominal start tucked behind a "…" button; a dot on it shows when either is on.
  const moreButton = document.createElement('button');
  moreButton.type = 'button';
  moreButton.className = 'metric-chip metric-more';
  // Three dots drawn as an icon so they sit on the button's centre line (a typed … sits on the baseline).
  moreButton.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="3" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="8" cy="13" r="1.5"/></svg>';
  moreButton.setAttribute('aria-label', 'More options: range and real prices');
  moreButton.setAttribute('aria-expanded', 'false');
  const moreGroup = document.createElement('span');
  moreGroup.className = 'metric-options';
  moreGroup.hidden = true;
  moreGroup.append(viewButton, realToggle);
  const setMoreOpen = (open) => {
    moreGroup.hidden = !open;
    moreButton.setAttribute('aria-expanded', String(open));
  };
  moreButton.addEventListener('click', () => setMoreOpen(moreGroup.hidden));
  document.addEventListener('pointerdown', (event) => {
    if (!moreGroup.hidden && !metricRow.contains(event.target)) setMoreOpen(false);
  });
  const renderMoreDot = () => moreButton.classList.toggle('has-active', Boolean(state.span) || (state.realPrices && Boolean(state.metric.real)));
  // One pill holds the dots and, when open, the options.
  const morePill = document.createElement('span');
  morePill.className = 'more-pill';
  morePill.append(moreButton, moreGroup);
  metricRow.append($('metric-tabs'), morePill);
  renderViewToggle();
  const renderRealToggle = () => {
    realToggle.hidden = !state.metric.real;
    realToggle.textContent = state.realPrices ? 'Real' : 'Nominal';
    realToggle.setAttribute('aria-pressed', String(state.realPrices));
    realToggle.setAttribute('aria-label', state.realPrices ? 'Real prices (constant 2015 US$) on' : 'Real prices off: current US$');
    renderMoreDot();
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

  /** Change over state.span years, cached like the level snapshots. */
  function changeView(metric) {
    const panel = state.panels.get(metric.id);
    if (!panel) return null;
    const key = `${metric.id}:${timeline.year ?? 'live'}:d${state.span}`;
    if (!state.snapshotCache.has(key)) state.snapshotCache.set(key, changeSnapshot(panel, metric, timeline.year, state.span));
    const scaleKey = `${metric.id}:d${state.span}`;
    if (!state.scales.has(scaleKey)) state.scales.set(scaleKey, buildScale({ scale: 'diverging', breaks: changeBreaks(panel, metric, state.span) }, []));
    return { snapshot: state.snapshotCache.get(key), scale: state.scales.get(scaleKey) };
  }

  function recolorChange(metric, { animate }) {
    const view = changeView(metric);
    if (!view) return;
    const cutoff = staleCutoff(metric);
    let staleCount = 0;
    countries.setColors((iso3) => {
      const point = view.snapshot.get(iso3);
      const color = view.scale.colorFor(point?.value);
      if (point && cutoff !== null && point.toYear < cutoff) {
        staleCount++;
        return dimColor(color);
      }
      return color;
    }, { animate });
    const legendMetric = {
      label: `${metric.label}: change over ${state.span} years`,
      unit: metric.change === 'pct' ? '% change' : 'percentage points',
      format: (v) => formatChange(metric, v),
    };
    metricBar.setLegend(legendMetric, view.scale, {
      count: view.snapshot.size,
      staleBefore: staleCount ? cutoff : null,
      staleCount,
      cachedAt: state.panels.get(metric.id)?.cachedAt ?? null,
      when: timeline.year === null ? 'to latest reported year' : `${timeline.year - state.span}–${timeline.year}`,
    });
    renderMovers(metric, view.snapshot);
  }

  /** Top three risers and fallers, each a link that selects and frames the country. */
  function renderMovers(metric, snapshot) {
    const el = $('movers');
    el.replaceChildren();
    el.hidden = !snapshot;
    if (!snapshot) return;
    const ranked = [...snapshot].sort((x, y) => y[1].value - x[1].value);
    const group = (label, items) => {
      const span = document.createElement('span');
      span.className = 'movers-group';
      span.append(label);
      for (const [iso3, point] of items) {
        const country = countries.get(iso3);
        if (!country) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = `${country.name} ${formatChange(metric, point.value)}`;
        button.title = `${point.fromYear}–${point.toYear}`;
        button.addEventListener('click', () => {
          selectCountry(country);
          director.frame(...padBox(country.frameBox));
        });
        span.append(button);
      }
      return span;
    };
    el.append(group('▲', ranked.slice(0, 3)), group('▼', ranked.slice(-3).reverse()));
  }

  function recolor({ animate = true } = {}) {
    const metric = active(state.metric);
    writeSharedView();
    if (state.span) {
      recolorChange(metric, { animate });
      return;
    }
    renderMovers(metric, null);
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
    renderViewToggle();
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
    writeSharedView();
  }

  function setB(country, render = true) {
    state.b = country;
    state.comparing = false;
    countries.setSelected('b', country?.iso3 ?? null);
    if (render) renderCard();
    writeSharedView();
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
    writeSharedView();
  }

  // ── Peek (peek-stages-brief): a click on a country shows a small chip by it (name, value,
  // year, rank, and a 10-year trend of real points). Clicking it, More, scrolling down or ↓
  // expands it in place with all six metrics; a second click, Open or Enter opens the full
  // card. With a card already open, clicks go straight to the card.
  const peekEl = $('peek');
  const TREND_YEARS = 10;
  const isSheet = () => window.matchMedia('(max-width: 640px)').matches;
  state.peek = null;
  state.peekExpanded = false;
  let peekAnchor = null;
  function showPeek(country, position) {
    state.peek = country;
    state.peekExpanded = false;
    peekAnchor = position;
    countries.setSelected('a', country.iso3);
    renderPeek();
  }
  function renderPeek() {
    const country = state.peek;
    if (!country) return;
    const metric = active(state.metric);
    const panel = state.panels.get(metric.id);
    let value = 'No data';
    let detail = '';
    let trend = null;
    if (state.span) {
      const change = changeView(metric)?.snapshot.get(country.iso3);
      if (change) {
        value = formatChange(metric, change.value);
        detail = `${change.fromYear}→${change.toYear}`;
        trend = trendFor(panel, metric, country.iso3, change.toYear, change.toYear - change.fromYear);
      }
    } else {
      const entry = snapshotFor(metric, timeline.year);
      const point = entry?.snapshot.get(country.iso3);
      if (point) {
        value = `${metric.format(point.value)} <em>${point.year}</em>`;
        const rank = entry.ranks.get(country.iso3);
        detail = rank ? `${ordinal(rank)} of ${entry.ranks.size}` : '';
        trend = trendFor(panel, metric, country.iso3, timeline.year, TREND_YEARS);
      }
    }
    let trendHtml = '';
    if (trend) {
      const { d, first, last } = sparklinePath(trend.points, 216, 28);
      const change = trend.change === null ? '' : `${formatChange(metric, trend.change)} `;
      trendHtml = '<div class="peek-trend"><svg viewBox="0 0 216 28" aria-hidden="true">'
        + `<path d="${d}"/><circle cx="${first[0]}" cy="${first[1]}" r="2"/><circle cx="${last[0]}" cy="${last[1]}" r="2"/></svg>`
        + `<span>${escapeHtml(change)}<em>${trend.fromYear}–${trend.toYear}</em></span></div>`;
    }
    let gridHtml = '';
    if (state.peekExpanded) {
      const cells = METRICS.map(active).map((m) => {
        const point = snapshotFor(m, timeline.year)?.snapshot.get(country.iso3);
        const empty = timeline.year === null ? 'No data' : `No ${timeline.year} data`;
        const shown = point ? `${escapeHtml(m.format(point.value))} <em>${point.year}</em>`
          : `<i>${state.panels.has(m.id) ? empty : '···'}</i>`;
        return `<div class="peek-cell${m.id === metric.id ? ' is-active' : ''}"><small>${escapeHtml(m.short)}</small><span>${shown}</span></div>`;
      }).join('');
      gridHtml = `<div class="peek-grid">${cells}</div>`;
    }
    peekEl.classList.toggle('is-expanded', state.peekExpanded);
    peekEl.innerHTML = `<b>${escapeHtml(country.name)}</b>`
      + `<span class="peek-value">${escapeHtml(state.span ? `${metric.label} change` : metric.label)}: ${value}${detail ? ` <em>· ${escapeHtml(detail)}</em>` : ''}</span>`
      + trendHtml + gridHtml
      + `<div class="peek-foot"><button type="button" data-peek="more">${state.peekExpanded ? 'Less ⌃' : 'More ⌄'}</button>`
      + `<button type="button" data-peek="open">${state.peekExpanded ? 'Open card ›' : 'Open ›'}</button></div>`;
    peekEl.setAttribute('aria-label', `${country.name}: ${state.peekExpanded ? 'open the full card' : 'show more'}`);
    peekEl.setAttribute('aria-expanded', String(state.peekExpanded));
    peekEl.hidden = false;
    placePeek();
  }
  function placePeek() {
    if (!peekAnchor || isSheet()) return;
    // Grows downward from the click; near the bottom edge it is pushed up just enough to fit.
    const x = Math.min(peekAnchor.x + 14, window.innerWidth - peekEl.offsetWidth - 12);
    const y = Math.min(peekAnchor.y + 14, window.innerHeight - peekEl.offsetHeight - 12);
    peekEl.style.setProperty('--x', `${Math.max(12, x)}px`);
    peekEl.style.setProperty('--y', `${Math.max(12, y)}px`);
  }
  function setPeekExpanded(expanded) {
    if (!state.peek || state.peekExpanded === expanded) return;
    state.peekExpanded = expanded;
    renderPeek();
    if (!expanded) return;
    // The grid lists every metric; fetch the ones not loaded yet and fill them in.
    const country = state.peek;
    const missing = METRICS.map(active).filter((m) => !state.panels.has(m.id));
    if (missing.length) {
      Promise.allSettled(missing.map((m) => loadPanel(m))).then(() => {
        if (state.peek === country && state.peekExpanded) renderPeek();
      });
    }
  }
  function hidePeek() {
    if (!state.peek) return;
    if (!state.a) countries.setSelected('a', null);
    state.peek = null;
    state.peekExpanded = false;
    peekEl.hidden = true;
  }
  function openPeek() {
    const country = state.peek;
    if (!country) return;
    hidePeek();
    setA(country);
  }
  /** One step deeper: peek → expanded peek → full card. */
  function stepPeek() {
    if (state.peekExpanded) openPeek();
    else setPeekExpanded(true);
  }
  // Phones: the peek is a bottom sheet; a swipe up goes one height up (peek → half → card),
  // a swipe down goes one down, and below the peek height it closes.
  let dragStart = null;
  let swiped = false;
  peekEl.addEventListener('pointerdown', (event) => {
    swiped = false;
    dragStart = isSheet() ? event.clientY : null;
  });
  peekEl.addEventListener('pointerup', (event) => {
    if (dragStart === null) return;
    const dy = event.clientY - dragStart;
    dragStart = null;
    if (Math.abs(dy) < 40) return;
    swiped = true;
    if (dy < 0) stepPeek();
    else if (state.peekExpanded) setPeekExpanded(false);
    else hidePeek();
  });
  peekEl.addEventListener('click', (event) => {
    if (swiped) { swiped = false; return; }
    const action = event.target.closest('[data-peek]')?.dataset.peek;
    if (action === 'more') setPeekExpanded(!state.peekExpanded);
    else if (action === 'open') openPeek();
    else stepPeek();
  });
  peekEl.addEventListener('keydown', (event) => {
    const onButton = event.target.closest('[data-peek]');
    if (event.key === 'Enter' || event.key === ' ') {
      if (onButton) return; // the button's own click handles it
      event.preventDefault();
      stepPeek();
    } else if (event.key === 'ArrowDown') { event.preventDefault(); setPeekExpanded(true); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setPeekExpanded(false); }
  });
  peekEl.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (event.deltaY > 0) setPeekExpanded(true);
    else if (event.deltaY < 0) setPeekExpanded(false);
  }, { passive: false });
  // The chip sits at a screen position, so it goes away once the globe moves under it.
  viewer.camera.moveStart.addEventListener(() => hidePeek());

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

  /** M, or a click on the marker: fly back to it from where it was placed. */
  function flyToMarker() {
    if (!marker.placed) return;
    const { lon, lat, cameraAltitude, onTiles } = marker.placement;
    director.focus(lon, lat, Math.min(cameraAltitude, 1_500_000), { pitchDegrees: onTiles ? -45 : -89.9 });
  }

  function handleHover(position) {
    lastPointer = position;
    // The marker sits on top of everything: hovering it highlights it and nothing else.
    const onMarker = marker.hitTest(position);
    marker.setHovered(onMarker);
    if (onMarker) {
      hoverLabel.hidden = true;
      countries.setHovered(null);
      viewer.canvas.style.cursor = 'pointer';
      return;
    }
    if (tiles.visible) {
      // Down on the tiles the place label at the top names the view; no hover labels.
      hoverLabel.hidden = true;
      countries.setHovered(null);
      viewer.canvas.style.cursor = '';
      hud.setCursor(pickLonLat(viewer, position));
      return;
    }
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
      let value = datum ? `${metric.format(datum.value)} <em>${datum.year}${old}</em>` : 'No data';
      if (state.span) {
        const change = changeView(metric)?.snapshot.get(country.iso3);
        value = change
          ? `${formatChange(metric, change.value)} <em>${change.fromYear}→${change.toYear}</em>`
          : `No data for both ends of ${state.span} years`;
      }
      const hint = state.a && state.a.iso3 !== country.iso3
        ? (state.comparing ? 'Click to compare' : 'Shift + click to compare')
        : '';
      showHoverLabel(position, `<b>${escapeHtml(country.name)}</b><span>${metric.label}${state.span ? ' change' : ''}: ${value}</span>${hint ? `<span class="hint">${hint}</span>` : ''}`);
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
    if (marker.hitTest(click.position)) {
      flyToMarker();
      return;
    }
    const city = cityLayer.pick(click.position);
    if (city) {
      if (city.market) openHub(city);
      else director.focus(city.lon, city.lat, city.zoom);
      return;
    }
    // On the photoreal tiles the globe is a street map, not a choropleth: no country cards.
    if (tiles.visible) return;
    const point = pickLonLat(viewer, click.position);
    const country = point && countries.countryAt(point.lon, point.lat);
    if (country && !compare && !state.comparing && !state.a) showPeek(country, click.position);
    else if (country) {
      hidePeek();
      selectCountry(country, { compare });
    } else if (state.peek) hidePeek();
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
  // ── Fade the panels while the globe is dragged, pinched or zoomed, so the view is clear;
  // they come back once input stops. The legend stays, since it explains the colours.
  let pressAt = null;
  let fadeTimer = 0;
  const fadePanels = (on, delay = 0) => {
    clearTimeout(fadeTimer);
    if (on) document.body.classList.add('is-moving');
    else fadeTimer = setTimeout(() => document.body.classList.remove('is-moving'), delay);
  };
  viewer.canvas.addEventListener('pointerdown', (event) => { pressAt = { x: event.clientX, y: event.clientY }; });
  viewer.canvas.addEventListener('pointermove', (event) => {
    // A click isn't a drag: only fade once the pointer has moved a few pixels while pressed.
    if (pressAt && event.buttons && Math.hypot(event.clientX - pressAt.x, event.clientY - pressAt.y) > 4) fadePanels(true);
  });
  window.addEventListener('pointerup', () => {
    pressAt = null;
    fadePanels(false);
  });
  viewer.canvas.addEventListener('wheel', () => {
    fadePanels(true);
    fadePanels(false, 250);
  }, { passive: true });

  const clearHover = () => {
    pointerInside = false;
    lastPointer = null;
    hoverLabel.hidden = true;
    countries.setHovered(null);
    marker.setHovered(false);
    hud.setCursor(null);
    viewer.canvas.style.cursor = '';
  };
  viewer.canvas.addEventListener('pointerleave', clearHover);

  // ── Place label: on the photoreal tiles, name what the centre of the view is looking at.
  // Only names the app already has: one of its cities within PLACE_CITY_RADIUS_KM, else the country.
  const placeLabel = $('place-label');
  const updatePlace = () => {
    if (!tiles.visible) {
      // Just above the tiles (e.g. after flying in to a city), say that zooming in loads them.
      const near = tiles.available && director.altitude < ZOOM_HINT_BELOW_METRES && !director.flying;
      placeLabel.classList.toggle('is-hint', near);
      placeLabel.hidden = !near;
      if (near) placeLabel.textContent = `Zoom in below ${SHOW_BELOW_METRES / 1000} km to load the city`;
      return;
    }
    placeLabel.classList.remove('is-hint');
    const centre = new Cesium.Cartesian2(viewer.canvas.clientWidth / 2, viewer.canvas.clientHeight / 2);
    const point = pickLonLat(viewer, centre);
    const city = point && nearestCity(point, PLACE_CITY_RADIUS_KM);
    const country = city ? countries.countryAt(city.lon, city.lat) : point && countries.countryAt(point.lon, point.lat);
    const name = city ? [city.name, country?.name].filter(Boolean).join(', ') : country?.name;
    placeLabel.hidden = !name;
    if (name && placeLabel.textContent !== name) placeLabel.textContent = name;
  };
  // At most four checks a second while the camera moves, plus one after it stops.
  let lastPlaceCheck = 0;
  let placeTimer = 0;
  viewer.scene.postRender.addEventListener(() => {
    const wait = 250 - (performance.now() - lastPlaceCheck);
    clearTimeout(placeTimer);
    if (wait > 0) {
      placeTimer = setTimeout(() => { lastPlaceCheck = performance.now(); updatePlace(); }, wait);
      return;
    }
    lastPlaceCheck = performance.now();
    updatePlace();
  });
  tiles.onVisibilityChange(() => updatePlace());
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

    if (key === 'enter' && state.peek && event.target === document.body) {
      stepPeek();
      return;
    }
    if (key === 'escape') {
      if (document.body.classList.contains('is-focus')) document.body.classList.remove('is-focus');
      else if (state.peek) hidePeek();
      else if (!help.hidden) toggleHelp(false);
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
        flyToMarker();
        break;
      case 'x':
        effects.toggle();
        break;
      case 'd':
        cycleView();
        break;
      case '.':
        document.body.classList.toggle('is-focus');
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
  const [sharedA, sharedB] = shared.countries.map((iso3) => countries.get(iso3)).filter(Boolean);
  if (sharedA) {
    setA(sharedA);
    if (sharedB) setB(sharedB);
    director.frame(...padBox(sharedA.frameBox));
  }
  if (shared.year !== null) timeline.set(shared.year);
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

/** The app's nearest known city to a point, if within maxKm. */
function nearestCity({ lon, lat }, maxKm) {
  const toRad = Math.PI / 180;
  let best = null;
  let bestKm = maxKm;
  for (const city of cities) {
    const dLat = (city.lat - lat) * toRad;
    const dLon = (city.lon - lon) * toRad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat * toRad) * Math.cos(city.lat * toRad) * Math.sin(dLon / 2) ** 2;
    const km = 12_742 * Math.asin(Math.sqrt(a));
    if (km < bestKm) {
      best = city;
      bestKm = km;
    }
  }
  return best;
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
