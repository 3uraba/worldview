# Compact UI (ideas 2, 5, 6, 7): brief

**Take**
- **Timeline (2).** At rest: a 6 px track across the bottom (Windy's height), play button 28 px, a floating year bubble above the thumb, and the Live dot. Hovering, focusing or touching it within 24 px grows it to today's full bar (decade ticks, 44 px tall) in 200 ms ease-out. It shrinks back 1.5 s after the pointer leaves. Arrow keys, Space and L still work while it's collapsed.
- **Peek card (5).** Click a country → a 240 px chip by the country with name, current-metric value, year and rank (3 rows, 2 type sizes). Enter, or a click on the chip → the existing full card. In the card, the history chart and currency are collapsible (chart open, currency closed by default). Phones: the same three steps as a standard bottom sheet (no scrim), full width up to 640 px, 22 px drag-handle padding (Material 3).
- **Controls (6).** One `Range` button cycles off → 5y → 10y → 20y → off and shows the span when on (`Range 10y`). A `Real`/`Nominal` toggle appears only for the GDP metrics (changed after review). Both sit behind a `…` button at the tabs' right end (collapsed by default; a dot on `…` when either is on), so the row of options goes away. Saves about 36 px of height.
- **Auto-hide (7).** While the globe is dragged, spun or zoomed: panels go to 20% opacity in 150 ms. Back to 100% over 700 ms after input stops (Windy fades on a 0.7 s opacity transition). The legend stays at 100%. Focus mode (`.`) hides everything except the globe and legend, until `.` or Esc.
- Spacing on a 4 px grid; motion 150–300 ms ease-out, except the 700 ms fade-back; no new colours.

**Don't copy**: Windy's layout, colours or controls, only the thin-track height and the fade-while-dragging behaviour.

**Source**
- Windy timeline (6 px track, 38 px bar) and `hide-on-picker-drag` opacity 0.7 s: https://www.windy.com (measured from the live page)
- Material 3 bottom sheets (standard = no scrim, max width 640 dp, drag-handle padding 22 dp): https://m3.material.io/components/bottom-sheets/specs
- Motion and spacing defaults: design-references UI guidance (150–300 ms ease-out, 4/8 px grid)
