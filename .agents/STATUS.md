# Status

<!-- The agent keeps this file current. One row per workstream. Newest change first.
     State: planned | active | blocked | review | done. Remove "done" rows after one week. -->

Updated: 2026-12-29 16:00

## Needs you

- In Codex, run /hooks once and trust the playbook hooks, so session start and after-push run.
- Run the playbook installer once by hand to update the skipped workflow files.


## Workstreams

| Workstream | State | Next step | Blocker |
| --- | --- | --- | --- |
| add-today-view (one-glance opening view) | review | merge; compare the figures with PP on the owner's machine (tasks 1.2, 1.3) | none |
| keep-comparison-with-old-prices (old prices, biggest losers, new key) | done | none (merged as #167, archived) | none |

## FYI

- GitHub settings follow the playbook standard (applied 2026-12-05): squash only, ruleset, required checks automerge, dependencies, TypeScript job, playbook-files, Release preview, secrets.
- `ci-time.sh` still lists "CI (push)" as slow: these are old runs. CI no longer runs on pushes to main.
- `add-page-guide` (#94) and `add-whats-new` (#96) are merged and archived; their spec is `openspec/specs/page-guide/spec.md`. Archived changes are in `openspec/changes/archive/`.
