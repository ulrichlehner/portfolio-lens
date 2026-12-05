---
name: pr
description: Write a pull request title and description that a reviewer understands in one minute. Conventional Commit title, why first, evidence, closing block. Use whenever you open or update a pull request.
---

# Pull request

The reviewer is busy. The PR title becomes the squash commit, so it also becomes the changelog line.

## Title

- A Conventional Commit: `<type>(<scope>)?: <summary>`, max 72 characters, imperative ("add", not "added").
- `feat` and `fix` appear in the changelog and bump the version. Pick the type with care.
- Breaking change: add `!` after the type and explain it under "What changes".

## Body

Use `.github/pull_request_template.md`. Rules:

1. **Why** first, in 1-3 lines. Link the OpenSpec change, issue or ADR. Do not repeat their content.
2. **What changes**: 3-7 bullets about behaviour. Do not list every file; the diff shows files.
3. **Checks**: one line per check with its result (`verify` skill). No result, no claim.
4. End with the closing block (`communicate` skill). "Needs you" names the review focus or a decision.
5. Max 30 lines. Move long output (logs, benchmarks) into a collapsed `<details>` block or a linked file.
6. No filler: no "This PR…", no summary of the summary, no emoji lists, no tool advertising beyond the required attribution.
7. Keep the description true. After new commits, update it in the same turn. Describe the state the branch ends in, not the attempts on the way. Also update a PR that someone else opened on your branch.
8. For a change users see, add numbered steps to check it: where, at which width, what to do, what should happen.

## Order

A PR that needs another PR first must say so, so it cannot merge too early (ADR 0023).

- A chain of PRs that build on each other: use a stacked PR (`gh stack`, or open each PR against the branch below it). GitHub merges a stack bottom-up.
- A PR that needs an independent PR: add a line `Depends on #<number>` to the description. The required `dependencies` check stays red until that PR is merged or closed. After it merges, update the branch to re-run the check.
- Merge the release PR last, after the feature PRs that belong in the release. Its checks do not run, so nothing blocks it automatically.

## Size

- Aim for under 400 changed lines. Split larger work into PRs that each pass checks alone.
- One concern per PR. A refactor and a feature are two PRs.
- Mark unfinished work as a draft.
