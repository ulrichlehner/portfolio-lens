## ADDED Requirements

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
