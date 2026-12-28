# Design

## D1 Where the identifiers come from
The job already holds them. Fund constituents carry the provider's ISIN and, where given, its symbol; held instruments
carry ISIN, WKN and ticker from PP. A company row collects those of all its contributions and merged listings, so a
company with two share classes is found by either symbol. The job writes them as lists (`isins`, `symbols`, `wkns`),
sorted and without repeats, in schema version 1.6.0. Held positions get their symbol and WKN too. The page also reads
older 1.x data: there it searches names and the ISIN in the row key.

If task 1.1 shows that few constituents have a symbol, the company profile that Lens already requests also has a
ticker, which it drops today. Keeping it changes the cache format, so that becomes a separate decision.

## D2 Matching
`find.ts` is a pure function over the page data. Text is compared in lower case without accents.

| Property | Matches when |
| :--- | :--- |
| Symbol | equal, with or without the part after the last dot |
| ISIN, WKN | equal, or it starts with the text from 4 characters on |
| Name | each word of the text starts a word of the name; the provider's and PP's names both count |

Order: equal symbol, ISIN or WKN, then names, then partial ISIN or WKN; within each by value. The search starts at two
characters. Rejected: fuzzy matching, because a near miss would answer about the wrong company.

## D3 The answer
One match shows the full answer. Several show a list with the share of each, at most eight and a count of the rest;
choosing one shows its answer. Every answer names the matched company, so a wrong match is visible.

"Not found" uses the shares of the categories `UNRESOLVED`, `UNGROUPED_EQUITY` and `UNVERIFIED_HOLDING`: the part in
which the company could still be. Cash and other assets do not count. Funds that are not looked inside are named,
largest first, at most three.

## D4 Layout and address
A full-width card on the shared grid. The answer area keeps a reserved height, so typing does not move the cards
below. The field uses existing tokens, 16 px text and a visible label. The answer is announced politely to screen
readers after a short pause. The text is kept in the address as `find`, after the `#`, so it never reaches a server.
