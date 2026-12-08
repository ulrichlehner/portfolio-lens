# Design: Port the job to TypeScript (Deno)

## Context

The job is about 30,000 lines of Java, the classic page included: `source/` (PP client, 950), `http/` (90),
`provider/` (1,500), `core/` (10,700), `job/` (4,500), `data/` (600). `page/` (12,400) renders the classic page.
942 JUnit tests pin it, among them the golden page data of two synthetic portfolios, a fingerprint of the large one,
and full runs against a fake PP server and fake providers. One dependency: Gson.

## Decisions

### D1. Deno, compiled to one executable per platform
The job runs on Deno 2 (the newest stable release when phase 0 starts, pinned in the dev image and CI). Releases
ship `deno compile` executables for macOS (arm64, x64), Linux (x64, arm64) and Windows (x64), so users need no
runtime, as today they need Java 21. The `lens` commands, `LENS_*` settings, exit statuses, `status.json` and the
cache stay exactly as they are: a user swaps the binary and changes nothing else.

### D2. Recorded fixtures, one source of truth for inputs
The Java tests build their inputs in code (`FakePpServer`, `SyntheticProviders`, `SyntheticUniverse`). Phase 0 adds
a recorder that writes every request and answer of those runs to JSON fixtures. Both jobs replay the same fixtures,
so the TypeScript tests never re-invent the synthetic portfolios, and a new Java test case becomes a TypeScript test
case for free.

### D3. Parity per module, then per run
Each phase ends with its modules' results equal to Java's on all fixtures: numbers compared exactly where Java uses
`BigDecimal`, and to the last digit Java writes where it uses `double`. The final gate is byte-identical
`lens-data.json` on every golden file. A difference is a bug in one of the two, decided case by case and fixed in
Java first if Java is wrong, so the golden file stays the yardstick.

### D4. Tests move with the code
A phase ports a module together with its tests. Each JUnit test becomes a Deno test with the same scenario and the
same expected values; where a Java test builds its input in code, the TypeScript test replays the recorded fixture
instead (D2). `job/test/MAP.md` lists every Java test class and method with its TypeScript counterpart, so a missing
one shows in review. Coverage: JaCoCo on the Java side and `deno coverage` on the TypeScript side, both in CI; a
ported module keeps at least its Java line and branch coverage. The parity tests (D3) come on top and do not count
as ported tests. At the cutover the test map is complete and the Java tests are removed with the Java code.

### D5. Money and rounding
Java's `BigDecimal` arithmetic is ported with a decimal library (MIT or Apache-2.0, reviewed in phase 0) wherever
Java uses it, never with `number`; `double` code stays `number`. Rounding modes are copied call by call.

### D6. No mixed runtime
Java and TypeScript never call each other at run time. Until the cutover the shipped job is pure Java; the TypeScript
job grows beside it, tested in CI. One cutover release switches, so no user runs a half-ported job.

### D7. The classic page is ported too
The classic page (`lens-classic.html`) stays supported and maintained until the user decides to discard it, so
`page/` is ported like the rest: its own phase before the cutover, with its tests (`PageSmokeTest`, `GuidePageTest`,
`TreemapParityTest` and their kin) and its golden files (`*.figures.txt`, `large.figures.sha256`). The cutover
release writes both pages, as the Java job does. Dropping the classic page later is its own change.

### D8. Layout
`job/` holds `deno.json`, `src/` mirroring the Java packages (`source`, `http`, `provider`, `core`, `job`, `data`, `page`),
and `test/`. The page data types are generated from `src/main/resources/page-data/schema-1.json` into
`job/src/data/page_data.ts`; `job/` uses them and `web/` checks its own, narrower types against them at compile time.

## Risks

- Floating point: a `double` sum in a different order changes the last digit. Mitigation: port loops in the same
  order; the parity harness shows the first differing path.
- Size of the port: phases 2 and 3 are large; each may split into more pull requests.
- Cache compatibility: the cache format is part of the public interface; phase 4 reads Java-written caches in tests.
- Deno's `compile` size (about 60 to 90 MB per executable) is larger than today's archive with a jar.
