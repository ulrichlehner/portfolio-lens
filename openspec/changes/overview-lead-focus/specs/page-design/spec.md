## ADDED Requirements

### Requirement: State colours
Being ahead and gains SHALL use the green state colour, being behind and losses the red one, as text tokens
`--good` and `--bad` and background tokens `--good-bg` and `--bad-bg`, each with a light and a dark value and 4.5:1
contrast for all text on them. Only the lead card SHALL carry a state background, besides warnings. A state SHALL
also be named in words or shown by sign and direction, never by colour alone.

#### Scenario: Behind
- **WHEN** the lead card says the portfolio is behind the benchmark
- **THEN** the verdict is in `--bad`, the card has the `--bad-bg` background and a `--bad` left edge, and the word "Behind" states it.

#### Scenario: Faint text on a tint
- **WHEN** faint text is shown on `--good-bg` in the light theme
- **THEN** its contrast is at least 4.5:1.
