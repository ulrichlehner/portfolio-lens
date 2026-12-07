# Tasks

## 1. Page data
- [x] 1.1 `strategy.cost.funds` (portfolio, benchmark, unknown) from the TERs the Strategy view reads; null without the benchmark's TER.
- [x] 1.2 Schema 1.3.0 in `schema-1.json`, golden files, a test with known TERs and one with an unknown TER.

## 2. Is my approach worth it?
- [ ] 2.1 Headline and the three facts from the comparison since the first trade and the gap level.
- [ ] 2.2 "Year by year" grouped bar chart with axes, values and keyboard readout.
- [ ] 2.3 Deepest drop, fund fees and holdings to look after, your mix against the benchmark alone.
- [ ] 2.4 "Your bets" with verdicts in words; masthead link; short-history and no-benchmark states.

## 3. Checks and docs
- [ ] 3.1 Unit tests (drop, verdict words, year counts); Playwright on the synthetic pages, phone and desktop, light and dark: keyboard readout, no layout shift, axe-core clean. Extend the demo fixture with years, risk and bets.
- [ ] 3.2 README and docs name the view in the preview; `docs/calculations.md` explains the deepest drop and the fund fees.
- [ ] 3.3 Full Java and web tests, secret scan, PR with screenshots on synthetic data only.
