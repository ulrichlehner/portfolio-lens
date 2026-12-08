# Tasks (phase 0)

## 1. Decision
- [ ] 1.1 ADR 0002: Deno runtime, compiled executables, tests and coverage move with the code, parity gate, no mixed runtime, classic page not ported.

## 2. Ground
- [ ] 2.1 Deno pinned in the dev image and CI; `scripts/dev.sh job <task>` for fmt, lint, check, test.
- [ ] 2.2 `job/` project with `deno.json`, the package layout and one ported leaf module (`Isin`) with tests.
- [ ] 2.3 Page data types generated from `schema-1.json`, shared by `job/` and `web/`.
- [ ] 2.4 A decimal library chosen and its license checked; recorded in `release/THIRD-PARTY.md` once shipped.

## 3. Fixtures and parity
- [ ] 3.1 A recorder in the Java tests that writes the requests and answers of the synthetic runs to `src/test/resources/recorded/`.
- [ ] 3.2 A replay server in `job/test/` that serves them, and a parity harness that compares a module's output with Java's.

## 4. Tests and coverage
- [ ] 4.1 JaCoCo in the Maven build; the Java coverage per package written to a baseline file.
- [ ] 4.2 `deno coverage` in CI with a check that a ported module stays at or above its Java baseline.
- [ ] 4.3 `job/test/MAP.md`: every Java test class and method, with its TypeScript counterpart once ported (`Isin` first).

## 5. Docs and checks
- [ ] 5.1 `docs/development.md`: the port, the phases, how to run the TypeScript tests.
- [ ] 5.2 CI job for `job/`; full Java and web tests; PR.
