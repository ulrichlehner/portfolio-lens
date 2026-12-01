# Proposal

## Why

The view tabs read "Review" and "Exposure", while the content is a list of signals and a breakdown of the holdings
by group, and the selector of that view already says "Group by".

The tabs are drawn as grey pills with inner padding, so the first tab's text starts about 10 px to the right of
the content below it. The period, sub-view and chart tabs have the same indent.

The number of signals on the Review tab is plain grey text next to the name and reads like part of the name.

## What Changes

- **Names:** the Review view becomes **Signals** and the Exposure view **Breakdown**.
  - This applies to the tab, the view heading, the page title ("Portfolio Lens · Signals") and the links that name
    the view.
  - The Breakdown heading and title name the grouping: "Breakdown by Country (headquarters)".
  - The address ids stay `review` and `exposure`, so saved and shared addresses keep working.
- **One tab design for every tab row:** view tabs, period tabs, sub-tabs and chart tabs.
  - The text of the first tab lines up with the left edge of the content below.
  - The selected tab is marked by the accent underline and the text colour only. There is no background pill and
    no change of weight, so the tabs keep their widths.
  - Hover changes the text colour, and the focus ring stays.
- **Signal count as a badge:** the count is a small round badge at the upper right of the Signals tab, in the
  accent colour, with the figure in a contrast colour. Without signals there is no badge.

This is a `feat` and releases a MINOR version: the page changes visibly. The look and the names of the page are not
part of the public interface. The address ids, `status.json` and the settings stay as they are.

### Out of scope

- Renaming the address ids or the section ids.
- Any change to what the views show.
- The periods of `more-periods`, which is planned to follow this change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `page-views`:
  - "Views" (the names Signals and Breakdown)
  - "View navigation" (one tab design for every tab row, aligned to the content, and the count as a badge)
- `breakdown-view`: "Grouping selector" (heading and title "Breakdown by …").

Other requirements that say "Review view" or "Exposure view" keep those words until they change for other reasons.
"Views" records that these are the Signals and the Breakdown view.

## Impact

- **Code:** `page/Views`, `page/Texts`, `page/PageWriter` (heading of a grouping, the tab count), `page/Style` (one
  tab block, the badge with a new `--on-accent` token in light and dark), and tests.
- **No change:** `status.json`, settings, cache, requests and the element count (the badge reuses the count
  `span`).
- **Docs:** README on the views.
