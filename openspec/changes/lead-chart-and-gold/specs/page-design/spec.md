## ADDED Requirements

### Requirement: Meaning markers
A number whose sign means good or bad for the user, such as a difference to the benchmark or gold, an excess, a
contribution, a gain or a loss, SHALL be shown in `--good` or `--bad` with a direction mark before it: ▲ when it is up
and ▼ when it is down, hidden from screen readers since the sign is in the text. Zero and neutral numbers (values,
shares, counts, costs, taxes, rates) SHALL NOT be marked.

#### Scenario: Negative excess
- **WHEN** a row of the Performance view shows an excess of −2.10%
- **THEN** it reads "▼ −2.10%" in `--bad`.

#### Scenario: Value of a position
- **WHEN** a table shows the value of a position
- **THEN** the value has no mark and keeps the content colour.

### Requirement: Row stripes
Tables with more than five data rows SHALL give every other data row the background token `--row-alt`, with a light
and a dark value distinct from `--hover`. Detail rows, group headings and total rows SHALL NOT count or be striped.
Text on stripes SHALL keep 4.5:1.

#### Scenario: Instrument with an open detail
- **WHEN** a row of the Performance table is opened to show its detail
- **THEN** the detail row takes no stripe of its own and the rows below keep their alternation.
