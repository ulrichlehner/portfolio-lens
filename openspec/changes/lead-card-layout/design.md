# Design

## Context

`OverviewSection.lead` writes the verdict and then up to five paragraphs (`p.vs`), each a sentence that mixes figures,
labels and sources. `overview-lead-focus` added the PP line, the drags and lifts and the benchmark line in the same
form, which made the card longer without making it easier to read. The data is complete; the structure is not.

## Goals / Non-Goals

Goal: the answer in the first line, the evidence in a table, the reasons in two short lists, the sources last and
small. Every fact of today's card stays. Non-goals: new data, new tokens, changes outside the lead card.

## Decisions

### D1 Four parts, in reading order

```
+--------------------------------------------------------------------+
| Behind the benchmark by EUR 500 and 1.00 pp after taxes (i)       |
| Same money and dates in the benchmark · compares 92% ...  [scope]  |
|                                                                    |
|                   Your portfolio  Benchmark  Difference            |
| After taxes 27.50%        +8.00%     +9.00%  -EUR 500  -1.00 pp    |
| Before taxes             +11.00%    +11.50%  -EUR 600  -0.50 pp    |
|                                                                    |
| Cost the most vs benchmark        | Helped the most vs benchmark   |
| Holding A              -1,700.00  | World fund D       +1,900.00   |
| Fund B                   -900.00  | EM fund E            +700.00   |
| Fund C                   -500.00  | Stock F              +650.00   |
|--------------------------------------------------------------------|
| Benchmark                 Vanguard FTSE All-World ... · IE00BK5BQT80, price return |
| In Portfolio Performance  TTWROR +10.50% · IRR +10.80% · after taxes and fees      |
| Tax rate                  27.50%, Austrian capital gains tax, matched from your    |
|                           bookings · tax on this period's earnings; ...            |
+--------------------------------------------------------------------+
```

1. Verdict: `--fs-xl`, state colour, hint. It names the difference in money and in percentage points at the same
   weight: "Behind the benchmark by EUR 500 and 1.00 pp after taxes". The points are the difference of the two
   returns of the leading row, so both figures in the verdict appear again in the table.
2. Scope line in `--muted`: "Same money and dates in the benchmark", then the coverage and the cash note when they
   apply. The period and its dates are already the heading above the card.
3. Comparison table (`table.lead-compare`): a header row in `--muted` at `--fs-s`; the after-taxes row in `--fg`,
   its label with the rate; the before-taxes row in `--muted`. The Difference column holds the money and the points in one cell (side by side, stacked below 640 px), each in
   `--good` / `--bad` by its own sign, figures bold only in the leading row; "pp" keeps its `abbr` with the full
   name. Without a rate: one row "Before taxes" and below the table the
   existing text on how to set `LENS_TAX_RATE`. With only the time-weighted excess (no money comparison): one row
   "Time-weighted, before taxes" with the two returns and the difference in percentage points.
4. Why (`div.lead-why`): a two-column grid, each column a heading in `--muted` (`--fs-s`) and up to three rows,
   name left (wraps, never cut), amount right in the state colour. A column without entries is left out; the other
   then takes the full width. Below the breakpoint of `.ov-pair` the columns stack. Headings: "Cost the most against
   the benchmark" / "Helped the most against the benchmark". A unit line in `--faint` under the two columns, like the
   tables', says "Money excess in EUR, before taxes", so the headings stay short. Without a benchmark comparison:
   "Largest losses" / "Largest gains", unit line "Contributions in EUR".
5. Sources (`dl.lead-sources`): a separator line, then label and value pairs at `--fs-s`, labels `--muted`, values
   `--fg` except the tax notes in `--muted`: Benchmark, In Portfolio Performance, Tax rate. A missing item is left
   out. Without a benchmark only "In Portfolio Performance".

### D2 Building blocks and alignment

The table takes the width of its content, not the card's, so the figures stay next to their labels on wide screens;
the two lists are at most 440 px wide each. Below 640 px the sources put each value under its label.

The table and the lists follow "One alignment line per card": the first cell and the list names start on the card's
content edge, the last column and the amounts end on the right content edge. The card keeps its padding and the
state tint and edge of `overview-lead-focus`. No new token: rows use `--line`, type uses `--fs-s`/`--fs-m`, spacing
`--sp-2`/`--sp-3`.

### D3 Texts

Existing texts that mixed several facts (`OverviewAfterTaxLine`, `OverviewBeforeTaxLine`, `OverviewSameMoney`,
`OverviewPpLine`, `OverviewDrags` and the like) are replaced by labels: column and row labels, list headings, source
labels. The hint texts stay.

### D4 Signals count not clipped

The view tabs (`.sections`) scroll horizontally, so they clip anything outside their box, and the count badge on
"Signals" is lifted by `transform:translateY(-6px)` above the box's top edge, which cuts off its upper part. The badge
stays a raised superscript, but the tab row gets room for it: padding at the top of `.sections` equal to the lift,
taken back with a negative margin, so the bar's height and the tab text do not move. A `StyleTest` checks that the
lift is not larger than that padding.

## Risks / Trade-offs

- A table in the card is denser than prose on narrow screens. The columns are short (three figures), so it fits at
  the narrow width; the lists stack.
- Tests that matched the old sentences change; the facts they check stay.

## Verification

- `PerformancePageTest`: the verdict with money and points; the four parts in order; the table with two rows and the rate with one; one row without a
  rate; the lists match the ranking (at most three each, signs match colours); the sources with name and ISIN, PP
  figures and the tax source.
- Real run, page in the browser at wide and narrow width, light and dark.
