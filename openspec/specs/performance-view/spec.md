# performance-view Specification

## Purpose

Defines how the Performance section of the page presents the portfolio's returns, the contributions of its
instruments and the benchmark comparison, as facts without recommendations.

## Requirements

### Requirement: Period selector
The Performance view SHALL offer the periods year to date, 1 year, 3 years and since the first trade, with
1 year as the default. A period that is not available SHALL be shown as disabled with its reason. The selection
SHALL be kept in the page address and SHALL apply to every part of the view and to the Overview figures that
depend on a period.

#### Scenario: Switch period
- **WHEN** the user selects 3 years
- **THEN** the key figures, the instrument table and every sub-tab show the 3-year figures, using only data embedded in the page.

#### Scenario: Reload
- **WHEN** the user reloads the page after selecting year to date
- **THEN** the Performance view shows year to date.

### Requirement: Performance summary
The section SHALL open with the selected period's time-weighted return, money-weighted return and the
performance-driven change in money, and, when a benchmark is available, the benchmark return and the excess in
percentage points.

#### Scenario: Without benchmark
- **WHEN** no benchmark is configured
- **THEN** the summary shows the portfolio returns and states how to set a benchmark, without an empty benchmark figure.

### Requirement: Value bridge
The section SHALL show how the opening value became the closing value: unrealized gains, realized gains, income,
fees, taxes, currency effect and net deposits, with net deposits visibly separated from the performance-driven
parts.

#### Scenario: Bridge adds up
- **WHEN** the value bridge of a period is shown
- **THEN** the opening value plus the shown parts equals the shown closing value.

### Requirement: Instrument table
The section SHALL show one row per instrument of the period with its return, money contribution, currency part,
dividends, costs, volatility and maximum drawdown, and, with a benchmark, the benchmark return over its holding
window, the excess return and the money excess. The table SHALL be sorted by money contribution, descending, and
SHALL end with the "Cash and other" row and a total equal to the performance-driven change.

#### Scenario: Sold position
- **WHEN** an instrument was sold during the selected period
- **THEN** its row is shown and labelled as sold.

#### Scenario: Sort by excess
- **WHEN** the user sorts the table by money excess
- **THEN** the rows are ordered by money excess and the "Cash and other" row and the total stay last.

### Requirement: Largest contributors
The Overview view SHALL name the five largest positive and the five largest negative money contributors of the
period selected in the Performance view, and with a benchmark the five largest positive and negative money
excesses, and SHALL state the period. Short holdings SHALL NOT be ranked.

#### Scenario: Short holding with a large gain
- **WHEN** a position bought 10 days ago has the largest gain of the period
- **THEN** it is not listed among the contributors and its table row is marked as a short holding.

#### Scenario: Period follows the Performance view
- **WHEN** the user selects 3 years in the Performance view and switches to Overview
- **THEN** the contributors are those of the 3-year period and are labelled with it.

### Requirement: Contributions by instrument kind
The section SHALL offer the money contribution and, with a benchmark, the money excess summed by instrument kind:
fund, share and other.

#### Scenario: Funds and shares
- **WHEN** the portfolio holds two funds and three shares
- **THEN** the grouped view shows one row for funds and one for shares, and their sum plus "Cash and other" equals the total.

### Requirement: Open lots against the benchmark
With a benchmark, the section SHALL show the open lots with purchase date, entry amount, current value, return
since purchase, the benchmark return since the purchase day and the difference in money, sorted by that
difference, ascending.

#### Scenario: No benchmark price for an old lot
- **WHEN** a lot was bought before the first available benchmark price
- **THEN** its row shows the lot's own figures and marks the benchmark figures as not available.

### Requirement: Facts without recommendations
The section SHALL NOT recommend buying, selling or holding anything. Texts SHALL describe measured results only.

#### Scenario: Position behind the benchmark
- **WHEN** a position lags the benchmark in every period
- **THEN** the page shows the figures and does not suggest an action.

### Requirement: Performance data status
The section SHALL state the valuation date, the cost basis method, whether taxes and fees are excluded from the
cost basis, the date of the last benchmark price and, when a figure is missing, the reason, such as no trades,
period not available, trade warnings, benchmark unavailable or benchmark not configured.

#### Scenario: Trade warnings
- **WHEN** PP reports trade warnings for two instruments
- **THEN** the section states that two instruments have incomplete lot data and marks their rows.

### Requirement: Performance section without scripts
Without scripts the Performance view SHALL show the 1-year key figures and instrument table, followed by the
value bridge, the contributions by instrument kind and the open lots one below the other.

#### Scenario: Scripts disabled
- **WHEN** the page is opened with scripts disabled
- **THEN** the 1-year figures are shown with all sub-tab content, and only the period selector, the sub-tabs, sorting and grouping are unavailable.

### Requirement: Design system use
The Performance section SHALL use the page's existing tokens and building blocks. Positive and negative values
SHALL be distinguishable without relying on colour alone.

#### Scenario: Negative contribution
- **WHEN** a contribution is negative
- **THEN** it is shown with a minus sign, in both the light and the dark theme.
