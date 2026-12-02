# Tasks

Branch `feature/overview-lead-focus`, pull request into `main`, commit type `feat`.

## 1. Design guide and tokens

- [x] 1.1 Add `--good`, `--bad`, `--good-bg`, `--bad-bg` with light and dark values to `:root` in `Style.java` (D2)
- [x] 1.2 Change `--c-pos` and `--c-neg` to green and red, `--c-share` and `--c-share-2` to blue, and `--faint` light to `#666d73` (D2)
- [x] 1.3 Update the token list in the `Style` and `Charts` comments
- [x] 1.4 Style `.lead.pos` and `.lead.neg` with the state background and left edge, and the verdict and amounts in `--good` / `--bad` (D3)

## 2. Lead card

- [x] 2.1 Reorder `OverviewSection.lead` into the lines of D1
- [x] 2.2 Add the PP line from the period's TTWROR and IRR with its text in `Texts`
- [x] 2.3 Add the drags and lifts line from the first ranking's values (up to three per side), or the contributions without a benchmark
- [x] 2.4 Move the benchmark to its own labelled line with name and ISIN
- [x] 2.5 Tests in `PerformancePageTest`: PP line, benchmark line, drags and lifts match the ranking, at most three per side, signs match the state colours

## 3. Benchmark name retry

- [x] 3.1 Ask the profile with the daily update while the stored name is missing or empty (D4)
- [x] 3.2 Test in `BenchmarkRefresherTest`: asked once a day, a found name stops asking

## 4. Docs and verification

- [x] 4.1 README: the lead card lines if the README describes them (it does not; nothing to change)
- [x] 4.2 `scripts/dev.sh test` passes
- [x] 4.3 Real run with `scripts/dev.sh run`, then the page in the browser in light and dark: line order, colours, tints, the benchmark name
- [x] 4.4 Measure the contrast of `--good`, `--bad`, `--muted` and `--faint` on the tints in both themes (4.5:1 or more)
- [ ] 4.5 Privacy scan of the diff, commit as `feat(page): ...`, push and open the pull request when the user authorizes it
- [ ] 4.6 `scripts/dev.sh clean`, stop the `lens-page` container

## Verification

- `scripts/dev.sh test`: 743 tests, no failures.
- `StyleTest.testStateColoursKeepTheContrastOnTheirTints`: `--good`, `--bad`, `--fg`, `--muted` and `--faint` keep
  4.5:1 on `--good-bg`, `--bad-bg` and `--panel` in both themes.
- Real run against the local PP, page checked in the browser: 1 year behind in light (red tint, drags and lifts,
  PP line, benchmark named with fund name and ISIN); since first trade ahead in dark (green tint, losses and gains by
  contribution, since that period has no instrument comparison). Chart bars green and red, shares blue.
