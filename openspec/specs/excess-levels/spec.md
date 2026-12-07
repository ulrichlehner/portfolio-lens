# excess-levels Specification

## Purpose
Tells a reader how large a gap between the portfolio and the benchmark is compared with what chance alone produces,
in three levels with plain words, so that a small gap does not read like an alarm.

## Requirements

### Requirement: Usual swing
For a period, the usual swing SHALL be the tracking error of the risk-adjusted comparison times the square root of the
period's length in years, in percentage points. Without a tracking error, which needs at least 36 monthly intervals,
there SHALL be no usual swing.

#### Scenario: One year
- **WHEN** the tracking error is 2.00% and the period is one year
- **THEN** the usual swing is 2.00 pp.

#### Scenario: Four years
- **WHEN** the tracking error is 2.00% and the period is four years
- **THEN** the usual swing is 4.00 pp.

#### Scenario: Short history
- **WHEN** the portfolio has 20 monthly intervals
- **THEN** there is no usual swing.

### Requirement: Level of a gap
With a usual swing, the difference in percentage points between the portfolio and the benchmark before taxes SHALL
get one level: about level when its size is at most one usual swing, within the usual swings when it is at most 1.96
usual swings, and clear when it is larger. The level SHALL carry the direction, ahead or behind, except about level.
The comparison after taxes of the same period SHALL carry the level of the comparison before taxes.

#### Scenario: About level
- **WHEN** the usual swing is 5.00 pp and the portfolio is behind by 2.24 pp
- **THEN** the level is about level.

#### Scenario: Within the usual swings
- **WHEN** the usual swing is 1.90 pp and the portfolio is behind by 3.30 pp
- **THEN** the level is behind, within the usual swings.

#### Scenario: Clearly ahead
- **WHEN** the usual swing is 2.00 pp and the portfolio is ahead by 4.50 pp
- **THEN** the level is clearly ahead.

#### Scenario: On the boundary
- **WHEN** the usual swing is 2.00 pp and the portfolio is behind by exactly 2.00 pp
- **THEN** the level is about level.

### Requirement: Words for a level
The page SHALL word a level the same way in every view: "About level with the benchmark", "Behind the benchmark,
within the usual swings", "Ahead of the benchmark, within the usual swings", "Clearly behind the benchmark" and
"Clearly ahead of the benchmark". Next to the first use in a view it SHALL explain in one sentence that a portfolio
like this one ends within the usual swing of the benchmark in about two of three such periods by chance alone, and
name the usual swing in percentage points.

#### Scenario: Explanation
- **WHEN** the usual swing of the chosen period is 5.00 pp
- **THEN** the explanation names 5.00 pp and says that about two of three such periods end within it by chance alone.

### Requirement: Scale
With a usual swing, the Overview lead card SHALL show a scale under the verdict: a line centred on the benchmark,
with the range of one usual swing and the range of 1.96 usual swings marked on both sides, and a marker at the
portfolio's difference. A difference beyond 3 usual swings SHALL sit at the end of the line. The scale SHALL have a
text alternative that states the difference, the usual swing and the level.

#### Scenario: Inside the inner range
- **WHEN** the usual swing is 5.00 pp and the portfolio is behind by 2.24 pp
- **THEN** the marker sits left of the centre, inside the range of one usual swing.

#### Scenario: Far outside
- **WHEN** the usual swing is 2.00 pp and the portfolio is ahead by 9.00 pp
- **THEN** the marker sits at the right end of the line.

### Requirement: No level without a usual swing
Without a usual swing the page SHALL show no level and no scale. The verdict SHALL state the difference with its
direction and say that the history is too short to judge the size of the gap, naming the 36 months needed.

#### Scenario: Short history
- **WHEN** the portfolio has 20 monthly intervals and is behind by 1.00 pp
- **THEN** the verdict says the portfolio is behind by 1.00 pp and that at least 36 months are needed to judge the size of the gap.

### Requirement: Same level in every view
The Overview lead card, the excess figure of the Performance view and the verdict of the Strategy view SHALL show the
same level for the same period.

#### Scenario: One period, three views
- **WHEN** the level since the comparison start is about level
- **THEN** the lead card, the Performance excess figure for that period and the Strategy verdict all say "About level with the benchmark".

#### Scenario: Prices start after the first trade
- **WHEN** the period since the first trade opens before the comparison start, the benchmark has no return for the whole period, the money comparison from the comparison start shows a gap of 3.50 pp behind, and the tracking error is 2.00%
- **THEN** the usual swing counts the years from the comparison start to the closing (2.83 pp over 731 days), the level is behind, within the usual swings, and the lead card and the Strategy verdict show the level and the scale.
