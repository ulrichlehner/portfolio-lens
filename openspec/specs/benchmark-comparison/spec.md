# benchmark-comparison Specification

## Purpose

Compares the portfolio, each instrument and each open lot with a broad market benchmark whose prices come from
the provider, independent of what the portfolio holds.

## Requirements

### Requirement: Benchmark setting
Lens SHALL read the benchmark from the setting `LENS_BENCHMARK` as an ISIN. Without the setting, Lens SHALL use the
default benchmark `IE00BK5BQT80`. The value `none`, in any letter case, SHALL turn the benchmark off: no benchmark
SHALL be used and no benchmark request SHALL be made. Any other value that is not a well-formed ISIN SHALL be a
configuration error naming the setting.

#### Scenario: No benchmark configured
- **WHEN** `LENS_BENCHMARK` is not set, and the provider key and the local storage confirmation are set
- **THEN** the run compares the portfolio with the default benchmark `IE00BK5BQT80`.

#### Scenario: Benchmark turned off
- **WHEN** `LENS_BENCHMARK` is `none`
- **THEN** the run makes no benchmark request and the page states that a benchmark can be set with `LENS_BENCHMARK`.

#### Scenario: Malformed ISIN
- **WHEN** `LENS_BENCHMARK` is `ACWI`
- **THEN** the run stops with a configuration error naming `LENS_BENCHMARK`.

### Requirement: Provider conditions for benchmark prices
Benchmark prices SHALL be requested only with a configured provider key and the local storage confirmation set
to `true`, SHALL count against the request budget, and SHALL be deleted with the other provider data when the
confirmation is turned off. A request SHALL contain only the benchmark identifier and dates.

#### Scenario: Confirmation off
- **WHEN** a benchmark and a key are configured and the local storage confirmation is off
- **THEN** no benchmark request is made, cached benchmark prices are deleted and the page states that the benchmark needs the confirmation.

### Requirement: Benchmark price cache
Lens SHALL keep the benchmark's daily prices, exchange rates and name in the cache directory and SHALL request only
the most recent days not yet cached, at most once per calendar day. A full request SHALL ask for the history from
2000-01-01 on, so that it covers what the provider has. A change of the benchmark ISIN or of the reporting currency
SHALL discard the cached series. A cache without a name SHALL stay usable.

#### Scenario: Second run on the same day
- **WHEN** a run already fetched the benchmark prices today
- **THEN** the next run that day makes no benchmark request and uses the cache.

#### Scenario: Benchmark changed
- **WHEN** `LENS_BENCHMARK` changes to another ISIN
- **THEN** the cached series of the previous ISIN is discarded and the full history of the new one is requested.

#### Scenario: Cache of the previous release
- **WHEN** the cache was written by a release that kept no name
- **THEN** its prices are used, the next update requests the profile once, and the name is stored with the prices.

#### Scenario: Whole history requested
- **WHEN** the provider's history of the benchmark starts on 2020-01-02
- **THEN** the full request asks for prices from 2000-01-01, and the first cached price is from 2020-01-02.

### Requirement: Prices in the reporting currency
Benchmark returns SHALL be computed from prices in the reporting currency. When the provider's prices are in
another currency, they SHALL be converted with the provider's daily exchange rate of the same day. When the
price currency cannot be determined, the benchmark SHALL be reported as unavailable with that reason.

#### Scenario: Unknown price currency
- **WHEN** the provider does not state the currency of the benchmark prices
- **THEN** no benchmark return is shown and the page and status file give the unknown currency as the reason.

### Requirement: Benchmark return for a window
The benchmark return between two dates SHALL be the ratio of the last price on or before the closing date to the
last price on or before the opening date, less one. When no price exists on or before the opening date, or the
last price is more than 7 days older than the date it stands for, the return SHALL be undefined.

#### Scenario: Weekend opening date
- **WHEN** the opening date is a Sunday and the last price before it is from Friday
- **THEN** the Friday price is used.

#### Scenario: Window before the price history
- **WHEN** a window opens before the first available benchmark price
- **THEN** the benchmark return for that window is undefined and shown as not available.

### Requirement: Portfolio against the benchmark
For each available period Lens SHALL compare the portfolio's time-weighted return before taxes with the benchmark
return over the same period, report the difference in percentage points and name the basis as before taxes and
after fees. PP's time-weighted return after taxes SHALL NOT be compared with the benchmark.

