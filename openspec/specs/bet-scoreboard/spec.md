# bet-scoreboard Specification

## Purpose
Shows which deviations from the benchmark an investor holds, how large they are, what each earned against the benchmark
and whether that result can be told from luck. It states measurements, never recommendations.

## Requirements

### Requirement: Core and bets
With benchmark prices, Lens SHALL sort every instrument of the period since the comparison start into the core or the
bets. A fund SHALL be core when the companies it shares with the benchmark's composition add up to at least 50% by
weight, taking the smaller of the two weights per company. The benchmark fund itself SHALL be core. Every other
instrument SHALL be a bet. Without a composition of the benchmark or of a fund, that fund SHALL be a bet and the card
SHALL say that it could not be compared with the benchmark's holdings.

#### Scenario: Broad fund
- **WHEN** a held world fund shares 85% of its weight with the benchmark's composition
- **THEN** it is core.

#### Scenario: Region fund
- **WHEN** a held emerging markets fund shares 11% of its weight with the benchmark's composition
- **THEN** it is a bet.

#### Scenario: Single share
- **WHEN** a single share is held
- **THEN** it is a bet.

#### Scenario: No composition
- **WHEN** the provider has no composition for a held fund
- **THEN** the fund is a bet, and the card says one fund could not be compared with the benchmark's holdings.

### Requirement: Core setting
`LENS_CORE` SHALL be a comma-separated list of ISINs. When set, exactly the listed instruments SHALL be core and no
composition SHALL be requested for the split. A value that is not a well-formed ISIN SHALL be a configuration error
naming the setting. An ISIN that no instrument of the period carries SHALL be ignored.

#### Scenario: Core named
- **WHEN** `LENS_CORE` names one fund and the portfolio holds that fund and a second broad fund
- **THEN** only the named fund is core, and the second fund is a bet.

#### Scenario: Malformed value
- **WHEN** `LENS_CORE` is `WORLD`
- **THEN** the run stops with a configuration error naming `LENS_CORE`.

### Requirement: Bet groups
`LENS_BETS` SHALL group instruments into named bets, as `name=ISIN+ISIN` entries separated by semicolons. A bet that no
group names SHALL be a row of its own under the instrument's name. An instrument in two groups, an empty name or a
malformed ISIN SHALL be a configuration error naming the setting. A grouped instrument SHALL be a bet even when its
composition would make it core, unless `LENS_CORE` names it, which SHALL be a configuration error.

#### Scenario: Two funds in one bet
- **WHEN** `LENS_BETS` is `Emerging markets=XX0000000001+XX0000000002` and both funds are in the period
- **THEN** the card shows one row "Emerging markets" with the sum of both funds.

#### Scenario: Instrument in two groups
- **WHEN** one ISIN appears in two groups
- **THEN** the run stops with a configuration error naming `LENS_BETS`.

### Requirement: Scoreboard rows
The card SHALL show one row for the core, one row per bet and a total row, for the period since the comparison start.
Each row SHALL show its share of today's securities value, the date its first instrument was held in the period, its
money excess before taxes against the benchmark, and its excess per year in percentage points: the money excess
divided by the row's average capital and by the years it was held. A row held for less than a year SHALL show no
excess per year, and the card's explanation SHALL say so. Bets SHALL be ordered by money excess, the
largest loss first. A bet whose instruments are all sold SHALL show a share of 0% and be marked as sold.

#### Scenario: Core and two bets
- **WHEN** the core is worth 70,000 and earned 1,200 more than the benchmark, a bet worth 20,000 earned 2,500 less, and a bet worth 10,000 earned 400 more
- **THEN** the rows show shares of 70%, 20% and 10%, the bet at −2,500 comes before the bet at +400, and the total row shows −900.

#### Scenario: Sold bet
- **WHEN** a bet was bought and sold within the period and earned 300 less than the benchmark
- **THEN** its row shows a share of 0%, the mark "sold" and −300.

