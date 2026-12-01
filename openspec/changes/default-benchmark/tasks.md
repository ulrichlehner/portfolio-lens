## 1. Setting

- [x] 1.1 Create the branch `feature/default-benchmark` from `main`
- [x] 1.2 In `LensConfig`, apply the default `IE00BK5BQT80` when `LENS_BENCHMARK` is absent or blank, turn the benchmark off with `none` in any letter case, and record whether the default applies (D2)
- [x] 1.3 In `lens check`, report the default benchmark as such and the turned-off benchmark as "not configured"
- [x] 1.4 Tests in `LensConfigTest` and the check tests: default, `none`, `NONE`, a valid ISIN, a malformed value

## 2. Review reason

- [x] 2.1 Pass the run's `BenchmarkState` to `ReviewSection` and map `NO_BENCHMARK` to one text per state (D3)
- [x] 2.2 Tests in `ReviewPageTest`: turned off, no key; and a page test that the reason names the cause

## 3. Docs

- [x] 3.1 Add `LENS_BENCHMARK` with its default and `none` to `docs/lens.env.example` and the README settings table
- [x] 3.2 Update texts on the page and in the README that say a benchmark needs `LENS_BENCHMARK`

## 4. Verification

- [x] 4.1 Run `scripts/dev.sh test` and `scripts/openspec validate default-benchmark --strict`
- [x] 4.2 Run `scripts/dev.sh run` without `LENS_BENCHMARK` against the local PP; verify the benchmark state is `ok` and both benchmark kinds are evaluated, and record the result in design.md
- [x] 4.3 Scan the diff for personal data, commit as `feat(benchmark): ...`, push and open a pull request into `main` only after the user authorizes it
- [ ] 4.4 Run `scripts/dev.sh clean`