#### Scenario: Portfolio ahead
- **WHEN** the portfolio's 1-year return before taxes is 9.0 %, its return after taxes 8.2 % and the benchmark's 7.5 %
- **THEN** the 1-year excess is +1.5 percentage points before taxes.

### Requirement: Instrument against the benchmark
For each instrument and period Lens SHALL report the benchmark return over the instrument's holding window, the
excess return before taxes as PP's instrument return less that benchmark return, and the money excess before taxes:
the contribution with its taxes added back, less what the same capital earned in the benchmark over the same lot
windows. PP calculates the instrument return without taxes, so Lens SHALL NOT add taxes to it.

#### Scenario: Position bought during the period
- **WHEN** an instrument was bought on 2026-02-10 and the period is year to date
- **THEN** its benchmark return is taken from 2026-02-09 to the closing date, not from the start of the year.

#### Scenario: Excess before taxes
- **WHEN** PP reports an instrument's time-weighted return of +6.0% in a period in which it paid taxes of 40, and the benchmark returned +9.0% over its holding window
- **THEN** its excess return is -3.0 percentage points.

#### Scenario: Money excess
- **WHEN** a position's money contribution is 300 after taxes of 40, and the same capital in the benchmark over the same lot windows would have earned 450
- **THEN** its money excess before taxes is -110.

### Requirement: Open lots against the benchmark
For each open lot Lens SHALL compare the lot's result since its purchase with the same entry amount invested in
the benchmark on the purchase day. Lots held for less than 30 days SHALL be marked as short holdings.

#### Scenario: Lot behind the benchmark
- **WHEN** an open lot was bought for 1,000, is worth 1,140 and the benchmark rose 31 % since the purchase day
- **THEN** the lot shows +14 % against +31 % and a difference of -170 in money.

### Requirement: Total return caveat
The page SHALL state that the benchmark is measured by price only, so a distributing ETF understates its return,
and that an accumulating ETF is recommended.

#### Scenario: Benchmark shown
- **WHEN** a benchmark return is shown
- **THEN** the explanation of the benchmark states the price-only measurement and the recommendation.

### Requirement: Benchmark failures do not fail the run
A failed, refused or budget-blocked benchmark request SHALL NOT fail the run. The page SHALL be written with the
cached prices if they cover the periods, otherwise without benchmark figures, and the reason SHALL be shown.

#### Scenario: Provider unreachable
- **WHEN** the benchmark request fails and cached prices end three days ago
- **THEN** the page uses the cached prices, names the date of the last benchmark price and the run succeeds.

### Requirement: Portfolio against the benchmark before taxes
For each period with benchmark prices Lens SHALL mirror the compared instruments' cash flows into one benchmark
account: positions held at the opening enter at their value then, each buy adds its amount, each sale and dividend
takes it out, at the benchmark price of the day. Lens SHALL report the portfolio's earnings before taxes and after fees
less the account's earnings, both as returns on the same average capital, and the compared share. Cash SHALL NOT count.

#### Scenario: Behind before taxes
- **WHEN** the compared instruments were worth 70,000 at the opening, had no buys or sales, earned 6,000 after taxes of 900, and the benchmark account would have earned 7,400
- **THEN** the portfolio is behind by 500 before taxes, with +9.86% against +10.57% on the same money.

#### Scenario: Instrument with a lot that cannot be compared
- **WHEN** one instrument has a purchase in the period without a value
- **THEN** that instrument counts on neither side, and the compared share is below 100%.

#### Scenario: Sale reinvested
- **WHEN** a share is bought for 10,000 at a benchmark price of 100, later sold for 15,000 and a fund bought for 15,000 on the same day at a benchmark price of 120, and the fund is worth 15,000 at the closing price of 132
- **THEN** the benchmark account is worth 13,200, the portfolio earned 5,000 and the benchmark 3,200, and the portfolio is ahead by 1,800.

#### Scenario: Holding the benchmark fund
- **WHEN** the portfolio buys the benchmark fund itself at the closing price of the purchase day, without fees
- **THEN** both sides earn the same and the difference is zero.

#### Scenario: Dividend taken out
- **WHEN** a share bought for 10,000 at a benchmark price of 100 pays a dividend of 200 on a day the benchmark is at 110 and is worth 10,500 at the closing price of 121
- **THEN** the portfolio earned 700, the account pays out 200 on the dividend day and earned 2,080, and the portfolio is behind by 1,380.

#### Scenario: Sale above the account
- **WHEN** a share bought for 1,000 at a benchmark price of 100 is sold for 3,000 at a price of 100, and the closing price is 110
- **THEN** the account stands at -2,200, the benchmark earned -200, the portfolio is ahead by 2,200, and the figures stay defined.

