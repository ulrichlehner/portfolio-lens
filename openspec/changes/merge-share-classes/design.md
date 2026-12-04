# Design

## Context

- `LookThroughResult` groups the company contributions by the identifier of their resolution, the ISIN.
- `LensRun` calculates the result, then enriches its companies and takes a `CompanyEnrichmentService.Snapshot`,
  then builds the fund overlaps, the review signals and the page, which also derives the risk budget's largest
  company from the Breakdown rows.
- The enrichment looks up GLEIF one ISIN per request, paced by the register, for at most `REGISTER_LIMIT` (500) of
  the largest companies, and only where the register adds a country: a domicile ISIN prefix, or no profile country.
  `RegisterRecord` holds the LEI, and the cache keeps it for 30 days.

## Goals / Non-Goals

**Goals:**
- One company per legal entity wherever the register links the listings.
- The same companies in every view.

**Non-Goals:**
- Complete identity: listings without a register record stay apart.

## Decisions

### D1. Identity from the register's LEI

Two companies of a result are one when the register records of their ISINs carry the same LEI. The LEI is the
register's own link from security to issuer, so no name matching or guess is involved.

Alternative: matching names. Rejected, because names differ between providers and listings ("Alphabet Inc Class A",
"ALPHABET INC-CL C") and similar names of different companies would merge.

### D2. Register scope for identity

The register lane covers the `REGISTER_LIMIT` largest companies regardless of the ISIN prefix and the profile. The
country rule is unchanged: a register record's headquarters country comes first, as the spec already says, so more
companies show the register as their country source.

Cost: one GLEIF request per ISIN, about one per second. 500 companies take about 8 minutes of register time, spread
over runs by `LENS_RUN_TIMEOUT`, then nothing for 30 days. The register is free and public, and requests contain only
ISINs.

### D3. Merge after the enrichment, before every use

The snapshot gains the LEI of each looked-up identity. `LookThroughResult.merged(Map<Identifier, String>)` returns a
result whose companies group the contributions by a canonical identity per LEI: the member with the largest total,
ties by ISIN. Totals, the denominator and the contributions do not change, so the result still reconciles. `LensRun`
replaces the result with the merged one before the fund overlaps, the review signals and the page.

Enrichment SHALL NOT change the calculation (spec "Value-ordered enrichment within budget"): the merge changes only
the grouping of identical values, not a contribution. Each contribution keeps its own instrument, so a merged row's
sources stay inspectable.

### D4. Merged company on the page

The row shows the canonical member's name and attributes. Its detail names the other listings with their ISINs, so
the merge can be checked. A company with one listing looks as today.

### D5. No record, no merge

Without a register record, with the register switched off, or before the register has answered, a company stays on
its own. A merge can therefore appear in a later run, once the register answers are cached; the page then shows the
combined company.

## Risks / Trade-offs

- [The register maps an ISIN to the wrong issuer, such as a depositary bank] → Not seen in the checked ADRs; the row
  names its listings, so a wrong merge is visible.
- [Signals and overlaps change once the register answers arrive] → They then describe the real company; the change
  is a correction.
- [More register requests in the first runs] → Bounded by `REGISTER_LIMIT` and the 30-day cache.

## Migration Plan

No data change: the cache already stores the LEI. Rollback is a revert.
