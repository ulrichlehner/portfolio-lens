# Proposal: Keep the comparison when prices are old, and never hide the biggest losers

## Why

When the price provider stops answering for more than a week, the new page loses its comparison. Lens still has years
of benchmark prices, but it closes every period on the valuation date, for which it then has no price, so every period
is empty. "How am I doing?" shows only "Lens has no comparison for this portfolio yet", which is wrong and names no
reason. A provider that asks Lens to wait until the next month (a rate limit with a long `Retry-After`) causes this.

"Every holding" sorts by "Biggest effect" from helped most to cost most and shows the first ten of more than twelve
rows. The rows it hides are then the holdings that cost the most. Because the number of holdings differs per period, a
holding shows in one period and is gone in the next.

## What Changes

- **Old prices still compare.** The comparison ends on the newest day the benchmark has a usable price for, however
  old. Portfolio and benchmark still end on the same day. Today's holdings stay on the valuation date.
- **The page says so.** When that day is more than 7 days before the valuation date, the views with a comparison show
  one line: up to which day Lens compares, that newer prices are missing and, when known, when it asks again.
- **A true empty state.** Without any benchmark prices the page says that prices are missing, not "yet".
- **Biggest effect means both ends.** The short list picks the ten holdings with the largest effect in either
  direction, then shows them from helped most to cost most. "Show all" stays.
- **A new key ends the wait.** A changed provider key clears a wait that the provider asked of the old key.

## Not in this change

- A monthly request limit or a reserve for the daily prices. Lens does not know the monthly allowance of a key.
- More than three holdings per side in "What made the gap". It links to every holding.
- Layout work on the classic page. It gets the corrected figures through the shared calculation.

## Capabilities

### Modified Capabilities
- `benchmark-comparison`: comparison date with old prices.
- `new-page`: old prices line, empty state, choice of rows in long lists.
- `fund-compositions`: a new key clears the provider's wait.

## Impact

- A fix release (`fix: …`). No new setting, no new request and no new page data field.
- Code: `comparison_date.ts`, `benchmark_prices.ts`, `lens_run.ts`, `composition_request_budget.ts`, `drove.ts`,
  `HoldingsTable.svelte`, the three comparison views.
- Docs: `docs/calculations.md` (comparison date), `docs/configuration.md` (new key).
