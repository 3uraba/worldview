# Old World mode: build spec

## 1. Status

Not started. Next: 0.1.

Research, a data-load prototype and an empire ranking are done (section 10). Nothing in `src/` has changed. Scope: an opt-in mode with its own loading screen, covering most major empires (D9, D12).

## 2. What it is

Old World is a second, opt-in mode of the WorldView globe. It is never the default view, and it opens behind its own loading screen. Visitors drag a year slider from antiquity to the present and watch most of the major empires grow and shrink, not just a fixed handful. That list is about 80–100 empires chosen by a data rule plus hand curation (D12). Examples: Achaemenid to Qajar Persia, Roman and Byzantine, the caliphates, Mongol and its khanates, Chinese dynasties, Mughal, Ottoman, the European colonial empires, Russian/Soviet, Inca, Aztec, Mali and Songhai. Event cards (battles, treaties, foundings) are pinned to the globe. The one thing it must do well: **every shape on screen is a real, sourced snapshot for a stated span of years**. It never morphs between snapshots and never hides how uncertain the borders are.

## 3. Decisions

| # | Decision | Reason | |
|---|---|---|---|
| D1 | Borders come from **Cliopatria v0.2.1** (Seshat). | CC BY 4.0, so it can ship in an MIT repo with credit. It covers 3400 BCE–2024 CE with yearly row ranges, has every empire on the list, and gives each row a Wikidata ID. | settled |
| D2 | Do **not** use aourednik/historical-basemaps. | Licensed GPL-3.0, so bundling its data in the MIT repo would bring GPL obligations. It also only has 53 fixed snapshot years. | yours to overrule |
| D3 | Show the snapshot whose `FromYear..ToYear` contains the chosen year, labelled with that span ("borders 1683–1699"). Never tween geometry. Fill colour may fade when the empire set changes, but shapes switch whole. | Repo rule: only interpolate between real data points. Borders are not values to interpolate. | settled |
| D4 | Colour by a hand-written **empire group** table (`src/data/empire-groups.js`) that matches rows on Wikidata ID, `MemberOf` and exact `Name`. Do not use regex on names at runtime. | One empire appears under many names (British: `Kingdom of England`, `Kingdom of Great Britain`, `British Colonial Empire`, `British Raj`, `British Africa`…). Wikidata IDs are stable within an empire, but they are shared across some different rows. | settled |
| D5 | Draw leaf polities, not the `(…)` wrapper rows. | Wrapper rows such as `(British Empire)` repeat the union of their components. The prototype got identical vertex counts for both (6,356 in 1914), so drawing both would draw everything twice. | settled |
| D6 | Polities outside the curated groups draw as thin neutral outlines, with no fill. | Keeps the legend short and the colours meaningful, and keeps the world looking complete rather than empty. | yours to overrule |
| D7 | Events are a **hand-curated list** (about 300 entries, starting with 20) in `data/old-world/events.csv`. Each row has a Wikidata QID, a hand-written one-line summary and a citation URL. The build script pulls date, coordinates and date precision from Wikidata. | Wikidata has 18,694 items typed "battle", but there is no good signal for which ones are "major", and coordinates vary in quality. Curation solves both problems. Wikidata facts are CC0. Summaries must be our own words, because Wikipedia text is CC BY-SA. | settled |
| D8 | Old World gets **its own `Timeline` instance** with a configurable range, and hides the World Bank country layer, the market hubs and the photoreal tiles. | The economic timeline clamps to 1990..last year and uses `null` for "live". Both modes share one globe and camera, but they don't share state. | settled |
| D9 | Old World is **opt-in, with its own loading screen**. Its code is a dynamic `import()`, so the default bundle doesn't grow. The loading screen waits only for `index.json` plus the century chunk of the start year (target under 2.5 MB gzipped), and shows progress in bytes. The other century chunks then download in the background, nearest era first, and the slider marks eras that haven't arrived yet. | Even after rounding, the full dataset is 13.4 MB gzipped. A loading screen hides a few seconds of wait, but making people wait for the whole set would take about 6 s at 20 Mbit/s before simplification. | settled |
| D10 | First release covers **1000 BCE → 2024 CE**. | That takes in Neo-Assyrian, Median (−615), Macedonian (−675) and Achaemenid (−550). Earlier years are thin and cost bytes. Widen to 3400 BCE later if wanted. | yours to overrule |
| D12 | **Which empires.** The build script ranks every polity group by its peak area, where a group is a row's `MemberOf` wrapper or else its `Name`, and writes the ranking to `data/old-world/empire-candidates.csv`. The 229 groups at or above 1 M km² are the candidate list. A person then (a) drops present-day nation-states and short transitional regimes, (b) merges regimes into one empire family (Russia: Tsardom → Empire → Republic → USSR; Persia: Achaemenid … Qajar; France: kingdom → republics → empires), and (c) adds major empires below the threshold. All of the following exist in the data: Aztec Triple Alliance, Mali Empire, Songhai Empire, Ghana Empire, Republic of Venice, Dutch Republic, Holy Roman Empire, Habsburg Monarchy, Carthage, Khmer Empire, Vijayanagara Empire, Maratha Empire, Majapahit, Srivijaya, Ethiopian Empire, Fatimid Caliphate, Almoravid Dynasty, Almohad Caliphate and Mamluk Sultanate. The target is 80–100 empires in about 25 colour families. | Area alone picks up modern states (Canada, Brazil, Kazakhstan) and one-off regimes (Kuomintang, Vichy France), and it misses compact empires that mattered (Venice, Aztec). The data rule makes the list reproducible, and curation fixes its blind spots. | yours to overrule |
| D13 | **Colours.** Each family gets a hue, and each member a shade, fixed for all years. A build check fails if two empires that share a border in the same year are too close in colour (ΔE below 20). | With about 90 empires, hues have to repeat. Repeated hues are fine as long as neighbours never look alike. | yours to overrule |
| D11 | Borders are drawn on the ellipsoid with `Primitive`, not `GroundPrimitive`, in this mode. | Photoreal tiles are hidden in Old World, so there is no terrain to clamp to, and `Primitive` avoids the classification pass. Needs measuring in 1.2. | yours to overrule |

