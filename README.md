# WorldView

A 3D globe of the world economy, built with CesiumJS. Every country is shaded by the indicator you choose. Drag the time slider to see the world in any year since 1990, or leave it on **Live** to watch market hubs pulse through their trading sessions.

## Features

- **Choropleth globe:** GDP, GDP per capita, growth, inflation, unemployment or population (World Bank). Colour bands are computed over every year, so a colour means the same value in 1995 as it does today.
- **Time slider:** scrub from 1990 to the last complete year, step with `←`/`→`, or press play. Colours, country profiles, exchange rates and commodity prices all follow the selected year. Values move smoothly between real data points; nothing is invented.
- **Country profiles:** every metric with its world rank for the selected year, the local currency against the dollar (with the correct pre-euro currency for past years), and a history chart with the year marked. Shift-click a second country to compare.
- **Market hubs:** London, New York, Chicago, Tokyo, Frankfurt and 12 more. They breathe while their session is open, sit dim when closed, and ripple green or red when prices move. Click a hub for its currency and the commodity benchmarks traded there.
- **Market feed:** a small Cloudflare Worker that holds the Alpha Vantage key and caches commodity prices and ECB exchange rates.
- **Your marker:** double-click to drop it, `M` to fly back.
- **Optional:** Sentinel-2 satellite basemap and Google Photorealistic 3D Tiles (needs a Cesium Ion token).

## Controls

| Input | Action |
| --- | --- |
| Click a country | Open its profile |
| `Shift` + click | Compare with the open country |
| Click a hub | Market prices and trading session |
| Double-click | Drop your marker |
| `1`–`6` | Choose the metric that shades the globe |
| `←` `→` | Step through the years |
| `Space` | Play the years forward |
| `L` | Back to live |
| `M` | Fly to your marker |
| `R` | Reset the view |
| `X` | Toggle the scanline effect |
| `F` | Fullscreen |
| `?` | Show controls |
| `Esc` | Close panels |

## Running it

Requires Node.js 22.12 or newer.

```bash
npm install
npm run dev
```

This runs with the World Bank and ECB data out of the box. Commodity prices need the market feed (below).

```bash
npm test         # unit tests for the data layer and the Worker
npm run build    # production build in dist/
```

## Market feed

Commodity prices come from [Alpha Vantage](https://www.alphavantage.co/). Its key must not ship in browser code, so the feed runs as a Cloudflare Worker (`worker/`) that keeps the key server-side. Alpha Vantage's free tier allows 25 requests a day. The Worker stores every response and refreshes on a 6-hour cron, using about 22 requests a day. If the quota is hit it keeps serving the last good copy.

**Locally:** put `ALPHAVANTAGE_KEY=...` in `.env`, then run the feed in one terminal and the app in another. The dev server forwards `/api` to the feed.

```bash
npm run feed
```

```bash
npm run dev
```

## Deploying

One Cloudflare Worker (`worldview`, configured in `wrangler.jsonc`) serves both the site and the feed: `/api/*` runs `worker/src/index.js`, and everything else is the built site from `dist/`.

First time only:

```bash
npx wrangler login
```

```bash
npx wrangler secret put ALPHAVANTAGE_KEY
```

Then, every time you want to publish:

```bash
npm run deploy
```

That builds the site and uploads it with the feed to https://worldview.yasintahirali.workers.dev. To run the full Cloudflare setup locally, put `ALPHAVANTAGE_KEY=...` in `.dev.vars` (gitignored) and run `npm run build && npx wrangler dev`.

For one global cache instead of one per datacentre, bind a KV namespace as described in `wrangler.jsonc`.

The free key gives monthly prices for all ten commodities. Daily prices for WTI, Brent and natural gas are requested too. If your key doesn't return them, the live view falls back to the latest monthly average.

## Configuration

See `.env.example`. Everything is optional:

| Variable | Effect |
| --- | --- |
| `VITE_CESIUM_ION_TOKEN` | Sentinel-2 satellite basemap and Google 3D Tiles. Without it: bundled Natural Earth imagery. |
| `VITE_FEED_URL` | Where the feed lives. Default `/api` (same Worker). Set to `off` to run without it. |
| `ALPHAVANTAGE_KEY` | Only for `npm run feed`. Never prefix it with `VITE_`. |

## Project layout

```
src/main.js                   app state, input routing
src/globe.js                  viewer, basemap, CameraDirector
src/data/economy.js           World Bank panels (country × year), cached locally
src/data/fx.js                ECB rates, currency per country and year
src/data/commodities.js       commodity prices from the feed
src/data/timeline.js          the selected year / live
src/data/sessions.js          hub trading-session status
src/data/color-scales.js      choropleth ramps
src/layers/                   countries, city/hub nodes, marker, 3D tiles
src/ui/                       HUD, metric bar, timeline, country and hub cards, chart
wrangler.jsonc                Cloudflare Worker config (site + feed)
worker/                       the feed's Worker code (+ tests)
scripts/build-countries.mjs   regenerates public/data/countries.geojson
scripts/dev-feed.mjs          runs the Worker locally under Node
```

## Data sources and caveats

- **World Bank Open Data:** annual figures, so the latest year is typically 1–2 years behind.
- **ECB reference rates via [Frankfurter](https://frankfurter.dev/):** published once each working day, from 1999. The slider uses year-end rates.
- **Alpha Vantage:** benchmark series (exchange prices for oil and gas, IMF global prices for metals and agriculture). The hub shown is where each benchmark trades, not necessarily where the price series is compiled.
- **Trading sessions** are a 08:00–17:00 local, Monday-to-Friday approximation. Holidays are ignored.
- **Borders:** Natural Earth (public domain).

## License

MIT, see `LICENSE`.
