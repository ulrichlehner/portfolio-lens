# Tasks

## 1. Page data
- [x] 1.1 `strategy.cost.ters` (uuid, name, ter) for each held fund with a known running cost.
- [x] 1.2 Schema 1.4.0 in `schema-1.json`, golden files, a test with a known and an unknown TER.

## 2. Try it
- [ ] 2.1 The trade model: scale a holding's contributions and fees, recompute shares, FIFO tax with offsets.
- [ ] 2.2 Controls: holding choice, sell or buy, amount slider; the trade in words and in the address.
- [ ] 2.3 "What would change" rows with bars and changes; the switch line for funds; masthead link.
- [ ] 2.4 States: no look-through yet, no tax rate, no lots, a holding without value.

## 3. Checks and docs
- [ ] 3.1 Unit tests (scaling, FIFO tax, biggest company change); Playwright on the synthetic pages, phone and desktop, light and dark: keyboard on the slider, reload keeps the trade, no layout shift while dragging, axe-core clean.
- [ ] 3.2 README and docs name the view in the preview; `docs/calculations.md` explains the trade and the tax estimate.
- [ ] 3.3 Full Java and web tests, secret scan, PR with screenshots on synthetic data only.
