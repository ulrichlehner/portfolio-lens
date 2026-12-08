# Proposal: "Try it"

## Why

The other views of the new page say how the portfolio did and what it holds. The natural next step is "what if":
what would selling part of a holding, or buying more of it, change before the person does it? Today's page answers
parts of this in the Strategy view ("Keep or switch a fund", "Sell a position") as tables for every holding at once.
The new page answers it for one trade the person picks, in one view, "Try it", following the approved design.

## What Changes

- The view "Try it" on the new page (`#try`):
  - Three steps: pick a holding, pick "Sell" or "Buy more", set the amount with a slider (sales up to the holding's
    value, "All of it" at the end). One sentence repeats the trade in words.
  - "What would change", now and after the trade, each as a pair of bars with the change:
    - money invested in securities;
    - the biggest company's share of your money, through funds and directly;
    - the biggest line of business's share;
    - the fund fees a year;
    - for a sale, the tax due, from the lots a sale closes first (FIFO) at the tax rate, with the losses in other
      holdings that could offset it named in one line.
  - For a fund, one line on switching it to the benchmark instead: the tax a switch costs now, the fee difference a
    year and the break-even the Strategy view already computes.
  - The trade stays in the address (`#try?h=…&do=sell&amount=5000`), so a reload shows the same.
  - Nothing is sent anywhere: the view computes everything in the page from the page data.
- The page data gains the running cost (TER) of each held fund whose cost Lens knows, from the costs it already reads
  (schema 1.4.0, additive). No new requests.

## Capabilities

### Modified Capabilities
- `new-page`: the view "Try it".
- `page-data`: the running cost of each held fund.

## Impact

- Java: one list added to the strategy facts in the page data; golden files. No new requests.
- Web: the view, its controls and bars, unit and browser tests. No new dependencies.
- Today's page does not change. README and docs name the view in the preview.
- Not in this change: trades in holdings the person does not own yet, the benchmark's own companies after a switch,
  switching the default page (the next change, with the before and after report).
