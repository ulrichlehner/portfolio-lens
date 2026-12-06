---
id: 0015
title: Text sounds human
check: ! grep -rqs --exclude-dir=adr "$(printf '\342\200\224')" README.md docs
---

# 0015 Text sounds human

Text that people read must not read like an LLM wrote it (`write-docs` skill, "Sound human", ADR 0054 upstream). `docs-check.sh` and `pr-text.sh` now fail on an em-dash or a spaced en-dash.

## Do

1. Run `sh .agents/scripts/docs-check.sh`. Rewrite each reported line with a period, comma, colon or parentheses.
2. Do the same for other reader-facing text outside `docs/`: site copy, blog posts, release notes. Keep dashes inside code.
3. While there, fix the other tells in the section where they are obvious. Do not rewrite whole docs.

## Check

No em-dash in README.md and docs/ (ADRs excluded); `docs-check.sh` passes.

## In the PR

One line: removed em-dashes from the docs.
