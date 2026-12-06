---
id: 0016
title: PR context paragraph first
check: ! grep -q '^## Why' .github/pull_request_template.md
---

# 0016 PR context paragraph first

PR descriptions now open with a short plain paragraph that tells a cold reader what the PR is for and why. It replaces the `## Why` section and comes before the bold Result / Needs you / Next lines (`pr` skill, ADR 0055 upstream). The `pr-text` check enforces it.

## Do

1. Bring `.github/pull_request_template.md` up to the kit template: the context hint first, no `## Why`. Keep project additions that do not contradict it.
2. Update the description of every open PR you opened: turn its Why section into the opening paragraph, so its `pr-text` check passes.

## Check

The PR template has no `## Why` section.

## In the PR

One line: PR descriptions open with a context paragraph.