#### Scenario: Average capital
- **WHEN** positions worth 10,000 at the opening of a one-year period are joined by a buy of 10,000 in its exact middle, and the portfolio earned 1,500
- **THEN** the average capital is 15,000 and the portfolio's return is +10.00%.

#### Scenario: Deposit kept in cash
- **WHEN** a deposit stays in a cash account for the whole period
- **THEN** neither side of the comparison changes.

#### Scenario: Lot bought before the benchmark history
- **WHEN** a fund was bought in 2018, the comparison start is 2020-01-02, and the fund is still held
- **THEN** the fund enters the benchmark account with its value on 2020-01-02, and the compared share stays at 100%.

### Requirement: Portfolio against the benchmark after taxes
For each period with a comparison before taxes and a tax rate, Lens SHALL compare both sides as if sold on the
valuation date. The portfolio's net is its earnings before taxes less the taxes paid and less the tax a sale today
would cost: per instrument the rate times its positive unrealized gains, less taxes it already paid beyond its
realized gains and dividends. The benchmark's net is its earnings less the rate times its positive earnings.

#### Scenario: Behind after taxes
- **WHEN** the compared instruments earned 6,900 before taxes on 70,000, paid taxes of 900 on realized gains and dividends of 3,600 and hold unrealized gains of 3,000, the benchmark would have earned 7,400, and the rate is 25%
- **THEN** the portfolio nets 5,250 (+7.50%), the benchmark nets 5,550 (+7.93%), and the portfolio is behind by 300 after taxes.

#### Scenario: Fund tax paid in advance
- **WHEN** an accumulating fund paid 150 of tax on deemed income without a sale or dividend and holds unrealized gains of 1,000 at a rate of 27.5%
- **THEN** a sale today costs 125 more, not 275, because 150 was paid in advance.

#### Scenario: Benchmark at a loss
- **WHEN** the benchmark would have lost 200 on the same money
- **THEN** no tax is deducted from its side, and its net is -200.

### Requirement: Taxes in a shorter period
In a period shorter than the whole history, taxes paid in it can belong to gains of earlier years. There the
portfolio SHALL be taxed like the benchmark, at the rate on its positive earnings of the period, losses offsetting
gains: realized gains, dividends and unrealized gains. The actual taxes paid SHALL count only for the period since the first
trade. The page SHALL say which basis a period uses.

#### Scenario: Sale of an old gain
- **WHEN** in the 1-year period a fund bought years ago is sold and pays tax on its whole gain, but earned 500 in the period, at a rate of 27.5%
- **THEN** the 1-year comparison taxes that fund with 137.50, and the period since the first trade counts the tax actually paid.

### Requirement: Tax rate
Lens SHALL infer the rate of the tax on investment income from the bookings since the first trade: the median,
over the instruments with taxes and with realized gains or dividends, of their taxes divided by those. Within two
percentage points of a known flat rate it SHALL use that rate and name it; else the median, at most 50%. Other
personal taxes SHALL NOT be modelled. `LENS_TAX_RATE` SHALL override the rate. Without a rate the comparison
after taxes SHALL NOT be shown.

#### Scenario: Rate from the bookings
- **WHEN** three instruments paid 27.5%, 29% and 13% of their realized gains and dividends in tax, a fund paid tax without any, and no rate is set
- **THEN** the median is 27.5%, the rate is the Austrian capital gains tax of 27.5%, and the page names it and says it was matched from the bookings.

#### Scenario: Rate set
- **WHEN** `LENS_TAX_RATE` is `18.5`
- **THEN** the rate is 18.5% and the page says it is set.

#### Scenario: No rate
- **WHEN** no tax was paid on positive gains and no rate is set
- **THEN** the lead card compares before taxes and says that a rate can be set with `LENS_TAX_RATE`.

### Requirement: Benchmark name
Lens SHALL name the benchmark on the page with the name from the provider's profile response, which it requests
for the price currency on every full refetch, followed by its ISIN. Without a name it SHALL show the ISIN. Reading
the name SHALL NOT add a provider request, except one profile request a day at most while the cache holds no name.

#### Scenario: Name available
- **WHEN** the profile response of the benchmark ISIN contains a name
- **THEN** the Overview lead card and the Performance benchmark figure show that name and the ISIN.

#### Scenario: No name
- **WHEN** the profile response contains no name
- **THEN** the page names the benchmark by its ISIN, as before.

