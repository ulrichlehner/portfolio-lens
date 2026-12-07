# Tasks

## 1. Page data
- [ ] 1.1 Benchmark weight per held company and the benchmark's SECTOR and COUNTRY split from the stored composition; `null` without one.
- [ ] 1.2 Schema 1.1.0 (new fields in `schema-1.json`), golden files, schema and privacy tests (no constituent list in the output).

## 2. Treemap
- [ ] 2.1 Squarified layout in TypeScript with unit tests: areas proportional, no gaps, merging below the minimum area, time bound on the large data.
- [ ] 2.2 Treemap component: groups, ramp, hatched direct part, merged and other boxes, group switch, zoom, keyboard.
- [ ] 2.3 Selection panel: how you hold it per fund, euros and percent, benchmark sentence; fixed height.

## 3. What do I own?
- [ ] 3.1 Headline, key facts, what it is made of, ten biggest companies.
- [ ] 3.2 Where the companies are and what they do, next to the benchmark; the 80 % rule.
- [ ] 3.3 Masthead link, address state, empty states (no look-through yet, no benchmark composition).

## 4. Checks and docs
- [ ] 4.1 Playwright on the synthetic pages, phone and desktop, light and dark: selection, keyboard, zoom, reload, layout shift 0, axe-core clean.
- [ ] 4.2 README and docs name the new view in the preview; `docs/configuration.md` on what the benchmark composition adds.
- [ ] 4.3 Full Java and web tests, secret scan, PR with screenshots on synthetic data only.
