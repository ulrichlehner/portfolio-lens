## MODIFIED Requirements

### Requirement: Performance summary
The section SHALL open with the selected period's time-weighted return, money-weighted return and the
performance-driven change in money, and, when a benchmark is available, the benchmark return and the excess in
percentage points. The benchmark SHALL be named with its name or identifier and the note that its return is a price
return.

#### Scenario: Without benchmark
- **WHEN** no benchmark is configured
- **THEN** the summary shows the portfolio returns and states how to set a benchmark, without an empty benchmark figure.

#### Scenario: Benchmark named
- **WHEN** the default benchmark is used
- **THEN** the benchmark figure names it with its identifier IE00BK5BQT80 and says that it is a price return.

### Requirement: Value bridge
The section SHALL show how the opening value became the closing value. Its heading line SHALL show both values
with their dates. The parts SHALL follow: unrealized gains, realized gains, income, fees, taxes and currency effect,
then the performance-driven change as a subtotal, then net deposits, visibly separated, and the change in value.

#### Scenario: Bridge adds up
- **WHEN** the value bridge of a period is shown
- **THEN** the opening value plus the shown parts equals the shown closing value.

#### Scenario: Heading line
- **WHEN** the 1-year bridge is shown
- **THEN** its heading line reads the opening value with its date, an arrow and the closing value with its date.

### Requirement: Instrument table
The section SHALL show one row per instrument of the period with its return, money contribution, volatility and
maximum drawdown, and, with a benchmark, the excess return. Currency part, dividends, costs, money excess and the
benchmark return over the holding window SHALL be shown in the opened row. The table SHALL be sorted by money
contribution, descending, and SHALL end with the "Cash and other" row and a total equal to the performance-driven
change.

#### Scenario: Sold position
- **WHEN** an instrument was sold during the selected period
- **THEN** its row is shown and labelled as sold.

#### Scenario: Sort by excess
- **WHEN** the user sorts the table by excess return
- **THEN** the rows are ordered by excess return within the held and the sold group, and the "Cash and other" row and the total stay last.

#### Scenario: Opened row
- **WHEN** the user opens the row of an instrument that paid dividends
- **THEN** the row shows its currency part, dividends, costs, money excess and the benchmark return of its holding window.

### Requirement: Largest contributors
The Overview view SHALL show, with a benchmark, the instruments that lift and drag the portfolio against the
benchmark by money excess, the largest lift and drag first, and the five largest positive and negative money
contributors of the period selected in the Performance view. It SHALL state the period. Short holdings SHALL NOT be
ranked.

#### Scenario: Short holding with a large gain
- **WHEN** a position bought 10 days ago has the largest gain of the period
- **THEN** it is not listed among the contributors and its table row is marked as a short holding.

#### Scenario: Period follows the Performance view
- **WHEN** the user selects 3 years in the Performance view and switches to Overview
- **THEN** the contributors are those of the 3-year period and are labelled with it.

## ADDED Requirements

### Requirement: Sold instruments set apart
Instruments sold during the period SHALL be listed after the held instruments under the label "Sold in this
period", before the "Cash and other" row, each with the date of its last sale where known and in the muted text
colour. The sort SHALL order the held and the sold rows within their group.

#### Scenario: Two sold instruments
- **WHEN** two instruments of the 1-year period were sold, one on 2026-03-12
- **THEN** both rows follow the held instruments under "Sold in this period", and one reads "sold 2026-03-12".
