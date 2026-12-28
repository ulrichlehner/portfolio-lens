# Design

## D1 Where the identifiers come from
The job already holds them. Fund constituents carry the provider's ISIN and, where given, its symbol; held instruments
carry ISIN, WKN and ticker from PP. A company row collects those of all its contributions and merged listings, so a
company with two share classes is found by either symbol. The job writes them as lists (`isins`, `symbols`, `wkns`),
sorted and without repeats, in schema version 1.6.0. Held positions get their symbol and WKN too. The page also reads
older 1.x data: there it searches names and the ISIN in the row key.

Task 1.1 counted 97% of the companies in a real cache with a symbol, so the ticker of the company profiles, which Lens
drops today, is not needed and the cache format stays.

## D2 Matching
`find.ts` is a pure function over the page data. Text is compared in lower case without accents.

| Property | Matches when |
| :--- | :--- |
| Symbol | equal, with or without the exchange after the last dot; two different exchanges do not match |
| ISIN, WKN | equal, or it starts with the text from 4 characters on |
| Name | each word of the text starts a word of the name; the provider's and PP's names both count; legal forms such as "AG" in the text do not have to |

Order: equal symbol, ISIN or WKN, then names, then partial ISIN or WKN; within each by value. Names
match from two characters on; one character finds only an equal symbol, because some symbols have one letter. Rejected: fuzzy matching, because a near miss would answer about the wrong company.

## D3 The answer
One match shows the full answer. Several show a list with the share of each, at most eight and a count of the rest;
choosing one shows its answer. Every answer names the matched company, so a wrong match is visible.

"Not found" uses the shares of the categories `UNRESOLVED`, `UNGROUPED_EQUITY` and `UNVERIFIED_HOLDING`: the part in
which the company could still be. Cash and other assets do not count. The holdings concerned are named,
largest first, at most three. Holdings without a value or of a kind Lens cannot read also rule out a plain "no".

## D4 Layout and address
A full-width card on the shared grid. The answer area keeps a reserved height, so typing does not move the cards
below. The field uses existing tokens, 16 px text and a visible label. The answer is announced politely to screen
readers after a short pause. The text is kept in the address as `find`, after the `#`, so it never reaches a server.
