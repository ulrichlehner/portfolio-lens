# job-port Specification

## Purpose
The rules the TypeScript job met when it replaced the Java job: the same public interface, the same files, ported tests and coverage, and one runtime per release. They stay as the contract that the job keeps the interface and outputs it took over.

## Requirements

### Requirement: Same public interface
The TypeScript job SHALL keep the `lens` commands and options, the `LENS_*` settings and their meaning, the exit
statuses, the fields of `status.json` and the cache in `LENS_CACHE_DIR` exactly as the Java job has them.

#### Scenario: Swap the executable
- **WHEN** a user replaces the Java release with the TypeScript release and runs it with the same settings and cache
- **THEN** the run reads the existing cache, sends no extra provider requests for data it holds, and writes the same
  files.

#### Scenario: The file is not open in Portfolio Performance
- **WHEN** PP answers but the configured file is not open or not enabled, before or during a run
- **THEN** `check` and `run` exit with 75, as the Java job does since change `add-file-not-open-exit-status`, and with
  69 when PP is not reachable, rejects the token or offers an incompatible API.

### Requirement: Parity gate
A module SHALL count as ported only when its output equals the Java module's on every recorded fixture. The TypeScript
job SHALL replace the Java job only when it writes byte-identical `lens-data.json` for every golden file.

#### Scenario: A figure differs
- **WHEN** a ported module's result differs from Java's on one fixture
- **THEN** the parity test fails and names the fixture and the first differing path.

### Requirement: Tests move with the code
Each ported module SHALL bring its tests: every JUnit test of the module SHALL have a Deno test with the same scenario
and expected values, listed in a test map, and the module's line and branch coverage SHALL not fall below its Java
coverage. At the cutover every Java test of the job SHALL have its counterpart and CI SHALL run the TypeScript suite
only.

#### Scenario: A module is ported
- **WHEN** a pull request ports a module
- **THEN** it adds the module's tests, updates the test map, and CI fails if the module's coverage is below its Java
  baseline.

#### Scenario: A test is missing
- **WHEN** the test map lists a Java test without a TypeScript counterpart
- **THEN** the cutover gate fails and names it.

### Requirement: Classic page kept
The TypeScript job SHALL write the classic page (`lens-classic.html`) beside the new page, with the same figures,
guide and what's new entries as the Java job, until a separate change discards it.

#### Scenario: Cutover release
- **WHEN** the first TypeScript release runs on the synthetic golden portfolios
- **THEN** it writes `index.html` and `lens-classic.html`, and the classic page's figures equal the Java golden
  figure files.

### Requirement: One runtime per release
A release SHALL ship either the Java job or the TypeScript job, never both at run time.

#### Scenario: Before the cutover
- **WHEN** a release is published before the cutover
- **THEN** it holds the Java job only, and the TypeScript code is not in the archive.

### Requirement: Recorded fixtures
The synthetic runs of the Java tests SHALL be recorded as requests and answers that both jobs replay, and SHALL hold
synthetic data only.

#### Scenario: New test case
- **WHEN** a Java test adds a synthetic run
- **THEN** its recording is available to the TypeScript tests without writing the portfolio again.
