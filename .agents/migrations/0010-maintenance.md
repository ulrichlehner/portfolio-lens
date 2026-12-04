---
id: 0010
title: Maintenance standard
check: grep -q '^## Stack' AGENTS.md
---

# 0010 Maintenance standard

The agent does the upgrade work that update bots cannot: security fixes, major versions, end-of-life runtimes, failed update PRs (`maintain` skill, ADR 0044 upstream).

This migration only writes down the stack and fills gaps in Dependabot. It upgrades nothing.

## Do

1. Find the runtimes, languages, frameworks, databases and major tools the project uses, and every file that sets their version: `.devcontainer/Dockerfile`, CI workflows, version files (`.nvmrc`, `.python-version`, `.tool-versions`, `rust-toolchain.toml`, `go.mod`), package manifests, Compose files.
2. Add a `## Stack` section to `AGENTS.md`, above the playbook block. One line per item, as in the `maintain` skill: `- <product> <cycle>: <files>; <upgrade guide or codemod>`. Use endoflife.date names where they exist.
3. Where two files set the same runtime version to different values, list it in the PR. Do not fix it here.
4. In `.github/dependabot.yml`, add a block for every package ecosystem the project has, with the two groups (minor and patch, major). Include `docker` for `.devcontainer/` if it pins its own images.
5. Run `sh .agents/skills/maintain/due.sh`. If it lists anything, add one "Needs you" item: "Pick which upgrades to do now". Do not upgrade in this migration.

## Check

`AGENTS.md` has a `## Stack` section.

## In the PR

One line: the stack list and the Dependabot ecosystems added. Name version mismatches and due upgrades, if any.
