---
status: accepted
date: 2026-12-08
---

# Port the job to TypeScript on Deno, module by module, with tests and coverage moving along

## Context and problem

ADR 0001 decided that the job moves to TypeScript once the new page ships. The new page now ships. How do we move
about 30,000 lines of Java without changing a figure, losing a test or shipping two runtimes at once?

## Considered options

1. Node.js with a bundler and a packaged runtime per platform.
2. Deno: one toolchain for format, lint, type check, tests and coverage, and `deno compile` for one executable per
   platform.
3. Rewrite in one go and compare by hand.

## Decision

Chosen option: 2, ported one module at a time, because Deno needs no extra tools and the compiled executable lets
users run Lens without installing Java or Node.js.

- The Java tests record the HTTP exchanges of the synthetic runs (`src/test/resources/recorded/`, synthetic only,
  never request headers or tokens). The TypeScript tests replay them, and a parity harness compares the TypeScript
  output with the Java golden files.
- Tests move with the code: every Java test is listed in `job/test/MAP.md` with its TypeScript port; a module counts
  as ported when its tests are, and when its line coverage reaches the Java coverage of the classes it replaces
  (JaCoCo baseline in `job/test/coverage-baseline.json`, checked in CI).
- `decimal.js` (MIT) stands in for `BigDecimal`, with the same precision and rounding modes.
- No release mixes runtimes: releases stay Java until the TypeScript job writes byte-identical page data for every
  golden file; then one release switches and Java is removed.
- The classic page is ported too and the switch keeps it, because it stays supported until it is discarded on purpose
  (amended 2026-12-08; first decided as not ported).

### Consequences

- Good: every figure keeps its golden file, every test its counterpart, and coverage cannot drop unnoticed.
- Good: users need no Java runtime after the switch.
- Bad: until the switch, behaviour changes in the job are made in Java and ported again, or wait.
- Bad: the dev image and CI carry both toolchains for a while.

## More information

- Cutover done: the Java code, `pom.xml` and the Maven CI jobs are removed (change `port-job-to-typescript`, part 7b). The
  schema, recorded exchanges, golden files and fixtures moved to `job/`; the text above describes the decision as made.

- OpenSpec change `port-job-to-typescript` (`openspec/changes/port-job-to-typescript/`).
- ADR 0001: build the page from a page data file.
