## ADDED Requirements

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

## MODIFIED Requirements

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

### Requirement: Portfolio against the benchmark before taxes
For each period with benchmark prices Lens SHALL compare the money the portfolio's instruments earned before taxes
and after fees with the money the same capital would have earned in the benchmark over the same lot windows, since
the first trade from the comparison start. Only instruments whose every lot can be compared SHALL count, and cash
SHALL NOT count. Lens SHALL report the difference, both sums as returns on the compared capital, and its share.

#### Scenario: Behind before taxes
- **WHEN** the compared instruments earned 6,000 after taxes of 900 on a capital of 70,000, and the benchmark would have earned 7,400
- **THEN** the portfolio is behind by 500 before taxes, with +9.86% against +10.57% on the same money.

#### Scenario: Instrument with a lot that cannot be compared
- **WHEN** one instrument has a lot without capital
- **THEN** that instrument does not count, and the compared share of the capital is below 100%.

#### Scenario: Lot bought before the benchmark history
- **WHEN** a fund was bought in 2018, the comparison start is 2020-01-02, and the fund is still held
- **THEN** the fund counts with its value on 2020-01-02 as capital and its earnings from that day on, and the compared share stays at 100%.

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
