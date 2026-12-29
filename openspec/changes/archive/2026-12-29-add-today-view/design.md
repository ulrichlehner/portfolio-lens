# Design

## D1 Scope: funds and shares, without cash
All figures of the view cover the same thing, so they add up: value - gain = money put in. The gain is the sum of the
instrument contributions (realized and unrealized gains plus dividends less fees and taxes), which Lens already defines.
Rejected: PP's whole-file figures. They include every cash account of the file, so a salary account would change the
return.

## D2 The last price day
The view closes on the holdings valuation date, not on the comparison date, which can be weeks older. The last price
day is the newest day on or before which PP's price dates cover at least half of the value: the largest day D such that
holdings with a price dated D or later make up half of it. The change runs from the end of D - 1 to the valuation date.
On a Sunday the view so shows Friday's change and says "Friday". A gold or crypto price from the weekend does not
switch it to a day on which nearly nothing traded. A holding whose own price is older than D shows no change, with the
date of its price.

## D3 Periods and percentages
One `performance/instruments` request per period, with the groups valuation, gains, income and expenses, which PP
answers without a daily series. Opening dates: D - 1, valuation date - 7 days, - 1 month, 31 December, - 1 year, the day
before the first trade. A period that would open before the first trade is left out, except "All".

Percent = gain / (opening value + money added in the period, when positive), where money added = closing value - opening
value - gain. Over "All" this is the gain on the money put in. When the divisor is not above zero, only the amount is
shown.

Since bought = value less FIFO cost of the shares held, before fees and taxes. The rows therefore add up to "Holdings
you still have", not to the gain overall. The card "Where the gain comes from" shows the bridge.

## D4 The return a year
The internal rate of return over dated flows: purchases with their costs, sales after their costs, dividends after tax,
and today's value. Purchases and sales come from `trades` with `taxesAndFees=included`; dividends from the income
per interval, dated with PP's last dividend day of the interval. What PP's fees and taxes exceed the costs in the
trades is spread over the dividends, so the flows add up to the gain of D1. Solved by bisection, days / 365.

No figure with trade warnings, below one year of history, or without a unique solution. The tile then says why.
It is checked against PP's own IRR for the same scope: at most 0.1 points apart on a real file, or the plan comes back
to the owner.

## D5 The value series
`holdings?date=` gives the value on a day. Days: every weekday of the last month, every Friday of the last year, every
month end before that, plus the valuation date. Money put in on a day is the sum of the flows of D4 up to it, so
dividends and sales lower it. A day PP cannot deliver is left out. A performance failure leaves the holdings, values and
prices visible and names what is missing.

## D6 Page
`Today.svelte` on the shared grid: headline and chart in the 5/7 split, three tiles, the bridge, the holdings. For a
week and a month the chart shows the value alone on a zoomed axis, because next to the money put in its line would look
flat. Each period's gain is laid out in one cell, so a switch moves nothing. On phones a holding is one block of three
short lines, without sideways scrolling. Long lists follow the "Long lists" requirement.

`#today` opens the view and is the default without a hash. The other views keep their addresses. Seven tabs do not fit
one row at 1280 px, so the row scrolls there with the buttons it has. "Today" is the first tab and always visible.

Data of an older schema version has no such figures: the page then opens "How am I doing?" and hides the tab.
Existing tokens only. Gains and losses carry a sign, not only a colour. Costs stay neutral.
