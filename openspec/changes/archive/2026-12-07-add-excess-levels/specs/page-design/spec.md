# Spec Delta

## MODIFIED Requirements

### Requirement: State colours
Being ahead and gains SHALL use the green state colour, being behind and losses the red one, as text tokens `--good`
and `--bad`, background tokens `--good-bg` and `--bad-bg` and line tokens `--good-line` and `--bad-line`, each with a
light and a dark value. Only the lead card SHALL carry a state background, besides warnings, with the card radius and
a state outline, and only when the level of its comparison is clear. At the other levels and without a level the lead
card SHALL have the plain card background and outline. A state SHALL be named in words or by sign and direction.

#### Scenario: Behind
- **WHEN** the lead card says the portfolio is clearly behind the benchmark
- **THEN** the verdict is in `--bad`, the card has the `--bad-bg` background, the card radius and a `--bad-line` outline, and the words "Clearly behind" state it.

#### Scenario: About level
- **WHEN** the lead card says the portfolio is about level with the benchmark
- **THEN** the card has the plain card background and outline, and the verdict has the content colour.

#### Scenario: Behind within the usual swings
- **WHEN** the lead card says the portfolio is behind the benchmark, within the usual swings
- **THEN** the card has the plain card background and outline, and the verdict is in `--bad`.

### Requirement: Meaning markers
A figure whose sign means good or bad for the user SHALL keep its sign and be shown in `--good` or `--bad`, with no
icon: a difference to the benchmark or gold, an excess, a contribution, a gain or loss, and a return that stands alone
as a result. A return shown next to the return it is compared with SHALL stay plain, the difference carries the
colour. Zero, values, shares, counts, costs, fees, taxes, rates, risk measures and prices SHALL stay plain. A
difference of the whole portfolio to the benchmark whose level is about level SHALL keep its sign and stay plain.

#### Scenario: Negative excess
- **WHEN** a row of the Performance view shows an excess of −2.10 pp
- **THEN** it reads "−2.10 pp" in `--bad`, without an icon.

#### Scenario: Returns compared
- **WHEN** a table shows a return and its difference to the benchmark's return
- **THEN** the return keeps the content colour and only the difference is coloured.

#### Scenario: Costs in a column of signed figures
- **WHEN** the Strategy view lists the excess before costs, the fees and the excess after costs in one column
- **THEN** the two excess figures are coloured and the fees stay plain.

#### Scenario: Portfolio about level
- **WHEN** the lead card's table shows a difference of −2.24 pp at the level about level
- **THEN** it reads "−2.24 pp" in the content colour.
