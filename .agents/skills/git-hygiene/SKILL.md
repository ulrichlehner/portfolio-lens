---
name: git-hygiene
description: Keep local git clean - work on short-lived feature branches, return to an up-to-date main when no feature is in progress, and delete merged branches. Use before starting new work, after a PR is merged, and when the user asks to clean up branches.
---

# Git hygiene

Local state must match reality: one branch per open PR, and `main` equal to `origin/main` (ADR 0019).

## Rules

1. Start every change from an up-to-date `main`: run `./agent tidy`, then `git switch -c <type>/<short-name>` (for example `feat/passkey-login`).
2. One branch per PR. Never commit directly to `main`.
3. After a PR is merged, run `./agent tidy`. It switches back to `main`, fast-forwards it, and deletes merged branches.
4. When no feature is in progress, the working copy is on `main` at `origin/main`.
5. Never delete a branch with unpushed commits or uncommitted changes. `tidy` keeps them and says why. Tell the user.

## Automatic

`tidy.sh --quiet` runs at every session start, through `.agents/scripts/session-start.sh`: by the SessionStart hook in Claude Code (`.claude/settings.json`), and by `AGENTS.md` rule 12 in other harnesses. It prints only what changed. It needs only git, no container.

## What `./agent tidy` does

Fetch with prune → leave a merged branch if the tree is clean → fast-forward `main` → delete local branches whose remote branch is gone, only if all their commits were pushed → list what it kept. It works because GitHub deletes the remote branch after a merge (`github-setup` turns this on).
