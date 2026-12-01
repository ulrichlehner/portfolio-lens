# Spec Delta

## MODIFIED Requirements

### Requirement: Review section
The Review section SHALL show one card per signal group in the order of the group tiles, within a card the kinds in
the order of the fixed thresholds requirement, and within a kind the signals by the subject's value on the
valuation date, descending. The section SHALL state that the signals are measurements against fixed rules and not
recommendations. Without scripts the full list SHALL be shown.

#### Scenario: No signal fires
- **WHEN** no signal fires
- **THEN** the section states that no position meets any rule, shows every group tile muted and names every kind with its threshold in the muted line of its group.

#### Scenario: Scripts disabled
- **WHEN** the page is opened with scripts disabled
- **THEN** all signals with their charts are shown, and the rule and reason of each signal can be opened.

### Requirement: Review group tiles
The Review section SHALL open with one tile per signal group, performance (behind benchmark, behind portfolio,
return for the risk taken), structure (fund duplication, company held directly and through funds, small position),
lots (open lot at a loss) and costs (costs against the result). A tile SHALL show the number of signals of the
group and one line per kind with its count, or that it was not evaluated. A tile SHALL lead to its group card. A
group without signals SHALL be shown muted.

#### Scenario: Group tile
- **WHEN** the user activates the lots tile
- **THEN** the lots card is shown below the top bar.

#### Scenario: Kind not evaluated
- **WHEN** the benchmark is turned off
- **THEN** the performance tile shows "not evaluated" on the lines of behind benchmark and return for the risk taken, and the count on the line of behind portfolio.

### Requirement: Review signal rows
Each signal SHALL be one row with its subject and a second line of context where the subject needs one, the key
value in bold next to the subject, a chart of fixed width, and a disclosure control at the end of the row that opens
the measured values and the reason. The rule of a kind SHALL be in the info hint next to the kind heading. Both
SHALL work without scripts.

#### Scenario: Rule of a kind
- **WHEN** the user opens the info hint next to the heading "Lot at loss"
- **THEN** the rule of the kind is shown and no row moves.

#### Scenario: Several lots of one instrument
- **WHEN** three lots of the same instrument are at a loss
- **THEN** the lots card shows the instrument once with "3 lots" and a row per lot below it, each with its shares, purchase date and lot return in bold.

### Requirement: Review charts of performance signals
The chart of a performance signal SHALL depend on its kind. The charts of a kind SHALL share one scale, shown once
above the rows as an axis with labelled zero, threshold where it is a value, and both ends. A chart with one track
per period SHALL name the tracks.

| Kind | Chart |
| :--- | :--- |
| Behind the benchmark | gap to the benchmark in percentage points per window, and the number of windows below |
| Behind the portfolio | instrument and portfolio return per period |
| Return for the risk taken | return and maximum drawdown, each next to the benchmark value |

#### Scenario: Behind the benchmark in two windows
- **WHEN** an instrument is behind the benchmark in the 3-year and the since-first-trade window
- **THEN** its chart shows one gap bar per window in percentage points to the left of the zero line, on tracks named 3Y and Max, and the axis above the rows labels zero and both ends in percentage points.

### Requirement: Review charts of structure, lot and cost signals
The chart of a structure, lot or cost signal SHALL depend on its kind. The charts of a kind SHALL share one scale,
shown once above the rows as an axis with labelled zero, threshold and both ends. Each group card SHALL have a
legend with a colour sample for each colour and mark its charts use.

| Kind | Chart |
| :--- | :--- |
| Fund duplication | overlap against the threshold line |
| Company held directly and through funds | through-fund and direct share stacked, against the threshold line |
| Small position | value share against the threshold line |
| Open lot at a loss | lot return against the threshold line, with the benchmark return as a dot |
| Costs against the result | costs next to the result |

#### Scenario: Lot at a loss with benchmark
- **WHEN** an open lot at a loss is shown and a benchmark is configured
- **THEN** its chart shows the lot return as a bar, the threshold as a dashed line and the benchmark return as a dot, the axis labels 0 and −10%, and the legend names the bar, the dot and the dashed line.

## ADDED Requirements

### Requirement: Review kinds without a signal
A group card SHALL show only the kinds that have signals. One muted line at the end of the card SHALL name the kinds
of the group without a signal and the kinds that were not evaluated, with the reason.

#### Scenario: Group with an empty kind
- **WHEN** the structure group has two signals of "company held directly and through funds" and none of the other two kinds
- **THEN** the structure card shows that kind with its two rows, and one muted line names fund duplication and small position as without a signal.

### Requirement: Review lot rows
Lot signals SHALL be grouped per instrument with the number of its lots, ordered by the summed value of the listed
lots on the valuation date, descending, and within an instrument by lot return, ascending. A lot row SHALL name the
shares and the purchase date.

#### Scenario: Lots of two instruments
- **WHEN** one instrument has two lots at a loss with a summed value of 3,000 and another has one lot with a value of 5,000
- **THEN** the lots card shows the instrument with the one lot first, then the other with its two lots in ascending order of lot return.
