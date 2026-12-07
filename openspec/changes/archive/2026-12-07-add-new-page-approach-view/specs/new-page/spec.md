## ADDED Requirements

### Requirement: Is my approach worth it?
The view "Is my approach worth it?" SHALL compare the person's mix with holding the benchmark alone since the first
trade: a headline with the money difference, how many of the complete calendar years the mix was ahead, the
difference per year, how sure it is, and the price of the approach in plain words.

#### Scenario: Behind the benchmark
- **WHEN** the money comparison since the first trade is negative
- **THEN** the headline says how much richer the benchmark alone would have left the person, in the same amount as
  "How am I doing?" shows for that period.

#### Scenario: No benchmark
- **WHEN** the page data has no comparison with a benchmark
- **THEN** the view says how to set a benchmark and shows no empty chart or card.

### Requirement: Year by year
The view SHALL show each complete calendar year's return of the mix next to the benchmark's, as grouped bars from
one zero line with a percent axis, values and a keyboard readout. Without a complete calendar year it SHALL say that
the comparison needs one.

#### Scenario: Keyboard
- **WHEN** the chart has focus and the person presses the right arrow
- **THEN** the readout names the next year with both returns.

### Requirement: Price of the approach
The view SHALL compare the mix with the benchmark alone in the deepest drop of the monthly growth line, the fund
fees a year in euros and the number of holdings to look after. A missing figure SHALL be named as missing, never
shown as zero.

#### Scenario: Unknown fund costs
- **WHEN** one fund's running costs are unknown
- **THEN** the fees card names that fund as left out.

### Requirement: Your bets
The view SHALL list the core and each bet with its share of the person's money, the euros it earned more or less
than the same money in the benchmark, and whether that can be told from luck yet, in plain words.

#### Scenario: Too early
- **WHEN** a bet has fewer than 36 months of history
- **THEN** its verdict says it is too early to tell.
