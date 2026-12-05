# Status

<!-- The agent keeps this file current. One row per workstream. Newest change first.
     State: planned | active | blocked | review | done. Remove "done" rows after one week. -->

Updated: 2026-12-05 14:20

## Needs you

- Review and merge the what's new PR (`feat/add-whats-new`).

## Workstreams

| Workstream | State | Next step | Blocker |
| --- | --- | --- | --- |
| add-whats-new (New markers after updates) | review | user reviews and merges the PR | none |
| add-page-guide (guide, tour, concepts, How to read) | done | none (merged as #94, archived) | none |
| ci-parallel-tests | done | none (merged as #93) | none |
| playbook-update-v0.25.0 | done | none (merged as #91 and #92) | none |
| playbook-migrations-0008-0011 | done | none (merged as #89) | none |

## FYI

- GitHub settings follow the playbook standard (applied 2026-12-05): squash only, ruleset, required checks automerge, dependencies, Maven build, playbook-files, Release preview, secrets.
- CI got slower because the tests grew: `PerformancePageTest` alone takes about 150 s of the 270 s test run. Surefire now runs one JVM per CPU core; a full local run drops from 4:42 to 2:50.
- In-JVM parallel JUnit fails: some tests add log handlers to shared loggers, and some have run time limits. Do not enable `junit.jupiter.execution.parallel` without fixing those tests first.
- `ci-time.sh` still lists "CI (push)" as slow: these are old runs. CI no longer runs on pushes to main.
- Open OpenSpec change: `add-whats-new` in worktree `.claude/worktrees/page-guide`, branch `feat/add-whats-new`, PR open; `add-page-guide` is archived on the same branch. Archived changes are in `openspec/changes/archive/`.
