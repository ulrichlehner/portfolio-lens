# Design

## Context

`Style.java` gives `.lead` the card block (`--panel`, `--line` border, `--r-l` radius), and `.lead.pos`/`.lead.neg`
add `--good-bg`/`--bad-bg` and a 4 px left edge. The table (`.lead-compare`) is as wide as its content, figures in
the first row are bold, list rows have top lines, and list headings and sources are at `--fs-s`.

## Decisions

### D1 Tokens

| Token | Light | Dark | Change |
| :--- | :--- | :--- | :--- |
| `--bad` | `#a32d2d` | `#f2836a` | light darker |
| `--good` | `#2f6b1f` | `#5cc884` | light darker |
| `--bad-bg` | `#f8d2ce` | `#4a201b` | stronger tint |
| `--good-bg` | `#d4ecd0` | `#173d25` | stronger tint |
| `--bad-line` | `#e9a39b` | `#83403a` | new: outline of the bad state card and its row lines |
| `--good-fg` | `#14260f` | `#e1f3e5` | new: body text in the good state card |
| `--bad-fg` | `#3a1411` | `#fde6e2` | new: body text in the bad state card |
| `--good-muted` | `#3d5c38` | `#a6d2b1` | new: labels in the good state card |
| `--bad-muted` | `#76403b` | `#e3aba3` | new: labels in the bad state card |
| `--good-line` | `#9ccd94` | `#2f6b42` | new: outline of the good state card |

Measured contrast on the tints (light / dark): `--bad` 5.08 / 5.44 on its own tint, `--good` 5.15 / 5.81 on its own
tint, the other state colour at least 4.66 / 4.76; `--good-fg` 12.72 / 10.49, `--bad-fg` 11.72 / 11.62,
`--good-muted` 6.00 / 7.21, `--bad-muted` 5.88 / 7.02. The neutral `--muted` and `--faint` are not used in the card.
The tints are more saturated than in the first build: the pale tints read as a faint wash, the user wanted the
saturated look of the draft.

### D2 State card

`.lead.pos` and `.lead.neg` keep the card radius `--r-l` of every other card, take the tint as background and a
1 px outline in `--good-line`/`--bad-line`, and are padded `--sp-3` top and bottom and `--sp-3` plus 8 px at the sides.
They have no thick left edge. A first build had square corners with a 4 px edge, as in the draft; on the page it
stood out against the rounded cards around it, and a thick edge on a rounded card bends around the corners. The
tint, the outline and the verdict colour carry the state. A card without a state (even, no benchmark) keeps the
panel card.

### D3 Inside the card

- Parts after the verdict (`.lead-compare`, `.lead-why`, `.lead-sources`, the unit line) are at most 760 px wide; the
  table is `width:100%` of that.
- Table: cells padded 8 px top and bottom; header cells at `--fs-m` in `--muted`; figures regular weight; the first
  row in `--fg`, the second in `--muted`; lines between rows stay.
- Lists: no lines between rows, rows padded 4 px, headings at `--fs-m` in `--muted`.
- Sources: one line above, rows without lines, labels `--muted`, values `--fg`, `--fs-s`.
- `.lead.pos` and `.lead.neg` map faint text (the unit line, the "no tax rate" line) to `--muted`.
- Text takes the hue of the tint. Neutral greys on a red or green tint looked cold and pasted on. `.lead.pos` and
  `.lead.neg` set `--fg` and `--muted` to `--good-fg`/`--good-muted` or `--bad-fg`/`--bad-muted` and set `color` to
  `--fg`, so every rule inside the card that uses these levels follows without its own state selector.

### D5 Bold for the key figures

The eye goes first to the verdict, then to the headline row of the table, then to the largest drivers. The verdict
is bold already. The headline row (after taxes, or the only row without a tax rate) is bold in its label and figures,
the tax rate in it stays regular. The second row stays regular in `--muted`. The driver amounts are bold, the names
regular, so the colour and the weight of the amounts carry the list. Headings of the lists and the sources stay
regular in `--muted`. This follows the guide: bold marks headings, figures and totals.

### D4 Launch configuration

`-p 127.0.0.1:${PORT:-8765}:8765`: the app sets `PORT` when it moves the preview. Tested with 8765 held by another
container: the preview moved to 8766 and showed the page.

### D6 Signals card on the Overview

The Signals card set each instrument name in bold, followed by the kind of signal in small text. The guide keeps bold
for headings, figures and totals, and five bold names made the card heavier than the lead card above it. Each row now
reads like a driver row of the lead card: the name in regular weight in `--fg`, cut with an ellipsis when it is too
long, and the kind of signal on the right as a label in `--muted` at `--fs-s`, rows padded `--sp-1`.

## Verification

- `StyleTest`: `--good`, `--bad`, `--fg` and `--muted` at 4.5:1 on both tints and the panel, and the tinted levels on
  their own tint, light and dark; the card overrides `--fg` and `--muted` with the tinted levels, keeps the radius and
  uses the line tokens; the headline row and the driver amounts are bold.
- Real run, page at wide and narrow width, light and dark, next to the approved draft.
