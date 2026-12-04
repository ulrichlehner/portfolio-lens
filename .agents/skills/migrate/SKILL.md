---
name: migrate
description: Apply pending playbook migrations - bring project content (docs, specs, config) up to a new playbook standard, in order, in one PR. Use when session-start.sh or migrate.sh lists pending migrations, after a playbook update, and when adopting the playbook.
---

# Migrate

A playbook update can change a standard, for example how docs are written. A migration brings the project's own content up to it. Migrations live in `.agents/migrations/NNNN-name.md`. `.agents/playbook.lock` records the last applied one (`migrated NNNN`).

## Steps

1. Run `sh .agents/skills/migrate/migrate.sh`. It lists pending migrations, oldest first. None: stop.
2. Work on a branch `agent-playbook/migrate`. When adopting, use the adoption branch instead.
3. For each migration, in order:
   1. Do its steps that the project does not meet yet. Keep the project's meaning. An install older than the migration rule lists every migration: some may already be met, so check first.
   2. Run its check until it passes.
   3. Run `sh .agents/skills/migrate/migrate.sh --done <id>`.
   4. Commit: `chore: apply playbook migration <id> (<title>)`. Nothing changed: no commit, the lock change goes with the next one.
4. A step that needs a real decision: ask once, with a recommendation. Do the rest.
5. Open one PR with the `pr` skill. One line per migration: what changed.

After a migration is applied, `playbook-check` runs its check on every PR, so the project stays at the standard.
