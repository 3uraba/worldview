# Contributing to WorldView

Thanks for helping. This guide covers getting set up and what a good pull request looks like.

## Setup

```bash
npm install
npm run dev        # http://localhost:5173
npm run feed       # optional: commodity feed on :8787 (needs ALPHAVANTAGE_KEY in .env)
npm test           # data layer + Worker tests
```

Node.js 22.12 or newer.

## Before you open a pull request

- `npm test` passes and `npm run build` succeeds.
- New data logic comes with a test in `test/` (front end) or `worker/test/` (feed).
- UI changes include a before/after screenshot in the PR description.
- No API keys in code, commits or screenshots. Anything prefixed `VITE_` ends up in the public bundle.

## Conventions

- **Plain JavaScript, ES modules, no framework.** Keep dependencies to a minimum; CesiumJS is the only runtime dependency.
- **Data honesty.** Never invent values. Interpolate only between two real data points, show the year or date of every figure, and say plainly when data is missing.
- **One source of time.** Anything that renders data reads the shared `Timeline` (`src/data/timeline.js`), so the slider keeps working everywhere.
- **Respect upstream limits.** The Alpha Vantage free tier allows 25 requests a day. Feed changes must keep responses cached, and the tests cover this.
- **Accessibility.** Keyboard reachable, visible focus, `prefers-reduced-motion` respected, and no information carried by colour alone.

## Project map

See [Project layout](README.md#project-layout) in the README. Start in `src/main.js` for app state and input, `src/data/` for anything that fetches or computes, and `worker/src/index.js` for the feed.

## Reporting bugs

Open an issue with what you did, what you expected, what happened, and your browser. A screenshot and anything relevant from the browser console help a lot.
