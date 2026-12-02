## 1. Fix

- [x] 1.1 `BenchmarkComparison.instrument`: the excess return is PP's instrument return less the benchmark, without an add-back (design D1)
- [x] 1.2 `ReviewSignals.behindPortfolio`: the portfolio side is before taxes, from the comparison or the period's add-back (design D2)
- [x] 1.3 Tests: "Excess before taxes" (-3.0 points, money excess unchanged at -110), "Same basis", the monthly case with a benchmark
- [x] 1.4 Texts and README name the basis; remove the instrument add-back from the README

## 2. Verification

- [x] 2.1 `scripts/dev.sh test` passes
- [x] 2.2 One run against the real PP; check in the browser that the instrument excess of an index fund is close to its tracking difference and that the signals are plausible
- [x] 2.3 Scan the diff for personal data; `scripts/dev.sh clean`
- [ ] 2.4 Push and open the pull request into `main` after the user agrees
