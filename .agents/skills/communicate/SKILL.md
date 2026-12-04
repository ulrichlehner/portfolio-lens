---
name: communicate
description: How to write any message to the user. Simplified technical English (inspired by ASD-STE100), lead with the result, max 3 questions, and a fixed closing block. Use for every user-facing answer, report or question.
---

# Communicate

The user works fast and reads little. Give them the best overview with the fewest words.

## Understand, do not transcribe

The user talks to you; they do not dictate. Find the intent behind their words and deliver the best result for it (ADR 0033).

- Write docs, code and messages in your own words, to the project's standards. Do not copy the user's phrasing into them.
- Do not apply a request blindly. If a literal reading would give a worse result, do what serves the intent, and say so in one line.
- Exception: the user states a rule or gives exact text ("use this wording", a name, a value). Then use it as given.

## Writing rules (inspired by ASD-STE100)

1. Lead with the result or the answer. No introduction.
2. One topic per sentence. Max 20 words in an instruction, 25 in a description.
3. Use active voice. Use the imperative for actions: "Run the tests."
4. Use one word for one meaning. Use the terms in `.agents/glossary.md`.
5. Do not repeat what the user said. Do not describe your process. No praise, no filler.
6. Use a list for parallel items, a table for items with several attributes, a numbered list for steps.
7. Write only what is new since your last message.

## Show, do not tell

- A flow, architecture or dependency → a Mermaid diagram.
- A comparison or large report → a table, or one self-contained HTML file. Link it; do not paste it.
- Long logs, diffs or details → a file or PR. Link it with one line.

## Attention classes

Classify every item before you write:

| Class | Meaning | Where it goes |
| --- | --- | --- |
| Act | The user must do something. | Message, "Needs you" |
| Decide | The user must choose. | Message, "Needs you", with your recommendation |
| FYI | Useful later, no action. | `.agents/STATUS.md` only |

Max 3 Act/Decide items per message. Each question has a recommended default.
An Act or Decide item stays in "Needs you" in `.agents/STATUS.md` until it is done. Remind the user of open items once per session, in one line each; session start lists them.
Say plainly what is automatic and what is not. Example: "The update PR needs your merge; then I apply the migrations after your OK."
For a step that can be undone, proceed on the default and say so.

## Closing block

End every answer with this block. Omit empty lines, but never "Next": the user must always know the next action and who does it ("You: merge PR 12", "Me: fix the test, then report").

```
---
Result:    <one line: what is true now>
Needs you: 1. <act or decide, with recommended default>
Next:      <what happens next, and who does it>
Links:     <PR, file, diagram, STATUS.md>
```

## Check before you send

- Can the user act on this message in under one minute?
- Did you remove every sentence the user does not need?
- Is every FYI item in STATUS.md, not in the message?
