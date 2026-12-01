## MODIFIED Requirements

### Requirement: Review signal rows
Each signal SHALL be one row with its subject and a second line of context where the subject needs one, the key
value in bold directly after the subject, a chart that takes the remaining width, and a disclosure control at the
end of the row. The opened row SHALL show one line per measured value and the reason on its own line. The rule of a
kind SHALL be in the info hint next to the kind heading. Both SHALL work without scripts.

#### Scenario: Rule of a kind
- **WHEN** the user opens the info hint next to the heading "Lot at loss"
- **THEN** the rule of the kind is shown and no row moves.

#### Scenario: Several lots of one instrument
- **WHEN** three lots of the same instrument are at a loss
- **THEN** the lots card shows the instrument once with "3 lots" and a row per lot below it, each with its shares, purchase date and lot return in bold.

#### Scenario: Opened row with two windows
- **WHEN** the user opens a behind-benchmark row with a 1-year and a 3-year window
- **THEN** it shows a line per window with its dates and gap, and the reason on a third line.

#### Scenario: Sold instrument
- **WHEN** a signal concerns an instrument sold on 2026-03-12
- **THEN** its context line includes "sold 2026-03-12".

### Requirement: Review chart axis and legend
The charts of a kind SHALL share one scale, shown once above the rows as an axis with labelled zero, the threshold
where it is a value, and both ends. Zero SHALL always be labelled; another label too close to it is left out. An
axis of amounts SHALL name the currency. A chart with one track per period SHALL name the tracks, each centred on
its bar. Each group card SHALL have a legend with a colour sample for each colour and mark its charts use.

#### Scenario: Lot at a loss with benchmark
- **WHEN** an open lot at a loss is shown and a benchmark is configured
- **THEN** its chart shows the lot return as a bar, the threshold as a dashed line and the benchmark return as a dot, the axis labels 0 and −10%, and the legend names the bar, the dot and the dashed line.

#### Scenario: Costs axis
- **WHEN** costs against the result are shown in EUR
- **THEN** the axis labels read "EUR 0" and the end value with "EUR".

### Requirement: Signal chips on rows
A row of the Performance instrument table, the open lot table or the Funds table whose subject has a signal SHALL
show one chip with the number of its signals that links to the first of them in the Review section and names the
signal kinds in its title. Chips SHALL use the page's chip building block and SHALL NOT use chart colours.

#### Scenario: Instrument with two signals
- **WHEN** an instrument fires `behind-benchmark` and `small-position`
- **THEN** its row in the instrument table shows one chip "2 signals" with both kinds in its title, linking to the first signal.

## ADDED Requirements

### Requirement: Left out only when something is
The list of what was left out of the evaluation SHALL show only entries with a count above zero. When every count
is zero it SHALL be one line stating that nothing was left out.

#### Scenario: Nothing left out
- **WHEN** no instrument or lot was left out
- **THEN** the Review section shows "Nothing was left out of the evaluation." and no list.