## 4. Pushback

- **"Persian/Safavid" is several polities.** Cliopatria has `Achaemenid Empire` (−550..−327), `Parthian Empire`, `Sasanian Empire` (215..643), `Safavid Dynasty` (1502..1737), `Afsharid Iran` (1734..1756) and `Qajar Dynasty` (1788..1923). *Better:* one "Persia" legend family with a shade per dynasty, so the change of dynasty is visible. *Cost:* the group table needs more rows. Treating them as one colour would suggest a continuity the data doesn't claim.
- **"Soviet" alone is short (1922–1991).** *Better:* a "Russia" family: `Tsardom of Russia` 1547–1720, `Russian Empire` 1721–1916, `Russian Republic` 1917–19, `Republics of the Soviet Union` 1920–21, `Union of Soviet Socialist Republics` 1922–1991. *Cost:* the same as above.
- **Empire grouping is an editorial call.** For example, Cliopatria keeps `Commonwealth of Australia` as a separate polity in 1914 with no `MemberOf`, and I found no Canada row in 1914. Whether dominions count as "British" is a choice we make, not something the data says. *Better:* follow Cliopatria's `MemberOf` and nothing more, and state that in the legend's "About these borders" note. *Cost:* the British extent will look smaller than popular maps show (26.4 M km² in the prototype for 1914). Adding dominions by hand would match those maps but be our own claim, and we would have to cite it.
- **"Most of the major empires" needs a rule, or the list never ends.** A threshold on area alone (D12) is reproducible but wrong at both edges, so the spec pairs it with a curation pass. *Cost:* about an hour of manual review in task 0.2. The legend's "About these borders" note says how the list was picked.
- **The legend can't list 90 empires.** *Better:* list only the empires present in the shown year (75–190 polities draw in any year, and about 10–30 of them are curated empires), sorted by area, with a "+N more" overflow and a search box. *Cost:* the legend changes as the year changes.
- **Event popups can crowd the globe.** *Better:* show only events within ±25 years of the chosen year, at most 12 on screen, ranked by a curated `weight` column. *Cost:* some events are hidden at any one moment.

## 5. Architecture

Stack: unchanged. Plain JS, CesiumJS 1.147, Vite 8, one Cloudflare Worker that serves static assets. No new runtime dependency.

