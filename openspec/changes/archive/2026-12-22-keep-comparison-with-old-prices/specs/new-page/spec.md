## MODIFIED Requirements

### Requirement: Long lists
"Every holding" in "What drove it?" and "Your bets" in "Is my approach worth it?" SHALL show their first 10 rows in
the chosen order when they have more than 12, with a button that names the full count and opens the rest, and that
closes them again. Sorted by effect, "Every holding" SHALL choose the 10 holdings with the largest effect in either
direction and show them from helped most to cost most. "Every holding" SHALL keep the choice in the address.

#### Scenario: Many holdings
- **WHEN** a period has 150 holdings
- **THEN** "Every holding" shows 10 rows and a button "Show all 150 holdings".

#### Scenario: Few holdings
- **WHEN** a period has 12 holdings
- **THEN** all 12 rows show and there is no button.

#### Scenario: The biggest loser stays visible
- **WHEN** a period has 13 holdings sorted by effect and one of them cost more than any other holding helped or cost
- **THEN** that holding is among the 10 rows, as the last one.

## ADDED Requirements

### Requirement: Old prices
When the comparison date is more than 7 days before the valuation date, every view that compares with the benchmark
SHALL say up to which day it compares and that newer prices are missing, and SHALL name when Lens asks again when that
is more than a day ahead. When a benchmark is set but has no prices, the view SHALL say that its prices are missing.

#### Scenario: Provider asks to wait
- **WHEN** the newest prices are from 2026-12-11, the valuation date is 2026-12-22 and the next attempt is on 2027-01-01
- **THEN** the view shows the comparison up to 11 Dec 2026 and says that Lens asks for new prices on 1 Jan 2027.

#### Scenario: Prices of yesterday
- **WHEN** the comparison date is the day before the valuation date
- **THEN** the view shows no such line.
