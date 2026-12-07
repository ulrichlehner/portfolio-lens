---
id: 0003
title: Secret scan
check: test -f .github/workflows/secret-scan.yml
---

# 0003 Secret scan

Every PR is scanned for keys, tokens and passwords (`secret-scan` workflow, ADR 0034 upstream).

## Do

1. If `.github/workflows/secret-scan.yml` is missing, run the playbook installer once on this branch. Automatic updates cannot add workflow files.
2. Scan the whole history once: `sh .agents/scripts/secret-scan.sh --all`. If it finds a secret, tell the user to rotate it. Do not rewrite history.

## Check

`.github/workflows/secret-scan.yml` exists.

## In the PR

One line: secret scan added, and the result of the history scan.
