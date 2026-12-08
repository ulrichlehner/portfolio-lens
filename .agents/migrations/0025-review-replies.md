---
id: 0025
title: Every review thread gets a reply, checked in CI
check: test -f .github/workflows/review-replies.yml
---

# 0025 Every review thread gets a reply

GitHub resolves outdated threads and fixed code-scanning alerts by itself, so a fix pushed without a reply looked done. Now every review thread needs a reply by someone other than its first commenter, resolved or not. `sh .agents/scripts/review-replies.sh [<pr>]` lists the silent ones; `before-stop.sh` and a new `review-replies` workflow treat them as not ready. A security finding you fix is answered as Fixed; only declining one needs the user.

## Do

1. For each open PR, run `sh .agents/scripts/review-replies.sh <number>` and reply on every listed thread (`review-comments` skill).
2. Run `./agent github-setup` (or ask the user to, once) so `review-replies` becomes a required check.

## Check

The `review-replies` workflow is installed.
