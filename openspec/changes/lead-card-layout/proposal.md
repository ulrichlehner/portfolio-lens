# Proposal

## Why

The lead card holds the right facts, but they run together: the returns, the tax rate and its source, the period tax
note, the comparison before taxes, PP's figures, six instruments with amounts and the benchmark are sentences of
similar weight in one block. A reader has to parse it to find the answer and why. The user asked that the facts stay
and be understood at once.

## What Changes

The lead card gets a fixed structure, each part with one job:

1. **Answer**: the verdict with the difference in money and in percentage points at the same weight ("Behind the
   benchmark by EUR 500 and 1.00 pp after taxes"), then one short line saying what is compared (same money and dates in the benchmark), with
   the coverage and cash notes when they apply.
2. **Comparison table**: columns Your portfolio, Benchmark, Difference (money and points); one row after taxes (named with the rate) and
   one before taxes. The figures line up; the difference is in the state colour.
3. **Why**: two columns side by side, "Cost the most" and "Helped the most" against the benchmark, three each, names
   left and amounts right-aligned. Without a benchmark comparison, "Largest losses" and "Largest gains".
4. **Sources**: a small labelled list: Benchmark (name and ISIN), In Portfolio Performance (TTWROR and IRR), Tax rate
   (rate, source and the period tax note).

Also fixed: the count badge on the Signals tab is clipped at the top.

No fact is removed. The hints stay where they are. No calculation, token or request changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `page-views`: "Overview lead card" describes the four parts; the scenario "Behind the benchmark" of "Overview
  content" no longer speaks of a second line.

## Out of scope

- The other parts of the Overview and the other views. They can follow in their own change.
- New figures. The card shows what it shows today.
- `status.json`, the `LENS_*` settings and the exit statuses do not change.

## Impact

- `page/OverviewSection.java` (lead card markup), `page/Style.java` (layout rules for the card's parts, no new
  tokens), `page/Texts.java`, `job/PerformancePageTest.java`.
- Commit type `feat`: what the page shows changes. MINOR release.