#### Scenario: Name asked again
- **WHEN** the cache holds an empty name that was asked yesterday and the profile now contains a name
- **THEN** the run asks the profile once, stores the name and the page shows it; a second run on the same day asks no profile.

### Requirement: Monthly returns before taxes
With benchmark prices, Lens SHALL read the portfolio's performance from PP for intervals from the first trade to
the valuation date, bounded by the valuation date's day of each month, every 31 December and every period opening.
An interval's return before taxes SHALL be its time-weighted return plus its taxes divided by its average capital,
the opening value plus half the net deposits. A period, a calendar year and a month SHALL link their intervals.

#### Scenario: Taxes added back
- **WHEN** a monthly interval has a time-weighted return of +1.0%, taxes of 50, an opening value of 10,000 and no deposits
- **THEN** its return before taxes is +1.5%.

#### Scenario: Linked period
- **WHEN** a period consists of two intervals with returns before taxes of +1.5% and -0.5%
- **THEN** the period's return before taxes is +0.99%.

#### Scenario: No benchmark
- **WHEN** no benchmark prices are available
- **THEN** Lens makes no monthly requests.

### Requirement: Risk-adjusted comparison
From at least 36 monthly intervals with a benchmark return, Lens SHALL report the annualized mean of the monthly
excess before taxes, the tracking error (standard deviation times the square root of 12), the information ratio,
beta (covariance with the benchmark divided by its variance), annualized alpha with a risk-free rate of zero, and
the years needed to tell the mean from zero at the 95% level, (1.96 / information ratio) squared.

#### Scenario: Excess from more market risk
- **WHEN** every monthly return before taxes is 1.2 times the benchmark's and the benchmark rose
- **THEN** beta is 1.20, alpha is 0.00%, and the page says the excess matches the higher market exposure.

#### Scenario: Short history
- **WHEN** fewer than 36 monthly intervals have a benchmark return
- **THEN** no risk-adjusted figure is shown, and the page says the history is too short.

### Requirement: Excess before and after taxes
When the comparison since the first trade starts at the first trade and a tax rate is known, Lens SHALL show the
step from the money excess before taxes to the one after taxes: the taxes the portfolio paid, the tax a sale today
would add for the portfolio and the tax the benchmark would owe at a sale today. Their difference SHALL be named as
the portfolio's extra taxes, negative when the portfolio owes less.

#### Scenario: Benchmark gains from taxes
- **WHEN** the portfolio is behind by 500 before taxes, paid 900 in taxes, a sale today adds 750, and the benchmark would owe 1,850
- **THEN** the extra taxes are -200 and the portfolio is behind by 300 after taxes.

#### Scenario: Comparison start after the first trade
- **WHEN** the comparison since the first trade opens on 2020-01-02 and the first trade was in 2018
- **THEN** the after-tax comparison uses the basis of a shorter period, the page names that basis, and the step from taxes paid is not shown.

### Requirement: Benchmark fit
Every period comparison SHALL show the cash share of the portfolio when it is at least 5% of the value, because the
benchmark holds none.

#### Scenario: Cash held
- **WHEN** 8% of the portfolio value is cash at the valuation date
- **THEN** the comparison names a cash share of 8%.

### Requirement: Portfolio read up to the comparison date
Lens SHALL read the portfolio's returns from PP for periods and intervals that close on the comparison date, so that
no portfolio return compared with a yardstick includes a day the yardstick does not.

#### Scenario: Requests close on the comparison date
- **WHEN** the comparison date is 2026-12-02 and the valuation date 2026-12-03
- **THEN** every performance request to PP for periods and monthly intervals closes on 2026-12-02 or earlier.

### Requirement: Comparison date
Lens SHALL end the portfolio and every yardstick it is compared with on the same day, the comparison date: the
earliest of the holdings valuation date, the newest day with a benchmark price in the reporting currency and, when
gold is compared, the newest such day of gold. The benchmark SHALL count however old its newest price is. Gold whose
newest price is more than 7 days before the benchmark's SHALL NOT count and SHALL NOT be compared.

#### Scenario: Run during the day
- **WHEN** a run on 2026-12-03 finds the newest benchmark and gold prices on 2026-12-02
- **THEN** the portfolio, the benchmark and gold are all compared up to 2026-12-02, and the portfolio's move on 2026-12-03 is not part of any comparison.

#### Scenario: Prices of the run day available
- **WHEN** the newest benchmark and gold prices are from the valuation date
- **THEN** the comparison date is the valuation date.

