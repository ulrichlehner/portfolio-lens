# performance-view Specification

## Purpose

Defines how the Performance section of the page presents the portfolio's returns, the contributions of its
instruments and the benchmark comparison, as facts without recommendations.

## Requirements

### Requirement: Period selector
The Performance and the Overview view SHALL offer the periods year to date, 1 year, 2 years, 3 years, 5 years,
10 years and since the first trade, with 1 year as the default. A period that is not available SHALL be shown as
disabled with its reason. The selection SHALL be one for both views, kept in the page address, and SHALL apply to
every part of both views that depends on a period.

#### Scenario: Switch period
- **WHEN** the user selects 3 years
- **THEN** the key figures, the instrument table and every sub-tab show the 3-year figures, using only data embedded in the page.

#### Scenario: Reload
- **WHEN** the user reloads the page after selecting year to date
- **THEN** the Performance view shows year to date.

#### Scenario: Overview follows
- **WHEN** the user selects 5 years in the Overview and then opens the Performance view
- **THEN** both views show the 5-year figures, and the 5-year tab is selected in both toolbars.

### Requirement: Performance summary
The section SHALL open with the selected period's time-weighted return, money-weighted return and the
performance-driven change in money, and, when a benchmark is available, the benchmark return and the excess before
taxes in percentage points. The benchmark SHALL be named with its name or identifier. The portfolio figures SHALL
state that they are after taxes and fees; the excess SHALL state that it compares before taxes and name the
portfolio's return before taxes.

#### Scenario: Without benchmark
- **WHEN** no benchmark is configured
- **THEN** the summary shows the portfolio returns and states how to set a benchmark, without an empty benchmark figure.

#### Scenario: Benchmark named
- **WHEN** the default benchmark is used
- **THEN** the benchmark figure names it with its identifier IE00BK5BQT80 and says that it is a price return.

#### Scenario: Basis named
- **WHEN** the benchmark return and the excess are shown
- **THEN** the time-weighted return reads "after taxes and fees", the benchmark return "price, before taxes", and the excess reads "before taxes" with the portfolio's return before taxes next to it.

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
The section SHALL state the valuation date, the comparison date when it is earlier than the valuation date, the cost
basis method, whether taxes and fees are excluded from the cost basis, the date of the last benchmark price and, when
a figure is missing, the reason, such as no trades, period not available, trade warnings, benchmark unavailable or
benchmark not configured.

#### Scenario: Trade warnings
- **WHEN** PP reports trade warnings for two instruments
- **THEN** the section states that two instruments have incomplete lot data and marks their rows.

#### Scenario: Comparison before the valuation date
- **WHEN** the valuation date is 2026-12-03 and the comparison date is 2026-12-02
- **THEN** the section states the valuation date and that the figures are compared up to 2026-12-02, the last day with benchmark prices.

### Requirement: Performance section without scripts
Without scripts the Performance view SHALL show the key figures and instrument table of the default period,
followed by its value bridge, the contributions by instrument kind and the open lots one below the other. The
other periods SHALL NOT be shown.

#### Scenario: Scripts disabled
- **WHEN** the page is opened with scripts disabled
- **THEN** the 1-year figures are shown with all sub-tab content, and only the period selector, the sub-tabs, sorting and grouping are unavailable.

### Requirement: Design system use
The Performance section SHALL use the page's existing tokens and building blocks. Positive and negative values
SHALL be distinguishable without relying on colour alone.

#### Scenario: Negative contribution
- **WHEN** a contribution is negative
- **THEN** it is shown with a minus sign, in both the light and the dark theme.

### Requirement: Sold instruments set apart
Instruments sold during the period SHALL be listed after the held instruments under the label "Sold in this
period", before the "Cash and other" row, each with the date of its last sale where known and in the muted text
colour. The sort SHALL order the held and the sold rows within their group.

#### Scenario: Two sold instruments
- **WHEN** two instruments of the 1-year period were sold, one on 2026-03-12
- **THEN** both rows follow the held instruments under "Sold in this period", and one reads "sold 2026-03-12".

### Requirement: Same key figures in every period
Every period SHALL show the same key figure tiles in the same places. A figure that a period cannot show, such as
the benchmark return when the benchmark prices do not cover the period, SHALL be a muted tile with "not available"
and its reason as the context line, instead of a missing tile or a notice below the row.

#### Scenario: Benchmark not covering the period
- **WHEN** the user switches from 3 years to since the first trade and the benchmark prices start after the first trade
- **THEN** the row keeps five tiles of the same width; the benchmark return and excess tiles read "not available" with the reason, and no line appears below the row.
