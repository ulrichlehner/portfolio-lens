# Design

## D1 Comparison date
The benchmark sets the date without an age limit: the newest day on which it has a price in the reporting currency. For
converted prices this needs an exchange rate at most 7 days older than the price, so old rates hold the date back too.
Gold holds the date back only when its newest usable day is at most 7 days before the benchmark's; older gold is not
compared. The 7-day limit of a single price (`MAX_STALENESS_DAYS`) stays as it is.

Periods count back from the comparison date, as they do today: one year ends on that day and opens a year before it.
Rejected: raising the 7-day limit, because the portfolio would move on while the benchmark stands still.

## D2 The line on the page
From existing page data: the closing date of the periods, `performance.valuationDate` and `run.nextAttempt`. The
next attempt is named only when it lies more than a day ahead. The line has its own row below the controls in all
periods, so a period change moves nothing. No provider error text and no key state reaches the page.

## D3 Rows of the short list
Choose by absolute effect, then order by signed effect. Holdings without a comparison come last, by size. "Biggest
holdings" and "Your bets" are unchanged.

## D4 New key
`configurationChanged` with a new revision also clears `providerRetryAt`. Used request units stay counted. The same key
never ends a wait, so Lens keeps to what the provider asked.

## D5 Price history of the positions
"What should I do?" links prices back from today, but the intervals end on the comparison date, so the history broke
off whenever that date was before today. One more read from the comparison date to today closes the gap.

## D6 Prices that end before the first trade
Nothing can be compared then. The returns run to the valuation date, as without a benchmark.

The job calls it today with the first fund lookup, after the benchmark prices. It moves before them, so the prices are
asked with the new key in the same run.
