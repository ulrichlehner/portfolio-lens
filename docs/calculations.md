# How the numbers are calculated

## Today

"Today" counts every fund and share in the portfolio file, over all its securities accounts. Cash is left out, so a
deposit that stays in cash changes nothing. The figures close on the day of the newest holdings from PP, not on the
last day of the benchmark comparison.

- **Today, or the name of a day:** the gain since the day before the last price day. That is the newest day for which
  holdings worth at least half of the portfolio have a price. On a weekend the page says "Friday" instead of "Today".
  A holding with an older price shows the date of that price and no change.
- **Gain of a period:** the value at the end, minus the value at the start, minus the money you added, plus what you
  took out. Dividends count as a gain, fees and taxes you paid count against it.
- **Percent of a period:** the gain divided by the value at the start plus the money you added on balance.
- **Money you put in:** today's value minus the gain since your first trade. It is what you paid in for funds and
  shares, minus what sales and dividends paid out. When more came out than went in, there is no percentage.
- **Return a year:** the internal rate of return (IRR), the yearly interest rate at which your purchases, sales,
  dividends, fees and taxes, each on its day, grow to today's value. Lens calculates it, because PP's REST API gives
  it only for each holding or with cash. It is missing with less than a year of history, when PP reports
  incomplete trades, or when no single rate fits.
- **Where the gain comes from:** price gains of what you still hold, gains of what you sold, dividends, and fees and
  taxes. The four parts add up to the gain overall.
- **Since bought:** today's value minus what you paid for the shares you still hold. Dividends are not in it.

Taxes on gains you have not taken yet are not taken off.

## Comparison with the benchmark

The benchmark is a fund you could have bought instead. Without `LENS_BENCHMARK` it is the Vanguard
FTSE All-World UCITS ETF (USD) Accumulating, `IE00BK5BQT80`, a broad world equity ETF that
reinvests its dividends. Set `LENS_BENCHMARK` to another ISIN to compare with another ETF, or to
`none` to turn it off.

Lens asks: what if every euro that went into or came out of your holdings had gone into or come out
of the benchmark on the same day? It keeps one benchmark account per period that copies the cash
flows of your holdings:

- what each holding was worth at the start of the period goes in on that day,
- each purchase goes in with its amount, and each sale comes out with its amount,
- each dividend comes out on its day,
- each amount buys or sells benchmark units at the benchmark price of that day.

Amounts of the same day are netted first. If you take out more than the account holds, its balance
goes below zero and the figures stay defined. Your side is what your holdings earned, with the
taxes they paid added back. The benchmark side is what the account earned: its value at the end,
plus what came out, less what went in. Both are shown as returns on the same average capital, in
which each amount counts for the share of the period it stayed in. Purchases and sales are copied
without their fees, so the fees count against your side only.

Cash is not part of either side: a deposit that stays in a cash account changes nothing. A holding
is left out of both sides when PP reports incomplete trade data for it, when it has a short
position or a position type Lens does not know, when a purchase or sale has no value, when it has
no value at the start although it was held, or when a day with one of its cash flows has no
benchmark price. The page then names the compared share of your holdings, each weighed by the
larger of its value at the start and at the end, and how many holdings were left out for each
reason. The holdings that cost or helped the most, in the card and in the Performance view, are
compared lot by lot, so their figures need not add up to the card's.

Both sides use the same basis, following the practice of the investment industry (GIPS):

- **Before taxes**, after fees and fund costs, is the fair comparison of the investments. The
  Overview leads with this figure.
- **After taxes** is what you would keep if both sides were sold on the comparison date. The
  benchmark pays your tax rate on its gains. Your portfolio counts the taxes you actually paid
  plus the tax a sale today would cost, since the first trade; in a shorter period it is taxed at
  the rate on that period's gains, like the benchmark, and the page says which basis it uses.
  It is the second row of the card's table. Without a tax rate there is no comparison after taxes.
- The figures as PP shows them (time-weighted and money-weighted return, after taxes and fees) are
  named next to the comparison, so you can match them with PP.
