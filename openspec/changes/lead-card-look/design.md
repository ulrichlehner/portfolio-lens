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
| `--bad-bg` | `#fbe4e2` | `#3a1f1c` | stronger tint |
| `--good-bg` | `#e4f2e2` | `#1b3222` | stronger tint |
| `--bad-line` | `#efb8b2` | `#6b3530` | new: outline of the bad state card and its row lines |
| `--good-line` | `#b5d9ae` | `#2f5a3a` | new: outline of the good state card |

Measured contrast on the tints: `--bad` 5.82 / 5.91, `--good` 5.58 / 6.59, `--fg` above 11, `--muted` 4.94 and 5.17
light, 6.27 and 5.72 dark. `--faint` falls to 4.32 light and 4.04 dark, so the card does not use it (D3).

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

### D4 Launch configuration

`-p 127.0.0.1:${PORT:-8765}:8765`: the app sets `PORT` when it moves the preview. Tested with 8765 held by another
container: the preview moved to 8766 and showed the page.

## Verification

- `StyleTest`: every text level used in the state card (`--good`, `--bad`, `--fg`, `--muted`) at 4.5:1 on both tints
  and the panel, light and dark; the state card keeps the radius and uses the line tokens.
- Real run, page at wide and narrow width, light and dark, next to the approved draft.
