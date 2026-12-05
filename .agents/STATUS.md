# Status

<!-- The agent keeps this file current. One row per workstream. Newest change first.
     State: planned | active | blocked | review | done. Remove "done" rows after one week. -->

Updated: 2026-12-05 14:20

## Needs you

- Merge PR #100 (playbook 0.29.2), then the migrations PR (0012, PR text check).
- Decide on the GitHub setting: make `pr-text` a required check.

## Workstreams

| Workstream | State | Next step | Blocker |
| --- | --- | --- | --- |
| add-whats-new (New markers after updates) | done | none (merged as #96, archived in #97) | none |
| add-page-guide (guide, tour, concepts, How to read) | done | none (merged as #94, archived) | none |
| ci-parallel-tests | done | none (merged as #93) | none |
| playbook-update-v0.25.0 | done | none (merged as #91 and #92) | none |
| playbook-migrations-0008-0011 | done | none (merged as #89) | none |

## FYI

- GitHub settings follow the playbook standard (applied 2026-12-05): squash only, ruleset, required checks automerge, dependencies, Maven build, playbook-files, Release preview, secrets.
- CI got slower because the tests grew: `PerformancePageTest` alone takes about 150 s of the 270 s test run. Surefire now runs one JVM per CPU core; a full local run drops from 4:42 to 2:50.
- In-JVM parallel JUnit fails: some tests add log handlers to shared loggers, and some have run time limits. Do not enable `junit.jupiter.execution.parallel` without fixing those tests first.
- `ci-time.sh` still lists "CI (push)" as slow: these are old runs. CI no longer runs on pushes to main.
- `add-page-guide` (#94) and `add-whats-new` (#96) are merged and archived; their spec is `openspec/specs/page-guide/spec.md`. Archived changes are in `openspec/changes/archive/`.
