# Proposal: Ask "Do I hold this?" on the new page

## Why

A person hears about a company and asks: do I hold it, directly or inside a fund? The new page cannot answer. It names
the ten biggest companies and the larger treemap boxes; a small company disappears into a "smaller companies" box. The
classic page finds companies by name only, and its "No company matches" does not say how much of the portfolio Lens
could not look inside.

## What Changes

- **A search card in "What do I own?"**, below the headline and the key facts: "Do I hold ...?" with one field.
- **Search by what people know**: company name, stock symbol, ISIN or WKN. Capitals, accents and the exchange ending
  of a symbol do not matter: `abc` finds `ABC.DE`.
- **An answer in a sentence**: directly, through funds, both or not found, with the share and the value of each part
  and the funds it comes from.
- **An honest "not found"**: it says how much of the portfolio Lens has not looked inside, so a missing company is not
  read as a sure no. It is a plain "no" only when nothing is left open.
- **Held funds and shares without a confirmed company** are found too, and named as what they are.
- **Page data**: each company and each held instrument carries its known symbols, ISINs and WKNs.

## Limits

- Symbols come from the fund data and from Portfolio Performance. Where neither has one, the company is found by name
  and ISIN only. How many companies have a symbol is measured first (task 1.1).
- WKNs come only from Portfolio Performance, so they work for what the person holds directly.

## Not in this change

- The classic page. Its search by name stays as it is.
- Companies the person does not hold: no suggestions and no lookup at a provider.
- Search in the other views, and by country or line of business.

## Capabilities

### Modified Capabilities
- `new-page`: the search card, its matching and its answers.
- `page-data`: symbols, ISINs and WKNs, as an additive schema version.

## Impact

- A minor release (`feat: ...`). No new setting, no new dependency and no new request to a provider or PP.
- Code: `page_data_writer.ts`, the page data schema and golden files, a new `web/src/lib/find.ts`, a new card
  component, `WhatDoIOwn.svelte`.
- Docs: `README.md` (what the view answers), `docs/how-it-works.md` (what the search finds and its limits).
