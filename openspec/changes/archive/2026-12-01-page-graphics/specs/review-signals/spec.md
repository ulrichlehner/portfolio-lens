# Spec Delta

## MODIFIED Requirements

### Requirement: Review section
The Review section SHALL list the signals grouped by kind in the order of the kinds in the fixed thresholds
requirement, and within a kind by the subject's value on the valuation date, descending. It SHALL state that the
signals are measurements against fixed rules and not recommendations. Without scripts the full list SHALL be shown.

#### Scenario: No signal fires
- **WHEN** no signal fires
- **THEN** the section states that no position meets any rule, shows every group tile muted and still lists the kinds with their thresholds.

#### Scenario: Scripts disabled
- **WHEN** the page is opened with scripts disabled
- **THEN** all signals with their charts are shown, and the rule and reason of each signal can be opened.

## ADDED Requirements

### Requirement: Review group tiles
The Review section SHALL open with one tile per signal group, performance (behind benchmark, behind portfolio,
return for the risk taken), structure (fund duplication, company held directly and through funds, small position),
lots (open lot at a loss) and costs (costs against the result), with the number of signals of the group and of each
kind. A tile SHALL lead to its group. A group without signals SHALL be shown muted, and a kind that was not
evaluated SHALL say so.

#### Scenario: Group tile
- **WHEN** the user activates the lots tile
- **THEN** the lot at loss group is shown below the top bar.

### Requirement: Review signal rows
Each signal SHALL be one row with its subject, a chart of the measured values against the threshold and one short
value. The rule of a kind and the reason of a signal SHALL be available in a disclosure that works without scripts.
Lot signals SHALL be grouped per instrument with the number of its lots, ordered by the summed value of the listed
lots on the valuation date, descending, and within an instrument by lot return, ascending.

#### Scenario: Several lots of one instrument
- **WHEN** three lots of the same instrument are at a loss
- **THEN** the Review view shows the instrument once with "3 lots" and a chart row per lot below it.

### Requirement: Review charts of performance signals
The chart of a performance signal SHALL depend on its kind.

| Kind | Chart |
| :--- | :--- |
| Behind the benchmark | gap to the benchmark in percentage points per window, and the number of windows below |
| Behind the portfolio | instrument and portfolio return per period |
| Return for the risk taken | return and maximum drawdown, each next to the benchmark value |

#### Scenario: Behind the benchmark in two windows
- **WHEN** an instrument is behind the benchmark in the 3-year and the since-first-trade window
- **THEN** its chart shows one gap bar per window in percentage points to the left of the zero line.

### Requirement: Review charts of structure, lot and cost signals
The chart of a structure, lot or cost signal SHALL depend on its kind.

| Kind | Chart |
| :--- | :--- |
| Fund duplication | overlap against the threshold line |
| Company held directly and through funds | direct and through-fund share stacked, against the threshold line |
| Small position | value share against the threshold line |
| Open lot at a loss | lot return against the threshold line, with the benchmark return as a dot |
| Costs against the result | costs next to the result |

#### Scenario: Lot at a loss with benchmark
- **WHEN** an open lot at a loss is shown and a benchmark is configured
- **THEN** its chart shows the lot return as a bar, the threshold as a dashed line and the benchmark return as a dot.