- The time-weighted return before taxes, used for the returns per period against the benchmark and
  the growth chart, comes from short intervals: PP reports returns after the taxes you paid, so
  Lens adds the taxes of each interval back and links the intervals. The intervals end on the
  comparison date's day of each month (see below), on every 31 December and at every period's
  start.

Why before taxes leads: taxes depend on when you sell and on your own tax situation, not on how good
the investments are. Compared after taxes paid so far, whoever sold looks worse and whoever sits on
untaxed gains looks better. The comparison after taxes is therefore an estimate that settles both
sides on the same day, and in a period shorter than the whole history neither side's tax is one
anybody paid.

How this fits Austrian and German fund taxes:

- The yearly tax on an accumulating fund's deemed income (Austria: ausschüttungsgleiche Erträge,
  Germany: Vorabpauschale) is a tax you paid, so Lens adds it back before taxes like any other.
  Funds and shares are treated alike.
- In Austria that tax raises the fund's purchase cost, so over the whole holding the tax still comes
  to about the rate times the gain, only earlier. After taxes, Lens counts it against the tax of a
  sale today, and taxes the benchmark fund at your rate on all it earned.
- Losses offset gains within a period on both sides. Austria has no loss carry-forward for private
  investors; a loss lost that way shows only in the taxes you actually paid, since the first trade.
- Funds that do not report to the OeKB (Nichtmeldefonds) are taxed at a flat amount in Austria. Lens
  does not model that for the benchmark.
- One side is slightly favoured before taxes: withholding tax on the dividends of shares you hold
  directly is added back, while the benchmark fund's price has already lost the withholding tax on
  the dividends inside the fund. This is small, and it favours direct shares.
- From at least 36 monthly returns Lens reports tracking error, information ratio, beta and alpha,
  with a risk-free rate of zero. Beta shows how much of the difference comes from more or less
  market exposure, including cash the benchmark does not hold.
- From the same returns Lens says whether the excess, and separately alpha, is consistent with luck
  or distinguishable from it at the 95% level, and how many years telling it from zero takes: the
  years needed are (1.96 / ratio)², and a figure is distinguishable when they are at most the years
  measured. For the excess the ratio is the information ratio. For alpha it is alpha divided by the
  residual risk, the annualized spread of the monthly returns that the benchmark does not explain
  at the measured beta. An excess that comes only from holding more or less of the market, such as
  cash, can thus be distinguishable from luck while alpha is not. Without residual risk, when the
  portfolio moves exactly as a mix of the benchmark and cash, the page leaves the verdict on alpha
  out. The test treats the months as independent and leaves out the uncertainty of beta.
- From 5% upward the cash share of the portfolio is named next to the comparison.

For each interval Lens makes two requests to PP: one for the portfolio's return and one for the
dividends of each holding. A holding with one dividend in an interval has it taken out of the
account on its date; several dividends in one interval are taken out together on the interval's
last day, because PP reports only their sum and the date of the last one. That is about 26
requests per year of history, made only with a benchmark and only when the portfolio changed.

Benchmark prices come from Eulerpool and are converted to your currency with the provider's
exchange rates. Lens asks for the whole history once, from 2000, and then only for new days; how far
back it goes depends on the provider (for the default benchmark, 2 January 2020). A period that
opens earlier has no benchmark return. The benchmark is
measured by price only, so a distributing ETF would understate its return: use an accumulating ETF,
such as an MSCI ACWI or FTSE All-World accumulating ETF. The benchmark costs one to three provider
requests per day, counted against `LENS_REQUEST_BUDGET`.

Eulerpool has closing prices only, so during the day the newest benchmark price is usually from the
day before. Both sides must end on the same day, so the performance periods, and with them every
figure of the Overview card, the Performance view and the Strategy view, end on the comparison
date: the valuation date, or the newest benchmark price day when that is earlier. With gold, its
newest price day counts as well, unless it is more than 7 days behind the benchmark: gold is then
not compared. The benchmark counts however old its prices are, and its exchange rates count too: a
price without a rate from the 7 days before it is not used. The page says "Compared up to" with that
date; the new page says it once the date is more than 7 days back, with the day Lens asks the
provider again when it knows it. The holdings views and the open lots stay on the valuation date, because PP
reports the current value of an open lot only for that day. Once the next price arrives, the next
run recalculates up to it.

