# Proposal

## Why

The Review view is hard to scan and its charts are hard to read:

- Every signal kind has a heading, a "Rule" toggle and a line, even when it has no signal or was not evaluated. On a
  real page four of eight kinds were empty, so most of the view was empty blocks.
- The charts have no labels: no zero, no threshold value, no end value. A loss bar grows from a zero line at the
  right edge without saying so. The three period tracks of "Behind portfolio" are not named.
- Each chart spans the whole row and the value sits at the far right, so small differences look large and the eye
  travels far.
- Blue means a gain in one kind and "through funds" in another; green means "held directly". The key is one line of
  small grey text above the rows.
- Expand and collapse use three different controls: the browser's own triangle in Review, the text characters ▶ and
  ▼ in tables and status lists, and ⓘ for explanations. The triangles look unfinished and give no hover feedback.

## What Changes

- **Group cards:** the Review view shows one card per signal group (performance, structure, lots, costs) in the
  order of the tiles. A card shows only the kinds that have signals. One muted line at the end of the card names
  the kinds without a signal and the kinds that were not evaluated, with the reason.
- **Tiles:** each tile lists its kinds with their counts on separate lines instead of one truncated line.
- **Rows:** a signal row shows the subject with a second context line (for a lot: shares and purchase date), the
  key value in bold next to it, and a compact chart of fixed width. A chevron at the right edge opens the measured
  values and the reason.
- **Readable charts:** the charts of a kind share one scale with a labelled axis above the rows: zero, the
  threshold and the ends of the scale. Charts with several period tracks name the tracks (1Y, 3Y, Max). Each card
  has a legend with colour samples instead of a line of text.
- **Colours:** on the Review view blue and orange mean only the sign of a return or gap. Shares (overlap, value
  share, through funds and held directly) use a neutral share colour, and costs a neutral cost colour.
- **Rules:** the rule of a kind moves into the info hint (ⓘ) next to the kind heading, as in the Performance view.
- **One disclosure control:** a new building block of the design system: a drawn chevron that turns when opened, a
  hover background on the whole row and a visible focus ring. Review rows, expandable table rows, grouped table rows
  and status lists use it instead of the text triangles and the browser's marker.

This is a `feat` and releases a MINOR version: the page changes visibly. The look of `index.html` is not part of
the public interface, so nothing is breaking.

### Out of scope

- Changes to the signal rules, thresholds, kinds or their order within a group.
- New data, calculations, requests, settings, `status.json` fields or cache entries.
- Charts outside the Review view, except where they use the disclosure control.
- Interactive chart features such as tooltips per mark, zoom or animation beyond the chevron turn.
- Printing and export.

### Dependency

The not-evaluated line of a card uses the reason texts per benchmark state from `default-benchmark` (pull request
#32). This change branches from it and is implemented after it is merged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `review-signals`: "Review section" (group cards and the line for empty kinds), "Review group tiles" (kinds with
  counts), "Review signal rows" (context line, bold value, chevron, rule in the info hint), and the two chart
  requirements (shared labelled axis, named tracks, legend).
- `page-graphics`: "Chart colours" (one meaning per colour within a view, share and cost colours).
- `page-views`: a new requirement "Disclosure control" for every expandable element of the page.

## Impact

- Code: `page/ReviewSection`, `page/Charts`, `page/Style` (disclosure block, share and cost colour tokens, card and
  axis rules), `page/Texts`, and the places in `page/PageWriter` and `page/PerformanceSection` that render
  expandable rows. No change outside `page/` except tests.
- Page size: rows keep four elements each; labels come from pseudo-elements and one axis per kind, so the large
  portfolio test stays within 30,000 elements and 3 MB.
- Docs: README description of the Review view.
