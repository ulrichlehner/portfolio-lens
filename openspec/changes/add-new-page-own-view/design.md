# Design: "What do I own?" with the treemap

## Context

The new page (`new-page` spec) has its shell, tokens and the first view. The page data (schema 1.0.0) already holds
the look-through by company, line of business (SECTOR), country, region and fund, with each company's direct part
and its contribution per fund. The approved design mock (canvas "Portfolio Lens redesign", view "What do I own?")
defines the layout and the treemap. The job already reads the benchmark fund's composition into the composition store
for the split into core and bets (`benchmarkFund`, change add-bet-scoreboard).

## Decisions

### D1. Benchmark weights from what the job already holds
The job runs the look-through once more on the benchmark fund alone, from its stored composition, and writes, for each
company in the user's look-through, its weight in the benchmark. It also writes the benchmark's split by SECTOR and
COUNTRY over the constituents whose attributes Lens already knows, with that known share. No request is added: a
constituent without known attributes counts as unknown, it is not looked up.
- Only weights of companies the user holds and two aggregate splits go into the page data, never the benchmark's
  list of constituents. The page data stays as private as the page (rule 4: provider payloads are not distributed).
- Without a stored benchmark composition (no key, no confirmation, `LENS_CORE` set, or the provider has none) the
  fields are `null` and the view leaves out every benchmark sentence and column.
- The benchmark split is shown only when at least 80 % of it is known; below, one sentence says so.

### D2. Schema 1.1.0
Additive only: `lookThrough.COMPANY.rows[].benchmarkShare` (fraction or `null`) and a top-level `benchmarkMix`
(`{ known, SECTOR: [{key, label, share}], COUNTRY: [...] }` or `null`). A new `schema-1.1.json`; the 1.0 schema stays
for older files. The page reads both versions.

### D3. Treemap in the browser, as HTML boxes
The layout is a squarified treemap written for the new page (TypeScript, after Bruls, Huizing and van Wijk; same
algorithm as `TreemapLayout.java`, not a copy of code by others). Boxes are absolutely positioned HTML elements in
percent of a fixed-ratio frame (wide 16:9, phone 3:5), so text wraps and scales without SVG text problems and the
frame never changes size: no layout shift when the grouping or the selection changes.
- Two levels: groups (line of business or country; countries beyond the seven largest merge into "Other countries"),
  then companies. Other assets and the part not looked through are top-level boxes of their own.
- A company box below a minimum area (about 0.25 % of the frame on a phone, 0.12 % wide) joins its group's
  "smaller companies" box, which lists their count and the largest one in the panel.
- Colour: four steps of the indigo ramp (`--tm1` to `--tm4`) by share, pale tokens for merged, other and unknown;
  the direct part as a hatched band whose width is the direct fraction. New tokens go into the spec first with light
  and dark values, and are never the accent.
- Group labels in a header strip when the group is large enough; the label is a button that zooms into the group.

### D4. Selection panel and keyboard
The treemap is a list of buttons in reading order (largest first) with `aria-pressed`, so screen
readers read it as a list and Tab or arrow keys move through it. Arrow keys move between boxes by position; Enter
selects; Escape leaves a zoomed group. The panel is a live region next to the treemap on wide screens and below it on
phones, with a fixed height so the page does not move. The default selection is the biggest company.

### D5. State in the address
`#own?by=sector&box=<key>&group=<key>`; an address whose box or group is not in the page data shows the default.

### D6. Plain words for lines of business
SECTOR labels map to plain words in `words.ts` (for example "Financials" to "Banks and insurers"), with the original
name in the panel. Unknown labels show as they come.

## Risks

- Large portfolios (thousands of companies): the layout runs in the browser on every resize. Merging below the minimum
  area keeps it to a few hundred boxes; a unit test bounds the time on the large synthetic page data.
- The benchmark split may know little of a broad benchmark when the user holds no broad fund: covered by D1's 80 % rule.