Since the first trade, the comparison in money starts on the comparison start: the first day with
benchmark prices, and with gold the first day with both, when that is after your first trade. A
position you held on that day counts with its value on that day, as if you had put that amount in
then, so the comparison covers all of your capital instead of leaving out what you bought earlier.
This costs one more request to PP. The page says "Compared from" with that date, and the Overview
titles the period with the range from that date to the comparison date. Your own figures
since the first trade (the time-weighted and money-weighted return, the value bridge and the
contributions) still cover the whole history. After taxes, a comparison from the comparison start
uses the basis of a shorter period, because some of the taxes you paid belong to earlier years; the
Strategy view then estimates the extra taxes per year on that basis and leaves out the step from
before to after taxes.
The holdings that cost or helped the most are compared from the comparison start too, like the gap.

## Bets against the benchmark

The bets card in the Strategy view is shown only with a benchmark. It splits your instruments into
core and bets. Core is a fund with at least half of its weight in common with the benchmark's
holdings, and the benchmark fund itself. Every other instrument is a bet, also a fund whose holdings
Lens could not read. `LENS_CORE` replaces this measure with your own list, and `LENS_BETS` joins
instruments into named groups. The benchmark's holdings are requested like a held fund's, kept in the
same cache and counted in the same request budget.

For each row, the excess is what its instruments earned before taxes, less what the same money would
have earned in the benchmark, bought and sold on the same days. The rows add up to the money
difference of the Overview since its comparison start. The excess per year divides it by the row's
average capital and the years it was held; a row held for less than a year shows none. The verdict compares the monthly returns of the row with
the benchmark's over the months the row was held throughout, at the 95% level. It needs at least 36
months; below that the row shows how many years it would need. Instruments with incomplete trade data
are left out, as in the Overview, and the card names how many.

## How large a gap is

A gap of a fraction of a percentage point a year is within what chance alone produces for a
portfolio that moves like the benchmark. Lens therefore gives the gap between your portfolio and the
benchmark a level, measured in usual swings.

The usual swing of a period is the tracking error times the square root of the period's length in
years. With a tracking error of 2.00% it is 2.00 pp over one year and 4.00 pp over four years. The
tracking error is the one of the monthly returns since the comparison start, so one figure serves
every period; a tracking error per period would rest on too few months. About two of three such
periods end within one usual swing of the benchmark by chance alone.

The level comes from the size of the gap before taxes, in percentage points, against the usual swing:

| Gap | Level | Words |
| :-- | :-- | :-- |
| Up to 1 usual swing | About level | About level with the benchmark |
| Up to 1.96 usual swings | Within the usual swings | Behind (or ahead of) the benchmark, within the usual swings |
| More | Clear | Clearly behind (or ahead of) the benchmark |

A gap of exactly one or 1.96 usual swings belongs to the lower level. The comparison after taxes
carries the level of the comparison before taxes.

The level is a reading aid, not a test. The gap is the card's difference in percentage points, a
return on the same average capital, while the tracking error comes from time-weighted returns. The
two differ little. The Strategy view keeps its separate test against luck (see above).

The Overview card, the excess figure of the Performance view and the verdict of the Strategy view
show the same level for the same period. The card turns red or green only at the clear level, and a
small scale under the verdict shows the ranges of one usual swing and of 1.96 usual swings on both
sides of the benchmark and where your portfolio stands, up to three usual swings. Without a
tracking error, which needs 36 monthly returns, there is no level and no scale: the card stays plain
and says that the history is too short to judge the size of the gap. The comparison with gold has
no level.

## Risk budget

The risk budget card in the Strategy view covers the period since the first trade, from the
comparison start, and is shown only with a benchmark. Each row shows your portfolio, the benchmark
and your limit. A value above your limit, compared after rounding to two decimals of a percent, is
marked "above your limit"; a limit you did not set shows "not set". Lens only reports against the
limits: no signal, no field in `status.json` and no exit status depends on them.

- Largest drop: the largest fall from a previous high of the growth before taxes, measured for both
  sides on the same month ends that the growth chart uses. A drop within a month can be deeper.