```
build time (node, run by hand, output committed)
  scripts/build-old-world.mjs
    in : Cliopatria zip (pinned release v0.2.1, sha256 checked)
         data/old-world/events.csv (hand-curated)
         src/data/empire-groups.js (group table, also used at runtime)
    out: public/data/old-world/index.json         polity index + spans + chunk map
         public/data/old-world/borders-<c>.json   one per century, geometry only
         public/data/old-world/events.json        events with date, precision, coords, cite
         public/data/old-world/SOURCES.md         credit + licence + "changes made"

runtime (browser)
  src/modes/old-world.js        enters/leaves the mode; owns the Timeline + layers
  src/layers/empires.js         EmpiresLayer: builds one Primitive per snapshot
  src/layers/events.js          EventsLayer: billboards + labels for events in window
  src/ui/era-bar.js             BCE/CE slider (TimelineBar generalised)
  src/ui/empire-legend.js       legend, source note, uncertainty note
  src/ui/event-card.js          card for a clicked event (reuses hub-card styling)
```

Reuse and extension of existing code:

- **`src/data/timeline.js`**: add constructor options `{ min, max, allowLive }`. Defaults keep today's behaviour (`FIRST_YEAR`, `LAST_YEAR`, `true`). `set()` clamps to `min..max` and maps to `null` only when `allowLive` is set. Old World uses `new Timeline({ min: -1000, max: 2024, allowLive: false })`. `play()` gains a `stepYears` argument, because playing 3,000 years one year at a time takes too long (default 5; the slider's keyboard step is 1).
- **`src/ui/timeline-bar.js`**: take `min`, `max`, `tickEvery` and a `formatYear` function rather than importing `FIRST_YEAR` and `LAST_YEAR`. Hide the Live button when `allowLive` is false. This is the one shared file Old World needs to change. Do it after PRs #4 and #5 land, or rebase on top of them.
- **`src/layers/countries.js`**: not reused directly, because it is built for a fixed set of shapes keyed by ISO3. `EmpiresLayer` copies its patterns: lon/lat bbox hit testing for hover instead of GPU picking, per-instance colour attributes, a colour tween for fills only, and fading by altitude.
- **`src/render-loop.js`** (from PR #5): `EmpiresLayer` calls `loop.untilReady(primitive)` after each async build and registers its colour tween with `loop.onTick`. Scrubbing must not keep the scene rendering continuously.
- **`src/main.js`**: add a mode switch. Entering Old World hides `CountriesLayer.fill`, the borders, the cities and the photoreal tiles. Leaving it shows them again and drops Old World primitives older than the last two snapshots.

Year format: Cliopatria stores negative integers for BCE. The display is `550 BCE` / `1453 CE`, with "CE" dropped from 1000 onward. Whether the data uses year 0 must be checked in 0.1 (see 9).

## 6. Data model

`index.json` (loaded when the mode opens, small):

```js
{
  source: { name: "Cliopatria", version: "0.2.1", licence: "CC BY 4.0",
            url: "https://github.com/Seshat-Global-History-Databank/cliopatria", doi: "10.1038/s41597-025-04516-9" },
  range: [-1000, 2024],
  chunks: { "-6": "borders--6.json", ..., "20": "borders-20.json" },  // century = floor(year/100)
  changeYears: [-1000, -990, ...],          // every FromYear / ToYear+1, sorted; drives "next change" stepping
  polities: [                               // one per distinct leaf Name in range
    { id: 412, name: "Ottoman Empire", wikidata: "Q12560", wikipedia: "Ottoman Empire",
      seshat: "", group: "ottoman", shade: 0 }
  ],
  groups: [ { id: "ottoman", label: "Ottoman", colour: "#c0504d", family: null } ]
}
```

`borders-<c>.json` (one per century):

```js
{ rows: [ { p: 412, from: 1683, to: 1699, area: 3120000,
            g: [[[lon,lat],...]] /* MultiPolygon coords, 0.01° rounded, simplified */ } ] }
```

A row that spans centuries goes in each century chunk it touches. That repeats some data but keeps lookup to a single fetch.

`events.csv` (hand-written, committed):

```
qid,weight,summary,citation_url,citation_label,override_lat,override_lon,override_note
Q48314,3,"Coalition armies defeat Napoleon near Brussels.",https://www.britannica.com/event/Battle-of-Waterloo,Britannica,,,
```

`events.json` (built):

```js
{ id: "Q48314", title: "Battle of Waterloo", year: 1815, date: "1815-06-18", precision: "day",
  lat: 50.678, lon: 4.412, coordSource: "wikidata" | "override", weight: 3,
  summary: "...", cite: { url, label }, wikidata: "https://www.wikidata.org/wiki/Q48314" }
```

The build script fails if an event has neither Wikidata P625 nor an override, or if its date precision is coarser than a year. A year range is allowed only when Wikidata gives P580 and P582.

## 7. Safety, cost and limits

- **Secrets:** none. Wikidata is queried at build time only, with a generic User-Agent and no key. The browser never calls Wikidata.
- **Licence duties (CC BY 4.0):** credit Cliopatria and Seshat in the legend's "About these borders" panel and in `SOURCES.md`, link the licence, and say what we changed: "coordinates rounded to 0.01°, simplified, filtered to 1000 BCE–2024 CE, colours added". Wikidata is CC0, so it needs no credit, but credit it anyway.
- **Honesty and uncertainty, shown in the UI:**
  - The legend always shows "Borders as of `<from>`–`<to>`, Cliopatria v0.2.1" for the hovered polity. With nothing hovered, it shows the snapshot span shared by the most polities on screen.
  - Hovering a polity shows its name, its span, a Wikipedia link, and its Seshat link when `SeshatID` is present.
  - All fills use one soft edge: a 2 px feathered outline at 0.35 alpha, never a crisp border. The legend notes that Cliopatria gives no per-border precision field, so every border should be read as approximate. We don't invent a precision grade.
  - Years with no row for an empire show nothing for it. There's no carry-forward.
  - An event card shows the date at Wikidata's precision (day, month, year or "c."), and its coordinate source when that is an override, with the note.
- **Performance budget** (vertex counts from the prototype, sizes are targets):
  - Densest snapshot in range: about 190 leaf polities and 30,085 vertices (2000 CE). Old World must build that in under 500 ms on the reference laptop (measured in 1.2), or simplify further.
  - Each century chunk must be under 1.5 MB gzipped. The full set after rounding alone is 52.3 MB raw / 13.4 MB gzipped, so simplification (DP tolerance about 0.05° to start) is required, not optional.
  - Scrubbing: rebuild only when the snapshot set changes (509 change years across the whole dataset). Debounce slider input by 120 ms, and keep showing the previous primitive until the new one is `ready` so the globe never goes blank. Cache 2 built primitives.
  - Render on demand: no continuous rendering while idle, and the colour tween stops itself once it ends.
- **Hosting cost:** static assets on the existing Worker. At zero users and at real use, the cost is the current plan's cost (Workers Static Assets are not billed per request, from memory; see 9). The added assets are expected to total about 15–20 MB, under the per-file limit.

## 8. Phased plan

### Phase 0: data pipeline

**0.1 Pin and load the source.** Add `scripts/build-old-world.mjs`, which downloads the Cliopatria v0.2.1 release zip (or takes a local path), checks its sha256, unzips it in memory and logs row count, year range, `Type` values, and whether year 0 occurs. *Files:* `scripts/build-old-world.mjs`, `package.json` (add a `build:old-world` script, plus a zip reader such as `fflate` as a devDependency). *Check:* running it prints 13,797 features and a year range of -3400..2024 for v0.2.1. *Depends on:* nothing.

**0.2 Empire list and group table.** Have the build script write `data/old-world/empire-candidates.csv` (group, peak area, peak year, span). Then curate it as D12 describes into `src/data/empire-groups.js`: for each empire, its label, family, shade, and match rules (Wikidata IDs, `MemberOf` values, exact names). Start from the ranking in section 10. *Check:* (1) a unit test in `test/empire-groups.test.js` runs the matcher on fixture rows (for example, `British Raj` → british and `(British Empire)` → wrapper, skipped); (2) the script prints how many curated empires exist at each century and flags any century from 1000 BCE onward that has fewer than 5; (3) the colour check from D13 passes. *Depends on:* 0.1.

**0.3 Chunks and index.** Filter to 1000 BCE–2024 CE and drop wrapper rows, then round to 0.01°, simplify, and write `index.json` plus the century chunks. *Check:* the script prints the size of each chunk raw and gzipped, and fails if any chunk exceeds 1.5 MB gzipped. A test loads `index.json` and checks that each sample year (1600, 1750, 1850, 1914) resolves to the same polity names the prototype found. *Depends on:* 0.2.

**0.4 Events.** Create `data/old-world/events.csv` with 20 seed rows covering every group, and add a build step that queries Wikidata in batches of 50 QIDs for label, P585/P580/P582 with precision, and P625. *Check:* `events.json` is written, every row has coordinates and a citation, and the build fails on a QID without coordinates and without an override. *Depends on:* 0.1.

### Phase 1: globe

**1.1 Generalise Timeline and TimelineBar.** Add the options from section 5, keep the defaults identical, and add `formatYear`. *Files:* `src/data/timeline.js`, `src/ui/timeline-bar.js`, `test/timeline.test.js`. *Check:* the existing tests pass, and new tests cover the BCE range and `allowLive: false`. *Depends on:* PRs #4 and #5 being merged (to avoid conflicts).

**1.2 EmpiresLayer.** Load the index, fetch the chunk for the current year, build one `Primitive` from that year's rows with per-instance colour, and swap it in once it is ready. *Files:* `src/layers/empires.js`. *Check:* a dev-only `?oldworld=1` flag shows 1683 with the Ottoman and Habsburg fills. Log build time and vertex count for 1914 and 2000 to the console, and compare them with the 500 ms budget. *Depends on:* 0.3, PR #5.

**1.3 Mode switch and loading screen.** Add an "Old World" entry point in the HUD (it is never the default view). It loads `src/modes/old-world.js` with a dynamic `import()` and shows a full-screen loading panel. The panel shows a byte progress bar, the source credit, and a one-line note that borders are approximate. It waits for the code, `index.json` and the start-era chunk, and the first `Primitive` has to be `ready` before the panel fades. After that, the other chunks are prefetched in the background, nearest era first. A failed fetch shows a retry button and a way back to the economic view, never an empty globe. Entering hides the economic layers, cities and photoreal tiles, and swaps the timeline bar. Leaving restores everything. Old World can also be reached by URL (`#old-world/1683`) so it can be linked. *Files:* `src/main.js`, `src/modes/old-world.js`, `src/ui/old-world-loader.js`, `src/ui/hud.js`, `index.html`, `src/styles.css`. *Check:* (1) `npm run build` shows the default entry chunk is no larger than before (±2 KB); (2) on DevTools "Fast 4G", the loader clears in under 5 s; (3) toggle 10 times and see no leaked primitives (`scene.primitives.length` returns to its starting value); (4) block one chunk URL and the retry button appears. *Depends on:* 1.1, 1.2.

**1.4 Legend and hover.** Add the legend with groups visible at the current year, the snapshot span, the source note and the "About these borders" panel. Hover hit-tests in lon/lat as `CountriesLayer` does. *Files:* `src/ui/empire-legend.js`, `src/layers/empires.js`. *Check:* hovering Anatolia in 1600 shows "Ottoman Empire · borders 1595–1605 (Cliopatria)" (or whatever the real span is) and a working Wikipedia link. *Depends on:* 1.3.

### Phase 2: events

**2.1 EventsLayer and card.** Add billboards for events within ±25 years, capped at 12 and ranked by weight. Clicking one opens `event-card.js` with the date at its stated precision, the summary, the citation and the Wikidata link. *Check:* at 1815, Waterloo shows at 50.68 N, 4.41 E, and clicking opens a card that shows the date and its source. *Depends on:* 0.4, 1.3.

**2.2 Fill the events list.** Grow the list to about 300 events: the founding or rise, the peak, and the fall of every curated empire (at least 3 each), plus battles and treaties weighted by importance. Each event needs its own citation. This task can be split over several chats, one family per chat. *Check:* the build passes and no curated empire has fewer than 3 events. *Depends on:* 2.1.

### Phase 3: polish

**3.1 Play mode and keyboard.** Play steps through `changeYears` rather than fixed steps, so every frame is a real change. Left and right arrow keys step one year, Shift+arrow jumps to the next change. *Check:* playing from 1300 to 1923 completes in under 90 s. *Depends on:* 1.4.

**3.2 Docs.** Add a README section, a screenshot, and credits in `SOURCES.md` and the footer. *Depends on:* everything above.

## 9. Unverified and unsure

- **Year 0 in Cliopatria** is not checked. If the data uses astronomical years, `-1` would mean 2 BCE, and the display labels would be off by one before 1 CE. Affects 0.1 and 1.1.
- **The meaning of the Cliopatria zip filename.** The zip contains `cliopatria_polities_only_v021.geojson` (172.9 MB unzipped, 13,797 rows), while the README describes `cliopatria.geojson` with about 14K rows. I have not checked whether a fuller file with more relation types exists. Affects 0.1.
- **Canada and the dominions in 1914:** no Canada row was found by name, and I didn't check whether its area sits inside `British Colonial Empire`. Affects 0.2 and the pushback note.
- **Simplification tolerance and the final chunk sizes** have not been measured. The 1.5 MB per-century budget is a target. Affects 0.3.
- **`Primitive` vs `GroundPrimitive` build times** in Cesium 1.147 for 30k vertices have not been measured. Affects D11 and 1.2.
- **Cloudflare Static Assets limits** (25 MiB per file, no per-request billing) are from memory and were not checked today. Affects section 7.
- **Wikidata coordinate quality:** of the 18,694 items with P31 = battle (Q178561), 14,428 have P585 or P580 and 8,013 also have P625 (query run today). I spot-checked only one, Waterloo, which was correct. Battles stored under a subclass of battle, or with the location on P276, are not counted. Curation (D7) makes this a per-row review instead of trusting the whole set.
- **Cliopatria accuracy** for any particular empire has not been reviewed against a historical atlas. The dataset's own README says its maps "reflect only one version" of each polity's territory.
- **Peak areas** in the ranking sum leaf rows per year. Where a polity also appears as a component of another group, its area may be counted twice, or the result may differ from Cliopatria's own wrapper `Area`. That is fine for ranking, but don't show these figures to users. Affects 0.2.
- **Loading-screen budget** (2.5 MB gzipped for the start chunk, under 5 s on Fast 4G) is a target, not a measurement. Affects 1.3.
- **Seshat's preferred citation wording** has not been checked. The DOI comes from their README. Affects 3.2.
- **CShapes 2.0** (1886–2019 state borders) was considered as a check for the modern end. The licence of the data files is unclear: the article is CC BY-NC, and the R package is GPL. Not pursued.

## 10. Research notes

### Border sources

| Source | Licence | OK in MIT repo? | Coverage | Resolution / form | Size | Empires on the list | Name stability |
|---|---|---|---|---|---|---|---|
| **Cliopatria v0.2.1** (Seshat) | CC BY 4.0 (`LICENSE.md`) | Yes, with credit and a list of changes | 3400 BCE–2024 CE, rows with `FromYear..ToYear`, 509 distinct change years | Polygons, EPSG:4326, about 1,600 polities, `Area` in km², Wikidata, Wikipedia, `SeshatID`, `MemberOf`/`Components` | 46.0 MB zip, 172.9 MB GeoJSON; 52.3 MB / 13.4 MB gzipped after 0.01° rounding | All present: Ottoman 1305–1923, Safavid 1502–1737, Ayyubid 1177–1249, British via `(British Empire)` 1706–1999 plus England 936–1708, USSR 1922–1991, French (several regimes), Spanish 1516–1931 | Good within a regime. Names change at regime breaks (England → Great Britain, France's republics and empires). The Wikidata ID and `MemberOf` give a stable key, so a small group table is needed |
| aourednik/historical-basemaps | GPL-3.0 (repo licence, no separate data licence) | No: GPL obligations would attach to the bundled data | 53 fixed snapshots, 123,000 BCE–2010 (for example 1600, 1650, 1700, 1715, 1783, 1800, 1815, 1880, 1914…) | Polygons with `NAME`, `SUBJECTO` (colonial power), `BORDERPRECISION` 1–3 | About 0.8–1.7 MB per snapshot | Ottoman yes; British appears as `England and Ireland` (1600/1700), `UK` (1800), `United Kingdom of Great Britain and Ireland` (1914) | `SUBJECTO` gives the colonial power, but its spelling varies by year |
| CShapes 2.0 | Unclear for the data (article CC BY-NC, R package GPL) | Unclear | 1886–2019 states only | Polygons by date | Not checked | Modern end only | Uses COW/GW codes, stable |
| Natural Earth (used today) | Public domain | Yes | Present day only | 1:50m | 1.4 MB | Not applicable | Not applicable |

### Event sources

| Source | Licence | Coordinates | Verdict |
|---|---|---|---|
| Wikidata SPARQL | CC0 | Battles: 8,013 of 18,694 have both a date and P625 (queried today). Dates have a precision field. Waterloo spot check: 50.678 N, 4.412 E, precision day, correct | Use it as the **fact store** for curated QIDs. It is not reliable as a "major events" list |
| Hand-curated list | Ours (MIT), with a citation per row | Taken from Wikidata or overridden by hand with a note | **Recommended**, combined with Wikidata (D7) |

### Prototype numbers (Cliopatria v0.2.1, leaf rows, raw geometry)

Script: `scripts/old-world-probe.mjs`. Run it against the unzipped file. Sizes are raw JSON, then gzipped after 0.01° rounding.

| Year | Empire | Rows | Polygons | Vertices | Area (M km²) | Raw | Rounded+gz | Polities matched |
|---|---|---|---|---|---|---|---|---|
| 1600 | Ottoman | 1 | 26 | 1,159 | 4.26 | 44 KB | 5 KB | Ottoman Empire |
| 1600 | British | 0 | – | – | – | – | – | none (England is a separate group before 1707: **gap in the prototype's matcher, not in the data**) |
| 1750 | Ottoman | 1 | 28 | 932 | 2.88 | 36 KB | 4 KB | Ottoman Empire |
| 1750 | British | 2 | 44 | 1,186 | 1.08 | 46 KB | 5 KB | Kingdom of Great Britain; British Colonial Empire |
| 1850 | Ottoman | 2 | 22 | 843 | 3.01 | 33 KB | 4 KB | Ottoman Empire; Ottoman Tripolitania |
| 1850 | British | 5 | 173 | 3,314 | 6.50 | 129 KB | 14 KB | + Trucial States, British Cape Colony, British Empire |
| 1914 | Ottoman | 1 | 5 | 426 | 1.93 | 16 KB | 2 KB | Ottoman Empire |
| 1914 | British | 5 | 162 | 6,356 | 26.43 | 244 KB | 27 KB | + British Raj, British Africa, British Gold Coast |

Other checks: the `(British Empire)` wrapper has exactly the same polygons and vertices as its leaves (confirming D5). Ottoman, British wrapper, Safavid, Ayyubid, USSR, France and Achaemenid rows have no year gaps. `(Spanish Empire)` has a gap at 1873–1876, which matches `First Spanish Republic`. The median snapshot step is 2–9 years, and the longest steps are 46 years (Achaemenid), 54 (France) and 58 (Safavid). Leaf rows per year: 45 in 500 BCE, 130 in 1500, 75 in 1914, 189 in 2000. Vertices per year rise from 2.7k to 30.1k.

### Empire ranking by peak area (for D12)

Groups are leaf rows grouped by `MemberOf` wrapper (or their own `Name`), with areas summed for each year, and wrapper rows skipped. There are 1,344 groups in total. By peak area: 358 reach at least 0.5 M km², 229 reach 1 M, 136 reach 2 M and 77 reach 3 M.

The top of the list: British Empire 29.5 M km² (peak 1919), Mongol 27.4, USSR 24.6, Russian Empire 23.1, Yuan 14.3, French Third/Fourth Republic (with colonies) 12.8–13.2, Qing 12.5, Spanish Empire 11.8, Umayyad 9.9, Tang 8.7, Portuguese Empire 8.2, Abbasid 8.2, Rashidun 7.1, Empire of Japan 7.0, Göktürk 6.4, Ming 6.3, Achaemenid 5.6, Roman 5.3, Timurid 5.1, Sasanian 5.0, Macedonian 4.9, Golden Horde 4.9, Han 4.6, Ottoman 4.3, Great Seljuk 4.1, Maurya 4.0, Ilkhanate 3.9, Mughal 3.8, Safavid 2.9, Byzantine 2.3 (Eastern Roman 2.6), Inca 2.1, Ayyubid 2.0.

Modern states in the same list that curation should drop: USA, Canada, PRC, Brazil (four regimes), Australia, India, Kazakhstan, Sudan, Algeria, DR Congo, Argentina, Mexico, Indonesia, South Africa. Short or transitional entries: Russian Republic, Kuomintang, Vichy/Free France, Xin, Eighteen Kingdoms.

### Recommendation

Build on Cliopatria (CC BY 4.0) with a hand-kept empire group table, and use a curated event list whose facts come from Wikidata. Skip historical-basemaps because of its GPL licence, even though its `BORDERPRECISION` field would have been useful. Start with 0.1 and 0.3, because chunk size is the biggest unknown.
