# Proposal

## Why

The lead card has the right structure since `lead-card-layout`, but it looks busier than the draft the user approved:
a pale tint with a thick left edge, bold figures, row lines in the lists, small grey headings and sources that read as a
second table. The draft had a stronger tint, a full thin outline, regular-weight figures in roomy
rows, plain lists and compact sources. The user wants that look.

The play button of the browser pane (`.claude/launch.json`) published the page on a fixed port; when the app moved
the preview to another port, the pane stayed blank.

## What Changes

- The state card (the lead card when ahead or behind) keeps the rounded corners of the other cards and gets a thin
  outline in a new state line colour on a stronger tint, without the thick left edge.
- The verdict text in the light theme takes a darker red and green.
- Inside the card: the content is at most 760 px wide, so figures stay near their labels on wide screens; the table
  spans that width with roomier rows and regular-weight figures, its headers in `--muted` at the body size; the lists
  have no row lines and their headings are at the body size in `--muted`; the sources keep one line above them.
- The tints, outlines and tinted text are saturated like the draft.
- The Signals card on the Overview shows names in regular weight and the kind of signal as a label on the right.
- The headline row of the table and the driver amounts are bold, so the eye goes from the verdict to the key figures.
- Text in the tinted card takes the hue of the tint: new tokens `--good-fg`, `--good-muted`, `--bad-fg` and `--bad-muted`
  replace `--fg` and `--muted` inside it.
- Text that is faint elsewhere uses `--muted` inside the tinted card, because the stronger tint leaves faint below
  4.5:1.
- `.claude/launch.json` publishes the page on the port the app assigns.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `page-design`: "State colours" names the line tokens, the outlined state card and the faint rule on tints.

## Out of scope

- The other cards keep their rounded corners and panel background.
- No change of content, data or texts.

## Impact

- `page/Style.java` (tokens and lead card rules), `page/StyleTest.java`, `.claude/launch.json`.
- Commit type `feat`: the page looks different. MINOR release.
