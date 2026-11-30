# Design

## Context

See proposal.md for the motivation. This change depends on `performance-insights`, which provides per period the
portfolio and instrument returns, contributions, fees and taxes, risk metrics (volatility, maximum drawdown), the
per-lot trades with warnings, holding windows, the short holding rule and, with `LENS_BENCHMARK`, the benchmark
price series and the excess per period, instrument and lot. The existing look-through provides, per company, the
contributions with their origin position (`LookThroughContribution.isDirect`), and `FundOverlap` the pairwise
overlap of decomposed funds. The run fingerprint already contains the Lens version and the composition rules
version, so a release with changed signal rules recalculates the page on the next run.

## Goals / Non-Goals

**Goals:**
- Signals are a pure function of results the run already holds. No request, no setting, no cache entry.
- Each signal carries everything needed to explain it, so the page renders text from data, not from new
  calculations.
- Rules and thresholds live in one place in the code and are rendered on the page from there, so code, page and
  README cannot drift.

**Non-Goals:**
- No combined score, no ordering across kinds by severity.
- No persistence of signals between runs.

## Decisions

### D1 Evaluation as a separate step after performance and look-through
A new `core` class evaluates signals from an input record that bundles the performance result (all periods), the
benchmark result (optional), the look-through result and the fund overlap. It returns, per kind, either
`evaluated` with a list of signals or `not evaluated` with a reason, plus the counts of left-out subjects per
reason. `LensRun` calls it after both analyses and passes the result to the page and the status file.

Alternative: compute flags inside the performance and look-through code. Rejected because the overlap and
look-through signals combine results of both, and one evaluation step keeps the exclusion rules in one place.

### D2 Signal record
Each signal has the kind, the subject (instrument, pair of funds, company or lot, referenced by the identifiers
the page already uses), the measured values with their windows, the threshold and the value used for ordering
(the subject's value on the valuation date; for a fund pair the larger of the two). Texts are produced by the page
from this record, so the rule text and the threshold come from the same constants as the evaluation.

### D3 Windows and comparability
- `behind-benchmark` uses the instrument's holding window per period from performance-insights. Windows are
  compared by start and end date; identical windows count once.
- `behind-portfolio` and `return-for-risk` compare an instrument with the portfolio or the benchmark only over
  periods in which the instrument was held for the whole period (window starts at most 7 days after the opening
  date and ends at the closing date). PP reports the portfolio's return and the instrument's risk metrics per
  period, not per arbitrary window, so only full-period windows are comparable without new requests.
- The benchmark's maximum drawdown is computed from its daily prices in the reporting currency over the period:
  the largest fall from a running peak, in percent.

Alternative: request the portfolio's performance for each instrument's own window. Rejected because it multiplies
PP requests by the number of instruments.

### D4 Exclusions
An instrument is left out of the performance kinds (`behind-benchmark`, `behind-portfolio`, `return-for-risk`,
`costs-vs-result`) for a period when it is a short holding in that period, and out of all performance and lot
kinds when PP reports trade warnings for it. `small-position` excludes instruments first bought less than 30 days
before the valuation date. `lot-at-loss` excludes lots opened less than 30 days before. Short positions
(`direction: short`) are left out of `lot-at-loss`. Each exclusion is counted by reason.

### D5 Look-through base for `held-via-funds`
The base is the portfolio's look-through total value. The exposure through funds is the sum of the company's
non-direct contributions. The signal shows the look-through coverage so that a low coverage, which understates
the exposure through funds, is visible. Unresolved exposure is not attributed to any company.

### D6 Kind identifiers in `status.json`
`behind-benchmark`, `behind-portfolio`, `return-for-risk`, `fund-duplication`, `held-via-funds`,
`small-position`, `lot-at-loss`, `costs-vs-result`. They are public interface; new kinds may be added later as a
compatible change, and readers must tolerate unknown kinds. The object holds only the state, per kind
`evaluated`, `reason` and `count`.

### D7 Page
The Review section follows Performance. It lists the kinds in the fixed order, each with its rule text and
threshold, followed by its signals or the reason it was not evaluated, and ends with the counts of left-out
subjects. Each signal has a stable anchor. Rows in the Performance instrument table, the open lot table and the
Funds table get one chip per kind that links to that anchor. The section is rendered on the server and needs no
script. It uses the existing card, chip and type blocks and no new tokens.

## Risks / Trade-offs

- [Users read signals as sell advice] → Fixed wording that states measured values and the rule, a statement at
  the top of the section that signals are not recommendations, and a task that reviews every text against the
  spec.
- [Fixed thresholds do not fit every portfolio] → Thresholds are shown with every kind. Settings can be added
  later as a compatible MINOR change once real use shows which ones matter.
- [`costs-vs-result` misses fund running costs] → Stated in the signal text and the README.
- [Full-period comparison skips recently bought positions in `behind-portfolio` and `return-for-risk`] →
  Intended: comparing different windows would be misleading. `behind-benchmark` covers partial windows.
- [Many small positions produce a long list] → Signals within a kind are ordered by value and the page size test
  covers the worst case.
- [performance-insights changes during its implementation] → This change starts only after performance-insights
  is archived; task 1.1 re-reads its final specs and updates these artifacts first if they differ.

## Migration Plan

Additive. The next run after the upgrade recalculates because the Lens version is part of the fingerprint.
Rollback is the previous release, which ignores the `signals` object it never wrote.

## Integration run (task 6.2)

On 2026-11-30 against a local PP 0.90.0 (REST API 1.0.0) with a benchmark configured, the run wrote the page with
all eight signal kinds evaluated and none reported as not evaluated. Six kinds fired at least once. The run made
no additional PP or provider request for the signals. Exact counts are not recorded, because they describe a real
portfolio.
