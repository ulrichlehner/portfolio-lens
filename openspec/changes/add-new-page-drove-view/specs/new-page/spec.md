## ADDED Requirements

### Requirement: What drove it?
The view "What drove it?" SHALL show for the chosen period and benchmark: a headline naming the holding that did the
most for the person or cost the most, how many holdings beat the same money in the benchmark and how many fell short,
what the helping holdings added and the others cost with the gap that leaves, the gap per stretch, and every holding.

#### Scenario: Behind because of a few holdings
- **WHEN** three holdings cost more than the others added
- **THEN** the headline names the one that cost the most, and the balance shows both sums and the gap they leave.

#### Scenario: No benchmark
- **WHEN** the page data has no comparison with a benchmark
- **THEN** the view says how to set a benchmark and shows no empty chart or table.

### Requirement: Gap per stretch
The view SHALL show the euros gained or lost against the benchmark in each stretch of the period, quarters for a
year or less and calendar years for longer periods, as bars from one zero line with a euro axis and values. When the
stretches do not add up to the period's gap within 5 %, one line SHALL say that a gap carries over and grows.

#### Scenario: Three years
- **WHEN** the person picks three years
- **THEN** the chart shows one bar per calendar year in the window, the first and last cut to it.

#### Scenario: Keyboard
- **WHEN** the chart has focus and the person presses the left arrow
- **THEN** the readout names the previous stretch and its gap.

### Requirement: Every holding
The view SHALL list every holding of the period with its share of the person's money, what it made, what the same
money in the benchmark made, and what it added to or took from the gap, sorted by effect at first and by size on
request. A holding without a comparison SHALL show a dash, not a zero.

#### Scenario: Sort by size
- **WHEN** the person picks "Biggest holdings"
- **THEN** the rows reorder by share of money, and the table keeps its height.

### Requirement: Shared period
"How am I doing?" and "What drove it?" SHALL share the chosen period, keep it in the page address and keep it when
the person switches between them. "What made the gap" SHALL link to "What drove it?".

#### Scenario: Switch views
- **WHEN** the person picks three years in "How am I doing?" and opens "What drove it?"
- **THEN** "What drove it?" shows three years.
