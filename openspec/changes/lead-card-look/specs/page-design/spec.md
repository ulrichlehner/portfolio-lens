## MODIFIED Requirements

### Requirement: State colours
Being ahead and gains SHALL use the green state colour, being behind and losses the red one, as text tokens `--good`
and `--bad`, background tokens `--good-bg` and `--bad-bg` and line tokens `--good-line` and `--bad-line`, each with a
light and a dark value and 4.5:1 contrast for the text levels used on them. Only the lead card SHALL carry a state
background, besides warnings, with the card radius and a state outline; its text SHALL use the tinted levels
`--good-fg`/`--good-muted` or `--bad-fg`/`--bad-muted`. A state SHALL be named in words or by sign and direction.

#### Scenario: Behind
- **WHEN** the lead card says the portfolio is behind the benchmark
- **THEN** the verdict is in `--bad`, the card has the `--bad-bg` background, the card radius and a `--bad-line` outline, and the word "Behind" states it.

#### Scenario: Faint text on a tint
- **WHEN** text that is faint elsewhere is shown on `--good-bg` or `--bad-bg`
- **THEN** it uses `--muted`, whose contrast there is at least 4.5:1 in both themes.

#### Scenario: Tinted text
- **WHEN** the lead card carries the `--bad-bg` tint
- **THEN** its body text uses `--bad-fg` and its labels `--bad-muted`, each at least 4.5:1 on the tint in both themes.
