# Proposal: Port the job to TypeScript (Deno)

## Why

ADR 0001 decided that the job moves from Java to TypeScript (Deno) once the new page ships, one module at a time,
with the page data and its golden files as the yardstick. The new page has shipped. One language for the page and the
job means one toolchain, shared types for the page data, and the trade and tax logic the page already runs in
TypeScript next to the job's. The port must not change a single figure, setting or file a user relies on.

## What Changes

This change sets the plan and builds the ground (phase 0). Each later phase is its own change and pull request.

- **Phase 0, ground (this change):** a Deno project in `job/` with format, lint, type check and tests in the dev
  image and CI; the synthetic portfolios recorded as replayable fixtures (the requests Lens sends to PP and the
  providers, and the answers), exported by the Java tests; a parity harness that runs a TypeScript module and its Java
  counterpart on the same fixtures and fails on any difference; page data types generated from `schema-1.json` and
  shared with `web/`. ADR 0002 records runtime, distribution and the cutover rule.
- **Phase 1, reading:** the PP REST client and model (`source/`), the HTTP layer with its request budget.
- **Phase 2, performance:** returns, benchmark and gold comparison, stretches, tax rate, strategy check and bets
  (`core/` performance part).
- **Phase 3, look-through:** compositions, instrument resolution, company data, overlap, signals (`core/` look-through
  part).
- **Phase 4, providers and cache:** Eulerpool and GLEIF clients, the cache in `LENS_CACHE_DIR` read and written in the
  Java format, the refresh and budget rules.
- **Phase 5, the run:** configuration, the run loop, `status.json`, `lens-data.json` and the page embed, the `lens`
  commands and exit statuses. Gate: the TypeScript job writes byte-identical `lens-data.json` on every golden file
  and the large portfolio's fingerprint, and reads a cache written by the Java job.
- **Phase 6, cutover:** releases ship the TypeScript job as self-contained executables; the Java code is removed.

Until the cutover, releases ship the Java job unchanged; the TypeScript code ships nothing.

## Capabilities

### New Capabilities
- `job-port`: the rules a ported module and the cutover must meet.

## Impact

- New: `job/` (Deno), recorded fixtures under `src/test/resources/recorded/`, a CI job, Deno in the dev image.
- Java: tests gain a recorder that writes the fixtures; no change to what the job does.
- Public interface (commands, `LENS_*` settings, exit statuses, `status.json`, the cache): unchanged by every phase.
- Decision needed before phase 6: the classic page (`lens-classic.html`, about 12,000 lines of Java in `page/`) is not
  ported. Its remaining details either move into the new page before the cutover or are dropped with it.