- Tracking error: the figure from the comparison above, which needs at least 36 monthly returns;
  the benchmark's is 0%.
- Largest single company: for the portfolio, the company with the largest share in the
  look-through, labelled approximate, because funds without a composition are missing and listings
  that GLEIF does not link to their company count separately. For the benchmark, the largest
  weight in the benchmark fund's own composition, with its name.

The benchmark's composition costs one Eulerpool request at most every 30 days, counted against
`LENS_REQUEST_BUDGET`, and only with the local storage confirmation. Its constituents are not
looked up, and it does not enter the look-through, exposures or signals. Only the name and weight
of its largest constituent are kept, or that no usable composition was available.

## Comparison with gold

Gold is a second, very different yardstick. Without `LENS_GOLD` Lens prices it with Xetra-Gold,
`DE000A0S9GB0`, a physically backed gold product traded in euros. The comparison works exactly
like the benchmark's: the same purchases, sales and dividends copied into one gold account at the
gold price of each day, from the same start. The line below the card's table compares before taxes,
like the verdict. Tax rules that treat gold differently, such as the German exemption after
one year, are not applied. Gold appears only in the card on the Overview and in the Strategy view,
as one line below the table and in the chart; the card's colour follows the benchmark. Gold prices
are cached in their own file and cost one to three more provider requests per day. When gold
prices cover another share of your holdings than the benchmark's, the line says how much it
compares.

## The growth chart

The chart shows what 100 at the start of the period became in your portfolio, the benchmark and
gold, with one point per interval (see above). It is time-weighted and before taxes: your line is
PP's return with the taxes added back, the others are price returns. The table beside it copies the
cash flows of your holdings into the benchmark, so the end values can differ from the table,
because purchases, sales and dividends count in the table but not in the chart, and cash counts in
the chart but not in the table. A period that opens before the first
benchmark price starts at the first date with one. The values are listed below the chart.

## The gap per stretch

"When the gap opened" in the preview of the new page splits a period into calendar quarters when it
is a year or shorter, and into calendar years otherwise; the first and last stretch are cut to the
period. For each stretch Lens asks Portfolio Performance for the performance between its dates and
runs the same money comparison as for the whole period, starting from what you held at the start of
the stretch. Each bar is what your holdings earned before taxes in that stretch, less what the same
money would have earned in the benchmark, bought and sold on the same days.

The bars need not add up to the gap of the whole period: in the whole period a gap made early keeps
growing or shrinking with the market, while each stretch starts again from zero. The chart says so
when the sum is more than 5% away. A stretch Portfolio Performance cannot answer is left out, and the
other bars of its period are marked as rough; so is a stretch whose comparison misses part of the
money.

## Your mix or one fund

"Is my approach worth it?" in the preview of the new page compares your mix with holding the benchmark
fund alone, always since the first trade (from the comparison start when it is later). The headline is
the money comparison of that period, the same as "How am I doing?" shows for it. The years are the
complete calendar years of the Strategy view, before taxes.

The deepest drop is the largest fall from a high in the growth chart's monthly values since the first
trade, for your portfolio and the benchmark alike. A fall and recovery within one month does not count.

The fund fees a year are each held fund's running costs (TER) times its value today, added up; shares
you hold directly cost nothing. The benchmark side is the benchmark's running costs times the same
securities value. A fund whose running costs are unknown is left out and named.

Long lists on the new page, "Every holding" in "What drove it?" and "Your bets", show their first ten rows in the
chosen order when they have more than twelve; a button shows the rest. Sorted by "Biggest effect", "Every
holding" picks the ten with the largest effect in either direction, so the ones that cost the most stay in view.

## Try a trade

"Try it" in the preview of the new page works out a trade in the page itself and sends nothing. You pick a
holding, sell part or all of it or buy more, and an amount.

- Everything held through the holding grows or shrinks with it: selling a quarter of a fund shrinks each
  company inside it by a quarter, selling a share you hold directly shrinks that company. The money from a sale
  leaves what you own. Shares are worked out again over the new total, so the biggest company or line of
  business can change.
- The fund fees a year are each fund's running costs (TER) times its value, before and after the trade. Funds
  with unknown running costs are named.
