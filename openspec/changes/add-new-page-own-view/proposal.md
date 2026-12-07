# Proposal: "What do I own?" with the treemap

## Why

The new page shows "How am I doing?" so far. The next question people ask is what their money is actually in. Today's
page answers it with a treemap, a bar chart and a large table that are hard to read without a finance background. The
treemap is the part people keep: it must come along, and it must get much better. This change builds the view "What
do I own?" on the new page, with the treemap at its centre.

## What Changes

- The view "What do I own?" on the new page, opened from the masthead (`#own`), following the approved design:
  - A headline in plain words about how concentrated the money is ("Ten companies are a third of your money.") and
    one line on how much sits inside funds.
  - Key facts: how many companies, funds and direct shares, and the biggest company, fund and country.
  - What it is made of: companies, other assets and the part not yet looked through, as one bar.
  - Your ten biggest companies: one bar each, split into the part held directly and the part inside funds.
  - The treemap, "Everything you own, as one picture" (below).
  - Where the companies are and what they do: your shares by country and by line of business, each next to the
    benchmark's, named by its real name.
- The treemap, redesigned:
  - One nested, squarified treemap of everything you own, grouped by line of business or by country (a switch).
  - Box area exactly proportional to value; colour by size of share on one indigo ramp; the part held directly
    hatched; the many small companies of each group merged into one pale box; other assets and the part not looked
    through as boxes of their own.
  - Selecting a box (pointer, touch or keyboard) fills a fixed side panel: how you hold it (directly and through
    each fund), its share in euros and percent, and one sentence comparing it with the benchmark's weight.
  - Selecting a group label shows that group alone over the whole treemap; Escape or the back control returns.
  - The choice of grouping and the selected box stay in the page address, so a reload shows the same.
- The page data gains what the treemap and the comparisons need, without new provider requests:
  - Each company's weight in the benchmark, for the companies you hold.
  - The benchmark's split by line of business and by country, with how much of it is known.
  - Schema version 1.1.0 (only additions).

## Capabilities

### Modified Capabilities
- `new-page`: the view "What do I own?" and the treemap.
- `page-data`: benchmark weights per company and the benchmark's split, schema 1.1.0.

## Impact

- Web: the view, the treemap and its panel, unit and browser tests in `web/`.
- Java: the job derives the benchmark weights from the benchmark composition it already stores for the split into
  core and bets; `schema-1.json` describes the new fields; golden files updated.
- No new provider requests and no new dependencies. Without a benchmark composition (no key, no confirmation, or
  `LENS_CORE` set) the view works and leaves out the benchmark sentences.
- Today's page does not change. Docs name the new view in the preview.
- Not in this change: "What drove it?", "Is my approach worth it?", "Try it", switching the default page.
