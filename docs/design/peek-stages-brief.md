# Peek stages: brief

**Take**
- **Four stages, one container.** Hover label → peek (240 px) → expanded peek (300 px) → full card. Peek and expanded peek are one element that grows: the header row (name, then active value + year) never moves, and new rows are added *below* it (M3 collapsed → raised; FR24 panel adds "More info" sections below a fixed header).
- **Peek (stage 2)**: name (14 px); active metric value + year + rank (12 px); then **one** context row: a 200×28 px sparkline of the country's real data points for the active metric (no interpolation across gaps; dots at first and last point) labelled with its first and last year, and the change between them (`+38% 2013–2023`). In Range mode the row shows the span the change uses. Footer: `More ⌄` and `Open ›`.
- **Expanded peek (stage 3)**: click on the chip body, `More`, scrolling down on the chip, or ↓/Enter. Adds a 2-column grid of the six metrics (label 10 px uppercase, value 12 px tabular, year 10 px muted), the active metric highlighted in accent. 6 rows × 2 columns = 3 rows tall, 8 px gaps. Footer becomes `Less ⌃` / `Open card ›`.
- **Full card (stage 4)**: unchanged; `Open ›`, Enter on the expanded peek, or a second click.
- **Placement**: anchored by the country as now; grows downward, flips to grow upward if it would leave the viewport (keep 12 px margin).
- **Phones (≤640 px)**: one bottom sheet with three detents, like Apple's medium/large and Google Maps: peek ≈ 140 px, half ≈ 50 vh (adds the grid), full ≈ 92 vh (the card's content). Drag handle 32×4 px, 22 px top padding, swipe up/down between detents, swipe below peek dismisses. No scrim at peek/half.
- **From the Dribbble collection**: Omostate's map pin → small floating card beside the pin (one image, name, one price line, a single action) confirms the anchored peek stays 3–4 lines. IBKR's dark chart puts the value large, the change in colour (green/red) beside it, and the line chart under both; the sparkline row follows that order, using the legend's existing colours.
- Motion: height grows 200 ms ease-out; new rows fade in 150 ms. 4 px spacing grid, two type sizes per stage, no new colours.
- Dismissal and shortcuts as today (Esc, click elsewhere, globe move; card open / Shift / Compare skip to the card). Every figure shows its year; sparkline uses only reported points.

**Don't copy**: Google/Apple/FR24 layouts, icons, colours or art; only the grow-in-place structure and the detent heights.

**Source**: M3 bottom sheets https://m3.material.io/components/bottom-sheets/guidelines · Apple HIG sheets (detents) https://developer.apple.com/design/human-interface-guidelines/sheets · Google Maps place sheet (screenshot from the Stack Overflow question "How Create Bottom Sheet Like Google Map?") https://i.sstatic.net/xk4QS.png · Flightradar24 panel https://www.flightradar24.com/blog/product-features/ · Omostate https://dribbble.com/shots/25214377 · IBKR chart https://dribbble.com/shots/25832880. (curated.design, saaspo and Awwwards UI checked: landing pages only, no map/detail panels.)