- The tax of a sale is an estimate. The sale closes your oldest purchases first, the last one in part, at their
  value today. The gain is that value less what you paid; the tax is the gain at your tax rate, never below zero.
  The page says whether the rate is set (`LENS_TAX_RATE`) or inferred, and names the losses in other holdings
  that could offset the gain. Personal circumstances are not modelled: church tax, allowances and loss pots in Germany, the option for the
  income tax rate in Austria.
- For a fund, one line adds what switching all of it to the benchmark fund would cost in tax now, the
  difference in fees, and the break-even over 10 years of the Strategy view.

## What should I do?

"What should I do?" on the new page turns your own plan into trades. Lens proposes a buy or a sell only when a
rule of your plan asks for it, and every step names that rule and what Lens measured. It never proposes a security
you neither hold nor named, and never says that now is a good or bad time to buy. Everything is worked out in the
page; your plans stay in your browser and can be saved to a file. Nothing is sent.

**Your plan** is a tree of groups, as deep as you like. Each group has a target share of the group above it with a
band (±5 points unless you change it), or only a maximum share of all your money, or neither. A holding can have a
maximum and exit rules. A core-satellite plan, for example: Base 80% ± 5 with World 80% and Emerging markets 20%
inside it, and Satellite 20% ± 5 with your bets inside it. Without a saved plan, the first plan is your core and
your bets as the Strategy view sorts them, at today's shares, so nothing is due until you change something. You can
keep several plans and compare them side by side. A holding that no group names is listed as not in your plan and
gets no step.

**The rules**, in this order, each on the result of the ones before:

1. Exit rules of your bets (below) that fire today sell.
2. Limits: when the largest company through all funds and directly, or the largest line of business, is above your
   limit (5% and 25% unless you change them), Lens sells from the holding where it weighs most, a direct holding
   first, until it is back at the limit.
3. Maximums of groups and holdings: Lens sells down to the maximum, from every holding inside in proportion to its
   value.
4. Bands, from the top down: when a group leaves its band, Lens brings it back to its target, not to the band edge,
   and moves money only between that group and its neighbours. With new money first (on unless you turn it off),
   Lens first checks whether your cash and your monthly amount over the next 12 months can close the gap by buying
   alone; then the money goes there and nothing is sold.
5. Small positions below the smallest share you keep (0.5%) are sold, when the tax of the sale stays under €50.

The money from a sale stays in the nearest group above that holds something else, so the mix of the other levels
does not change. A purchase goes into the group's largest holding, or by the targets of the groups inside. Steps are
added up per holding, so a holding is never bought and sold in one list; moves below 0.1% of your money are left
out. When nothing is due, the view names the band edge that is nearest.

**Exit rules for bets.** A bet is every holding the Strategy view does not count as core, and every holding you
gave an exit rule. The rules:

- a trailing stop: sell when the price falls a share below its highest price since your first open purchase;
- a stop loss: sell when the price is a share below the average price you paid for the open purchases;
- take profit: sell a part when the price is a share above that average price;
- a time limit: after a number of months since your first open purchase, sell if the holding is behind the
  benchmark since your first trade.

For each rule the view gives the order to keep at your broker: the stop price, or a limit sell order with the
number of shares, and says when the stop rose since you last opened the view. Lens never trades and runs only now
and then, so only the order at your broker sells between runs. The highest price comes from the holding's price
at the end of each month, linked back from today's price with Portfolio Performance's time-weighted returns, and
from the price each run sees; Lens keeps the highest one in `highs.json` in its cache directory.

**What a rule would have done** replays each rule on the month-end prices since your first open purchase: the day
it would have sold, the price, and what selling then gives against holding until today, for today's shares. It is
hindsight, and the view says so: it misses moves within a month, and a rule picked because it would have worked
on one past curve may not work on the next. Beside it, the usual size of a monthly move, and how often a stop that
far below the high was hit at month ends, and how often the price came back above the old high after that.

**A bet without a rule** shows three choices side by side with their figures: hold (no tax now), sell now (the gain
or loss it realizes, the tax, and for a loss the gains you realized this year that it could offset and the tax that
saves), and move it into your core. Lens asks you to pick a rule and does not choose between them.

