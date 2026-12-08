# Proposal: Shorten long lists on the new page

## Why

On a portfolio with many holdings, "What drove it?" lists every holding and "Is my approach worth it?" lists every
bet, so both views run to 150 rows and more (seen in the before and after report of the switch to the new page). The
answer is in the first rows; the rest buries the cards below.

## What Changes

- "Every holding" in "What drove it?" and "Your bets" in "Is my approach worth it?" show their first 10 rows in the
  chosen order, then a button "Show all N holdings" (or "Show all N parts") that opens the rest and turns into
  "Show the top 10".
- "Every holding" keeps the choice in the address (`all=1`), so a reload shows the same.
- Lists of 12 rows or fewer show every row and no button.
- Padding rows that keep the table's height across periods count only the rows shown.

## Capabilities

### Modified Capabilities
- `new-page`: long lists show their top rows first.

## Impact

- Web only: two components and their browser tests. No page data change.
