# page-design Specification

## Purpose
The design guide of the page: the rules every view follows for alignment, emphasis, type, spacing, tokens and
building blocks, so that the page reads as one designed whole and new elements fit without new decisions.

## Requirements

### Requirement: One alignment line per card
Within a card, every block of text SHALL start on the card's content edge: heading, unit line, legend, table
headers, the first table cell, group labels, list text, Review row subjects and status lines. Right-aligned figures
of the last column SHALL end on the opposite content edge. Row lines SHALL span the content width.

#### Scenario: Instrument table
- **WHEN** the Performance view shows the instrument table in its card
- **THEN** the card heading, "Amounts in EUR", the "Instrument" header, every instrument name, "Sold in this period", "Cash and other" and "Total" start at the same x position.

#### Scenario: Last column
- **WHEN** a table's last column holds amounts
- **THEN** the amounts end at the card's right content edge, the same as the link at the end of the heading line.

### Requirement: Controls and markers in the gutter
A disclosure chevron at the start of a row and a list marker SHALL sit in the card's padding, left of the alignment
line, so they do not move the text off it. A disclosure at the end of a row, as in the Review rows, SHALL sit at
the right content edge.

#### Scenario: Expandable row
- **WHEN** an instrument row has a chevron
- **THEN** the chevron is left of the alignment line and the name starts on it, like a row without a chevron.

### Requirement: Emphasis levels
Text SHALL use one of three emphasis levels, each a colour token with a light and a dark value: primary (`--fg`)
for content and figures, secondary (`--muted`) for labels, column headers and context lines, and faint (`--faint`)
for meta information such as unit lines, status lines, axis labels, the generation line and the footer. Bold SHALL
mark headings, figures and totals only.

#### Scenario: Status line
- **WHEN** the Performance view shows its status line with the valuation date and the cost basis
- **THEN** the line uses the faint level and the label size, below the secondary level of the column headers.

### Requirement: Readable contrast
Every emphasis level SHALL keep a contrast of at least 4.5:1 against the surfaces it is used on, in the light and
the dark theme. Chart colours SHALL keep their own rules.

#### Scenario: Faint on a card
- **WHEN** faint text is shown on the card surface in the dark theme
- **THEN** its contrast against that surface is at least 4.5:1.

### Requirement: Tokens before values
A new page element SHALL use the existing tokens for colour, type size, spacing, radius, control height and shadow
and the existing building blocks: controls, cards, chips, tabs, disclosure, tiles. A new token or building block
SHALL be added to this guide and to `:root` with a light and a dark value before it is used.

#### Scenario: New emphasis colour
- **WHEN** an element would need a grey between two levels
- **THEN** it uses one of the three levels, or the guide adds a level first.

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
