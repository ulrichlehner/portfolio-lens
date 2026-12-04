---
name: write-docs
description: Write and keep project docs (README, docs/, guides) short and plain for a reader who remembers little - essentials first, one idea per sentence, details linked. Use whenever you create or change a README or other doc, and when adopting the playbook.
---

# Write docs

The reader is busy and remembers little. Every doc must work on a first quick read (ADR 0029).

## Limits (checked by `sh .agents/scripts/docs-check.sh`)

- README: max 100 lines. Aim for one screen.
- Sentences: max 30 words. Aim for 20. One idea per sentence.

## Rules

1. Essentials first. What it is, how to start, where to go next. Details go into `docs/` and get a link.
2. One fact, one place. Link to it; never copy it.
3. Plain words. Simplified technical English: active voice, present tense, one term for one thing (`.agents/glossary.md`).
4. Short sections. Paragraphs of max 4 sentences. Use lists and tables for facts, code blocks for commands.
5. No history, no marketing, no "note that". Remove what the reader does not need to act.

## README skeleton

```
# <Name>
<One line: what it is and for whom.>

## Start
<The fewest commands to run it.>

## Use
<The 3-5 things people do most, one line each.>

## More
<Links: docs/, contributing, license.>
```

## When you change a doc

1. Apply the rules to the parts you touch.
2. Run `docs-check.sh`. Fix what it reports.
3. If you move content, leave a link where it was.