#### Scenario: Excess per year
- **WHEN** a bet with an average capital of 10,000 was held for 4 years and earned 1,000 less than the benchmark
- **THEN** its excess per year is −2.50 pp.

#### Scenario: Held under a year
- **WHEN** a bet was held for 6 months and earned 1,000 less than the benchmark
- **THEN** its excess per year shows a dash, and the card's explanation says that rows held under a year show none.

### Requirement: Total equals the lead card
The total row SHALL equal the money excess before taxes of the comparison since the comparison start. Instruments
left out of that comparison SHALL be left out of every row, and the card SHALL repeat the compared share and the
reasons when the share is below 100%.

#### Scenario: Same figure
- **WHEN** the Overview lead card shows the portfolio behind the benchmark by 900 before taxes since the comparison start
- **THEN** the total row of the card shows −900.

#### Scenario: Instrument left out
- **WHEN** one instrument has a trade warning and is left out of the money comparison
- **THEN** it is in no row, and the card says one instrument was left out for incomplete trade data.

### Requirement: Lead sentence
Above the rows the card SHALL say in one or two sentences the share of the bets in today's securities value, what the
bets together earned against the benchmark and what the core earned against it, in money before taxes.

#### Scenario: Bets behind, core ahead
- **WHEN** the bets hold 30% of the securities value and earned 2,100 less than the benchmark, and the core earned 1,200 more
- **THEN** the card says that 30% of the securities are bets, that the bets earned 2,100 less than the same money in the benchmark and the core 1,200 more.

#### Scenario: No bets
- **WHEN** every instrument is core
- **THEN** the card says that the portfolio holds no bets and shows the core row and the total row.

### Requirement: Luck verdict per row
For the core row and each bet row Lens SHALL compute the monthly return before taxes less the benchmark's return for
every monthly interval in which the row was held throughout, weighting the row's instruments by their value at the
opening of the interval. From at least 36 such intervals the row SHALL show "consistent with luck" or "distinguishable
from luck" at the 95% level, and the years needed to tell the mean from zero. With fewer intervals the row SHALL
show "history too short" and how many months it has.

#### Scenario: Large gap, short history
- **WHEN** a bet has 20 monthly intervals
- **THEN** its row shows "history too short" and 20 months.

#### Scenario: Consistent with luck
- **WHEN** a bet has 60 monthly excess returns with an annualized mean of −2.0% and a tracking error of 10%
- **THEN** its information ratio is −0.20, its row shows "consistent with luck" and about 96 years needed.

#### Scenario: Distinguishable
- **WHEN** a bet has 60 monthly excess returns with an annualized mean of +9.0% and a tracking error of 8%
- **THEN** its row shows "distinguishable from luck".

### Requirement: Requests for the scoreboard
Lens SHALL read the monthly instrument returns from PP with one request per monthly interval, GET only. It SHALL
request the composition of the benchmark fund only when `LENS_CORE` is not set, under the provider conditions and
the request budget of fund compositions, and SHALL cache it like them. Without benchmark prices Lens SHALL make none
of these requests.

#### Scenario: Core set
- **WHEN** `LENS_CORE` is set
- **THEN** the run requests no composition of the benchmark fund.

#### Scenario: Benchmark off
- **WHEN** `LENS_BENCHMARK` is `none`
- **THEN** the card is not shown and no request for it is made.

#### Scenario: Composition request fails
- **WHEN** the request for the benchmark's composition fails and none is cached
- **THEN** the run succeeds, every fund is a bet, and the card says the benchmark's holdings were not available.

### Requirement: Measurements only
Every text of the card SHALL be a measurement, a condition or an explanation, under the Strategy view's rule against
recommendations. The card SHALL explain "core" and "bet" in one sentence each and SHALL say that a bet is a
deviation from the benchmark, not a judgement of the instrument.

#### Scenario: Wording
- **WHEN** the card's texts are checked against the view's list of recommendation words
- **THEN** none is found.
