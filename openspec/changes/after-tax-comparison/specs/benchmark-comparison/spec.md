## ADDED Requirements

### Requirement: Portfolio against the benchmark after taxes
For each period with a comparison before taxes and a tax rate, Lens SHALL compare both sides as if sold on the
valuation date. The portfolio's net is its earnings before taxes less the taxes paid and less the rate times its
positive unrealized gains. The benchmark's net is its earnings less the rate times its positive earnings. Lens
SHALL report the difference and both nets as a return on the compared capital.

#### Scenario: Behind after taxes
- **WHEN** the compared instruments earned 6,900 before taxes on 70,000, paid taxes of 900 and hold unrealized gains of 3,000, the benchmark would have earned 7,400, and the rate is 25%
- **THEN** the portfolio nets 5,250 (+7.50%), the benchmark nets 5,550 (+7.93%), and the portfolio is behind by 300 after taxes.

#### Scenario: Benchmark at a loss
- **WHEN** the benchmark would have lost 200 on the same money
- **THEN** no tax is deducted from its side, and its net is -200.

### Requirement: Tax rate
Lens SHALL infer an effective tax rate as the taxes paid divided by the positive sum of realized gains and dividends
since the first trade, bounded to 0% to 50%. The setting `LENS_TAX_RATE`, a percentage from 0 to 100, SHALL
override it. Without both, the comparison after taxes SHALL NOT be shown. The page SHALL name the rate and its
source.

#### Scenario: Rate from the bookings
- **WHEN** taxes of 1,320 were paid on realized gains and dividends of 5,000 since the first trade and no rate is set
- **THEN** the rate is 26.4% and the page says it comes from the bookings.

#### Scenario: Rate set
- **WHEN** `LENS_TAX_RATE` is `18.5`
- **THEN** the rate is 18.5% and the page says it is set.

#### Scenario: No rate
- **WHEN** no tax was paid on positive gains and no rate is set
- **THEN** the lead card compares before taxes and says that a rate can be set with `LENS_TAX_RATE`.
