# Proposal: Port the job to TypeScript (Deno)

## Why

ADR 0001 decided that the job moves from Java to TypeScript (Deno) once the new page ships, one module at a time,
with the page data and its golden files as the yardstick. The new page has shipped. One language for the page and the
job means one toolchain, shared types for the page data, and the trade and tax logic the page already runs in
TypeScript next to the job's. The port must not change a single figure, setting or file a user relies on.

## What Changes

This change sets the plan and builds the ground (phase 0). Each later phase is its own change and pull request.

Tests move with the code. Every phase ports the JUnit tests of its modules to Deno tests, case by case, and keeps a
list that maps each Java test to its TypeScript counterpart. Coverage is measured on both sides from phase 0, and a
ported module may not have lower line or branch coverage than its Java original. At the cutover the whole suite runs
in TypeScript: unit tests, full runs against the fake PP server and providers, golden files and the page checks; the
Java tests go with the Java code.

- **Phase 0, ground (this change):** a Deno project in `job/` with format, lint, type check and tests in the dev
  image and CI; the synthetic portfolios recorded as replayable fixtures (the requests Lens sends to PP and the
  providers, and the answers), exported by the Java tests; a parity harness that runs a TypeScript module and its Java
  counterpart on the same fixtures and fails on any difference; page data types generated from `schema-1.json` and
  shared with `web/`; coverage reports for Java (JaCoCo) and TypeScript (`deno coverage`) in CI, with today's Java
  coverage per class as the baseline; the test map. ADR 0002 records runtime, distribution, tests and the cutover
  rule.
- **Phase 1, reading:** the PP REST client and model (`source/`), the HTTP layer with its request budget, including PP's 409 file-not-open answer that the run turns into exit status 75.
- **Phase 2, performance:** returns, benchmark and gold comparison, stretches, tax rate, strategy check and bets
  (`core/` performance part).
- **Phase 3, look-through:** compositions, instrument resolution, company data, overlap, signals (`core/` look-through
  part).
- **Phase 4, providers and cache:** Eulerpool and GLEIF clients, the cache in `LENS_CACHE_DIR` read and written in the
  Java format, the refresh and budget rules.
- **Phase 5, the run:** configuration, the run loop, `status.json`, `lens-data.json` and the page embed, the `lens`
  commands and exit statuses, and the full-run tests (`LensRunTest` and its kin). Gate: every Java test of the job
  has a TypeScript counterpart in the test map, and the TypeScript job writes byte-identical `lens-data.json` on every golden file
  and the large portfolio's fingerprint, and reads a cache written by the Java job.
- **Phase 6, classic page:** `page/` with its guide, its tests and its golden figure files, so the TypeScript job
  writes `lens-classic.html` with the same figures, guide and what's new entries as the Java job.
- **Phase 7, cutover:** releases ship the TypeScript job as self-contained executables that write both pages; the Java
  code and its tests are removed, and CI runs the TypeScript suite only.

Until the cutover, releases ship the Java job unchanged; the TypeScript code ships nothing.

## Capabilities

### New Capabilities
- `job-port`: the rules a ported module and the cutover must meet.

## Impact

- New: `job/` (Deno) with its tests, recorded fixtures under `src/test/resources/recorded/`, coverage reports, a CI
  job, Deno in the dev image.
- Java: tests gain a recorder that writes the fixtures; no change to what the job does.
- Public interface (commands, `LENS_*` settings, exit statuses, `status.json`, the cache): unchanged by every phase.
- The classic page (`lens-classic.html`, about 12,000 lines of Java in `page/`) stays supported and is ported in
  phase 6; the cutover keeps it. Discarding it later is a separate change the user decides.
