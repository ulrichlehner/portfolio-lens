# Tasks

## 1. Page data
- [ ] 1.1 Stretches per period (quarters or calendar years), the money comparison per stretch, `partial` when PP cannot answer.
- [ ] 1.2 Schema 1.2.0 in `schema-1.json`, golden files, a test that counts the PP requests and checks GET only.

## 2. What drove it?
- [ ] 2.1 Holdings joined by uuid; headline, the balance and the net gap.
- [ ] 2.2 "When the gap opened" chart with axes, values and keyboard readout; the carry-over note.
- [ ] 2.3 "Every holding" table, sortable by effect or size, zebra rows; holdings without a comparison.
- [ ] 2.4 Shared period in the address; "See all holdings" link from "How am I doing?"; masthead link.

## 3. Checks and docs
- [ ] 3.1 Unit tests (join, stretches, sort); Playwright on the synthetic pages, phone and desktop, light and dark: period change without layout shift, keyboard readout, sort, axe-core clean.
- [ ] 3.2 README and docs name the view in the preview; `docs/calculations.md` explains the gap per stretch.
- [ ] 3.3 Full Java and web tests, secret scan, PR with screenshots on synthetic data only.
