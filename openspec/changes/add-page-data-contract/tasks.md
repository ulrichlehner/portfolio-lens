# Tasks

## 1. Decision

- [ ] 1.1 Write ADR 0001 "Static page from page data, job moves to TypeScript" in `docs/adr/` (`adr` skill).

## 2. Page data

- [ ] 2.1 Add `io.portfoliolens.data` records and the mapper from `PageInput`; verify with unit tests for "Facts, not markup", "Named comparison instruments" and "Privacy".
- [ ] 2.2 Add schema version 1 and the validator; verify with a test for "Output passes the schema".
- [ ] 2.3 Write `lens-data.json` in `LensRun` next to the page; verify with run tests for "Run writes the page", "Failed run" and "Files after a run".

## 3. Safety net

- [ ] 3.1 Add golden files for every synthetic portfolio and the golden test; verify that a deliberate change of one return fails with its path ("A figure changes"), then revert it.
- [ ] 3.2 Add the parity test against today's page; verify "Complete page data" for the small and the large synthetic portfolio.
- [ ] 3.3 Assert the size budget for the large synthetic portfolio.

## 4. Docs

- [ ] 4.1 Add `lens-data.json` to the files Lens writes in `docs/configuration.md` and to the data flow in `docs/how-it-works.md`.

## 5. Verification and delivery

- [ ] 5.1 Run `scripts/dev.sh test` and the script tests; all pass.
- [ ] 5.2 Make one run against a local PP, keep its page data in `scratch/`, and check that the parity test passes on it.
- [ ] 5.3 Scan the diff for personal data (`sh .agents/scripts/secret-scan.sh`), commit, and open the pull request into `main` with the `pr` skill.