#### Scenario: No benchmark prices
- **WHEN** no benchmark is configured or it has no prices
- **THEN** the comparison date is the valuation date.

#### Scenario: Weekend run
- **WHEN** the valuation date is a Sunday and the newest benchmark price is from the Friday before
- **THEN** the comparison date is that Friday.

#### Scenario: Gold behind the benchmark
- **WHEN** the newest benchmark price is from 2026-12-02 and the newest gold price from 2026-12-01
- **THEN** the comparison date is 2026-12-01 for the benchmark and for gold.

#### Scenario: Stale gold does not hold the date back
- **WHEN** the newest benchmark price is from 2026-12-02 and the newest gold price is from 2026-11-23
- **THEN** the comparison date is 2026-12-02 and gold is not compared.

#### Scenario: Open lots
- **WHEN** the comparison date is earlier than the valuation date
- **THEN** open lots are still compared up to the valuation date, because PP reports their current value only for that date.

#### Scenario: Benchmark prices stopped
- **WHEN** the valuation date is 2026-12-22 and the newest benchmark and gold prices are from 2026-12-11
- **THEN** every available period closes on 2026-12-11 and is compared with the benchmark and gold.

#### Scenario: Exchange rates stopped
- **WHEN** the benchmark has prices up to 2026-12-21 and the exchange rates for them end on 2026-12-01
- **THEN** the comparison date is the newest price day that is at most 7 days after 2026-12-01.

### Requirement: Comparison start
Since the first trade, Lens SHALL open every comparison with a yardstick on the comparison start: the latest of the
first trade and the first price day of the benchmark and, when gold is compared, of gold. Positions held on the
comparison start SHALL enter with their value on that day. The portfolio's own figures SHALL stay since the first
trade. When the comparison start is after the first trade, the page SHALL name it and the reason.

#### Scenario: Trades before the benchmark history
- **WHEN** the first trade is on 2018-01-05 and the first benchmark and gold prices are from 2020-01-02
- **THEN** the portfolio, the benchmark and gold are compared from 2020-01-02, a fund bought in 2018 enters with its value on that day, and the page says the comparison starts on the first day with benchmark prices.

#### Scenario: Own figures unchanged
- **WHEN** the comparison start is later than the first trade
- **THEN** the time-weighted return, the IRR and the contributions since the first trade still cover the whole history.

#### Scenario: Trades within the history
- **WHEN** the first trade is on 2021-03-01 and the benchmark history starts on 2020-01-02
- **THEN** the comparison start is the first trade and the page names no other start.

#### Scenario: Gold history shorter
- **WHEN** the benchmark history starts on 2020-01-02 and the gold history on 2021-06-01
- **THEN** the portfolio, the benchmark and gold are compared from 2021-06-01.

### Requirement: Dated dividends
With benchmark prices, Lens SHALL read each instrument's dividends for every monthly interval of the monthly returns,
with one request per interval for income only. A single dividend in an interval SHALL leave the benchmark account on
its date, several on the interval's closing date. Without benchmark prices Lens SHALL make no such request.

#### Scenario: One dividend in a month
- **WHEN** an instrument received one dividend of 120 in an interval, last on 2026-03-14
- **THEN** 120 leaves the benchmark account at the benchmark price of 2026-03-14.

#### Scenario: Several dividends in a month
- **WHEN** an instrument received two dividends in an interval closing on 2026-04-20
- **THEN** their sum leaves the benchmark account at the benchmark price of 2026-04-20.

#### Scenario: No benchmark
- **WHEN** no benchmark prices are available
- **THEN** Lens makes no dividend requests.

### Requirement: Instruments left out of the money comparison
An instrument with a trade warning from PP, a short or unknown position, a missing value, or a cash flow without a
benchmark price SHALL be left out of both sides. The compared share SHALL weigh every instrument of the period by the
larger of its opening and closing value. Below 100% the page SHALL state the share and how many instruments were left
out for each reason.

#### Scenario: Instrument with a trade warning
- **WHEN** PP reports a trade warning for an instrument worth 5,000 at the closing date, and the other instruments are worth 45,000
- **THEN** the instrument counts on neither side, the compared share is 90%, and the page says one instrument was left out because of incomplete trade data.

#### Scenario: Sold instrument with a warning
- **WHEN** an instrument with a trade warning was bought and sold within the period, so its opening and closing values are zero
- **THEN** it does not change the compared share, and the page still counts it as left out.
