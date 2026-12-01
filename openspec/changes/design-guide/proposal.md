# Proposal

## Why

The page has tokens for colour, type and spacing, but no rules for where things start or how much a text should
stand out. A measurement of every card on a real page at 1440 px shows the result. The offsets are from the card's
content edge, where its heading starts:

| Content | Offset |
| :--- | ---: |
| Table headers and cells | 8 px |
| Rows with a disclosure chevron (Performance instruments, Funds) | 24 px |
| "Sold in this period" | 8 px |
| Review row subjects | 4 px |
| Data quality status lines and coverage list | 16 px |
| Overview signal list | 18 px |

So a card's text starts on up to four different lines. The status line under Performance and the footer use the
same grey as labels and column headers, so meta information reads like content. The user asked for perfect
alignment, for emphasis levels and for a written UI/UX guide.

## What Changes

- **A written design guide** as the new capability `page-design`: one place that states the rules for alignment,
  emphasis, type, spacing, tokens and building blocks. `AGENTS.md` and the header of `Style.java` point to it.
- **One alignment line per card:** the heading, the unit line, table headers, the first and the last table cell,
  group labels, list text, Review row subjects and status lines start on the card's content edge, and right-aligned
  figures end on the opposite edge. Row lines span the content width.
- **Chevrons in the gutter:**
  - The chevron of an expandable table row or status line sits in the card's padding, left of the alignment line,
    so the names stay on the line.
  - Review rows keep their chevron at the right end.
  - List markers sit in the gutter too, or the list has none.
- **Three emphasis levels** as tokens:
  - `--fg` for content and figures
  - `--muted` for labels, column headers and context lines
  - a new `--faint` for meta information: unit lines, the status line under Performance, axis labels, the
    generation line and the footer
  - Each meets 4.5:1 contrast on its surface, in light and dark.
- **Checks:**
  - `StyleTest` checks the rules that CSS can express: no outer cell padding in cards, chevrons in the gutter, the
    `--faint` token and its use.
  - A measurement in the browser, recorded per view, checks the alignment line.

This is a `feat` and releases a MINOR version: the page changes visibly. Its look is not part of the public
interface.

### Out of scope

- New views, figures or charts.
- The periods of `more-periods`, which builds on this guide.
- SVG chart text, which keeps its chart units.

## Capabilities

### New Capabilities

- `page-design`: the design guide of the page. It covers the alignment line and gutter, emphasis levels and their
  contrast, the type scale and spacing groups as rules, and when a new token or building block may be added.

### Modified Capabilities

- `page-views`: "Disclosure control" (the chevron's position: in the gutter for rows that start with it, at the
  right end for Review rows).

## Impact

- **Code:** `page/Style` (cell padding in cards, gutter chevrons, list markers, `--faint`, emphasis per element),
  small markup changes where a block has no class to target, `StyleTest`, and tests that match removed rules.
- **Docs:** `AGENTS.md` "Page design" points to `openspec/specs/page-design/spec.md`. The header of `Style.java`
  becomes a short index into it.
- **No change:** element count, `status.json`, settings, cache and requests.