**The order list** shows each step and each standing order: ISIN, buy or sell, amount, about how many shares at the
last price (rounded down; funds take amounts), and for a step a suggested limit 1% beyond the last price. Copy it,
print it or download it as CSV, and type the orders into your broker. It holds no account number.

The tax is the estimate of "Try a trade": oldest purchases first, at your rate. Lens does not model wash-sale or
similar rules; check your country's rules before you sell to realize a loss.

## Colours

A figure whose sign is good or bad for you, such as a difference to the benchmark or gold, an
excess, a contribution, a gain or the return of a holding, is green when it is up and red when it
is down; the sign stays in the text. Where your return stands next to the benchmark's, only the
difference is coloured. A gap to the benchmark that is about level (see [How large a gap is](#how-large-a-gap-is))
keeps its sign and the normal text colour. Values, shares, costs, fees, taxes, rates and risk measures keep the normal
text colour. Tables with more than five rows shade every other row.

## Look-through

Lens multiplies the value of each fund you hold by the weight of each company in that fund and adds
everything up with your direct holdings.

Share classes and depositary receipts of one company, such as Alphabet's class A and class C
shares, count as one company when GLEIF links their ISINs to the same legal entity (LEI). The
merged company takes the name of its largest listing, its row names the other listings, and it
counts as one company in the Breakdown, the fund overlaps, the signals and the risk budget. Lens
asks GLEIF for the 500 largest companies by value, one request per ISIN at about one per second,
so the first pass spreads over several runs; answers are kept for 30 days. A listing without a
GLEIF record, a company below the 500 largest, or `LENS_REGISTER_LOOKUP=false` leaves the
listings apart, and a merge appears once GLEIF has answered.

Some funds report holdings that add up to slightly more than 100%, balanced by negative cash and
currency rows without a security identifier. Lens uses such a composition with its real weights
when these rows net to at most -10% of the fund, and shows the net as "Net cash of funds". A larger
negative net likely means leverage, and the fund stays unresolved.

The first fill needs about two Eulerpool requests per company (profile and revenue regions) plus a
few per fund: about 8,000 of the default 20,000 daily units for 4,000 companies. Each run stops
provider work after `LENS_RUN_TIMEOUT`, so a first fill spreads over several runs; funds are filled
largest first, and nothing resolved in an earlier run is lost. Fund compositions are refreshed at
most once a day, fund running costs (TER) at most every 30 days. `status.json` and the page show
the units used.

Grouping by market classification (developed, emerging) is not available yet.

## Signals

Signals are measurements against fixed rules. They are not recommendations and do not rate any
position. The thresholds cannot be configured.

| Kind | Rule | Threshold |
| :--- | :--- | :--- |
| `behind-benchmark` | excess return before taxes over the benchmark is below zero in the holding windows of the periods 1 year, 3 years and since the first trade; identical windows count once | 2 windows |
| `behind-portfolio` | time-weighted return is below the portfolio's, both before taxes, in the periods 1 year, 3 years and since the first trade that the instrument was held for the whole period | 2 periods |
| `return-for-risk` | over the longest period held for the whole period, the return is lower and the maximum drawdown larger than the benchmark's | period of at least 1 year |
| `fund-duplication` | overlap of two decomposed funds | 50 % |
| `held-via-funds` | a company held directly whose exposure through funds is at least this share of the portfolio's look-through total | 1 % |
| `small-position` | value of a held instrument as a share of the securities value on the valuation date | below 0.5 % |
| `lot-at-loss` | return of an open lot since purchase, as reported by Portfolio Performance | -10 % or lower |
| `costs-vs-result` | fees and taxes as a share of the gross result over 1 year (money contribution plus fees and taxes), when that result is positive | 25 % |

- Holdings and open lots held under 30 days, and instruments with trade warnings from PP, fire no
  signal that depends on their performance or lots. The Signals view says how many were left out
  and why.
- A kind whose input is missing is listed as not evaluated with the reason, for example no
  benchmark prices, fewer than two decomposed funds, or no look-through.
- `costs-vs-result` covers transaction fees and taxes only, because fund running costs are not
  available. The signal says so.
- Signals use data the run has already read and send no additional requests.
