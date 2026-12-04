# Proposal

## Why

The look-through counts each ISIN as a company of its own. Share classes of one company, such as Alphabet's class A
and class C shares, and a depositary receipt next to the home listing count as separate companies. The company's
exposure is split, so the Breakdown, the fund overlaps, the concentration signals and the risk budget understate it,
and the largest company can be the wrong one.

The public GLEIF register links an ISIN to the legal entity that issued it (LEI). Checked with public ISINs:
Alphabet's class A and class C shares point to one LEI, and so do Novo Nordisk's B share and its ADR. Lens already
asks GLEIF, but only for ISINs where the headquarters country is in doubt.

## What Changes

- Companies whose ISINs share an LEI in the register count as one company, everywhere the look-through's companies
  are used: the Breakdown, the fund overlaps, the review signals and the risk budget.
- A merged company carries the name and attributes of its largest listing, and its row names the other listings.
- The register lookup covers the 500 largest companies by value, not only those with a domicile ISIN prefix or
  without a profile country. The first pass takes about one request per second over several runs, then the answers
  stay cached for 30 days as today.
- Without a register record, or with `LENS_REGISTER_LOOKUP=false`, nothing is merged.
- README: the merge, its limits and the wider register lookup.

This is a `fix`: the figures were understated, so a merge publishes a PATCH release. The settings, `status.json` and
the cache format do not change.

Out of scope:
- merging listings that the register does not link, such as a home share without an LEI record;
- other identity sources, such as provider profiles or name matching;
- companies outside the 500 largest;
- the deposit mirror.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `portfolio-look-through`: company identity across listings.
- `company-enrichment`: the register lookup covers the largest companies for their identity.

## Impact

- Code: `core/LookThroughResult` (merged result), `core/CompanyEnrichmentService` (register scope, LEI in the
  snapshot), `job/LensRun` (merge after the enrichment, before overlaps, signals and the page), `page` (row detail).
- Requests: more GLEIF requests in the first runs, at most 500 per 30 days; no change to provider requests.
