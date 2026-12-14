<div align="center">

<img src="docs/logo.svg" width="88" alt="WorldView logo" />

# WorldView

**The world economy on a 3D globe: 35 years of history and live market hubs.**

[![Live demo](https://img.shields.io/badge/live%20demo-worldview.y3uraba.workers.dev-5fd4ff?style=flat-square)](https://worldview.y3uraba.workers.dev)
[![Test](https://github.com/3uraba/worldview/actions/workflows/test.yml/badge.svg)](https://github.com/3uraba/worldview/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-e6f4fb?style=flat-square)](LICENSE)
[![CesiumJS](https://img.shields.io/badge/CesiumJS-1.147-2a7ab0?style=flat-square)](https://cesium.com/platform/cesiumjs/)
[![Vite](https://img.shields.io/badge/Vite-8-7b5cff?style=flat-square)](https://vite.dev)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?style=flat-square)](https://workers.cloudflare.com)

[**Live demo**](https://worldview.y3uraba.workers.dev) · [Features](#features) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Data](#data-sources)

<img src="docs/screenshots/timelapse.gif" width="820" alt="The globe shaded by GDP per capita, playing from 1990 to 2025" />

</div>

---

WorldView shades every country by the number you pick (GDP, growth, inflation, unemployment and more), then lets you drag a slider back to 1990 and watch the world change. In live mode, 17 financial centres pulse through their real trading hours, and clicking one shows its currency and the commodity prices traded there.

No sign-up, no API keys needed to run it locally, no framework. Plain JavaScript, CesiumJS, and one small Cloudflare Worker.

## Features

<table>
<tr>
<td width="50%">
<img src="docs/screenshots/compare-2009.jpg" alt="India and China compared in 2009, globe shaded by GDP growth" />
</td>
<td width="50%">

### Go back in time
Drag the slider anywhere from 1990 to today, step with <kbd>←</kbd> <kbd>→</kbd>, or press <kbd>Space</kbd> to play. The shading, profiles, exchange rates and commodity prices all follow the selected year.

Colour bands are fixed across every year, so a colour means the same value in 1995 as it does today, and real growth stays visible.

</td>
</tr>
<tr>
<td width="50%">

### Compare any two countries
Click a country for its profile: six indicators with world rank, its currency against the dollar, and a history chart with the selected year marked. <kbd>Shift</kbd>-click a second country to compare them side by side.

Past years show the currency the country used then: the drachma before 2001, the kuna before 2023.

</td>
<td width="50%">
<img src="docs/screenshots/hub-card.jpg" alt="The London market hub card with GBP, Brent crude, copper and aluminium" />
</td>
</tr>
<tr>
<td width="50%">
<img src="docs/screenshots/globe-live.jpg" alt="The globe in live mode with market hubs" />
</td>
<td width="50%">

### Live market hubs
London, New York, Chicago, Tokyo, Frankfurt and 12 more glow while their trading session is open and dim when it closes. When prices update they ripple green or red.

Click a hub for its currency and the benchmarks traded there: Brent and metals in London, WTI and gas in New York, grain in Chicago.

</td>
</tr>
<tr>
<td width="50%">

### Built for every screen
Glass controls, a telemetry readout, and a layout that turns into a bottom sheet on phones. Keyboard shortcuts for everything, `prefers-reduced-motion` respected.

Optional extras: a Sentinel-2 satellite basemap and Google Photorealistic 3D Tiles when you add a Cesium Ion token.

</td>
<td width="50%" align="center">
<img src="docs/screenshots/mobile.jpg" width="240" alt="WorldView on a phone showing Spain's profile" />
</td>
</tr>
</table>

## Quick start

Requires Node.js 22.12 or newer.

```bash
git clone https://github.com/3uraba/worldview.git
cd worldview
npm install
npm run dev
```

That's enough for the globe, the time slider and exchange rates. For commodity prices, get a [free Alpha Vantage key](https://www.alphavantage.co/support/#api-key), put it in `.env` as `ALPHAVANTAGE_KEY=...`, and run the feed in a second terminal:

```bash
npm run feed
```

The dev server forwards `/api` to the feed automatically.

## Controls

| Input | Action |
| --- | --- |
| Click a country | Open its profile |
| <kbd>Shift</kbd> + click | Compare with the open country |
| Click a hub | Market prices and trading session |
| Double-click | Drop your marker (<kbd>M</kbd> flies back to it) |
| <kbd>1</kbd>–<kbd>6</kbd> | Choose the metric that shades the globe |
| <kbd>←</kbd> <kbd>→</kbd> · <kbd>Space</kbd> · <kbd>L</kbd> | Step years · play · back to live |
| <kbd>R</kbd> · <kbd>F</kbd> · <kbd>X</kbd> | Reset view · fullscreen · scanline effect |
| <kbd>?</kbd> · <kbd>Esc</kbd> | Controls · close panels |

## How it works

```mermaid
flowchart LR
  subgraph Browser
    UI[Globe + cards<br/>CesiumJS] --> T[Timeline<br/>year or live]
    T --> P[World Bank panels<br/>country × year]
    T --> FX[ECB rates]
    T --> C[Commodity prices]
  end
  P -- one request per metric,<br/>cached locally --> WB[(World Bank API)]
  FX -- /api/fx --> W
  C -- /api/commodities --> W
  subgraph Cloudflare Worker
    W[worker/src/index.js] --> KV[(KV cache)]
  end
  W --> FR[(Frankfurter / ECB)]
  W -- key stays server-side,<br/>6-hourly refresh --> AV[(Alpha Vantage)]
```

- **One timeline drives everything.** The selected year (or live) is a single piece of state. The globe, the cards and the hubs all read it, which is why scrubbing updates them together.
- **Panels, not requests.** Each indicator loads once as a full country × year table (about 9,500 rows), so scrubbing and charts need no further network calls.
- **Cheap hover.** Hit-testing runs as point-in-polygon in lon/lat with bounding-box prefilters, not a GPU pick per mouse move. Country recolouring updates instance attributes in place.
- **Quota-safe feed.** The Worker stores every upstream response in KV, refreshes on a cron, serves the last good copy when Alpha Vantage's 25-requests-a-day limit is hit, and stops a refresh at the first quota error. `/api/health` reports each series' state.

## Deploying

The repo deploys as one Cloudflare Worker (`wrangler.jsonc`): `/api/*` runs the feed, and everything else is the built site from `dist/`.

```bash
npx wrangler login
npx wrangler secret put ALPHAVANTAGE_KEY   # once
npm run deploy
```

With Cloudflare Workers Builds connected to the repo, merging to `main` deploys automatically. Use `npm run build` as the build command and `npx wrangler deploy` as the deploy command. The KV namespace is created on the first deploy.

### Configuration

| Variable | Where | Effect |
| --- | --- | --- |
| `ALPHAVANTAGE_KEY` | Worker secret (or `.env` for `npm run feed`) | Commodity prices |
| `VITE_CESIUM_ION_TOKEN` | Build variable (or `.env`) | Sentinel-2 basemap and Google 3D Tiles |
| `VITE_FEED_URL` | Build variable | Feed location. Default `/api`, `off` to disable |

`VITE_` variables are baked into the site at build time and are visible to anyone. That's fine for a Cesium Ion token if you restrict it to your domain in the Ion dashboard. It is never fine for the Alpha Vantage key.

## Data sources

| Data | Source | Coverage | Notes |
| --- | --- | --- | --- |
| GDP, growth, inflation, unemployment, population | [World Bank Open Data](https://data.worldbank.org) | 1990 to latest | Annual; latest year usually lags 1–2 years |
| Exchange rates | [ECB reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) via [Frankfurter](https://frankfurter.dev) | 1999 to today | Published each working day; the slider uses year-end rates |
| Commodities | [Alpha Vantage](https://www.alphavantage.co) | 1989 to today | Exchange benchmarks for oil and gas; IMF global prices for metals and agriculture |
| Borders | [Natural Earth](https://www.naturalearthdata.com) 1:50m | | Public domain |
| Basemap | Natural Earth II (bundled) or Sentinel-2 via Cesium Ion | | |

Trading sessions use a 08:00–17:00 local, Monday-to-Friday approximation; holidays are ignored. Animations only interpolate between two real data points. No values are invented.

## Project layout

```
src/
  main.js              app state, input routing
  globe.js             viewer, basemap, camera director
  data/                World Bank panels, FX, commodities, timeline, sessions, colour scales
  layers/              countries, hubs, marker, photoreal tiles
  ui/                  HUD, metric bar, timeline, country and hub cards, chart
worker/                Cloudflare Worker feed (+ tests)
scripts/               border data builder, local feed runner
test/                  data-layer tests
```

```bash
npm test        # data layer + Worker
npm run build   # production build in dist/
```

## Roadmap

These are ideas, not promises:

- [ ] Shareable links that encode year, metric and selection
- [ ] Gold and silver spot prices
- [ ] Trade-flow arcs between partners
- [ ] More indicators (debt, trade balance, interest rates)

Have an idea? [Open an issue](https://github.com/3uraba/worldview/issues).

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, conventions and how to send a pull request.

## License

[MIT](LICENSE). Data stays under its providers' terms; see [Data sources](#data-sources).

<div align="center">
<sub>Built with CesiumJS, Vite and Cloudflare Workers.</sub>
</div>
