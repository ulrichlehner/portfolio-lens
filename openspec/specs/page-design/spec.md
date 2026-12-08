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

#### Scenario: Key figures of the lead card
- **WHEN** the lead card shows the comparison table and the largest drivers
- **THEN** the verdict, the headline row and the driver amounts are bold, and the second row, the list headings and the sources are regular.

#### Scenario: Names in a list
- **WHEN** the Signals card on the Overview lists signals
- **THEN** each instrument name is regular in `--fg` and the kind of signal is a label in `--muted`, with no bold in the list.

### Requirement: Readable contrast
Every emphasis level SHALL keep a contrast of at least 4.5:1 against the surfaces it is used on, in the light and
the dark theme. Chart colours SHALL keep their own rules.

#### Scenario: Faint on a card
- **WHEN** faint text is shown on the card surface in the dark theme
- **THEN** its contrast against that surface is at least 4.5:1.

### Requirement: Colour and type tokens
`:root` SHALL define the colour and type tokens:
- colours: surfaces, text levels, accent, state colours and data colours, each with a light and a dark value;
- type: sizes `--fs-*`, families `--font` and `--font-mono`, line heights `--lh-1` (1) to `--lh-5` (1.45).

#### Scenario: Dark theme
- **WHEN** the page is shown in the dark theme
- **THEN** every colour token takes its dark value from `:root`.

### Requirement: Size, layer and motion tokens
`:root` SHALL define the size, layer and motion tokens:
- spacing `--sp-1` to `--sp-4` (4, 8, 16, 32 px), radii `--r`, `--r-l`, `--r-pill`, control height `--ctl-h`, `--shadow`;
- widths: the page `--w-page`, the info hint `--w-hint`, table columns `--w-*`;
- layers: `--z-head` (sticky table heads), `--z-hint` (info hints), `--z-tool` (toolbar), `--z-bar` (top bar);
- motion: `--dur-1` and `--ease`.

#### Scenario: Toolbar layer
- **WHEN** the toolbar overlaps a sticky table head
- **THEN** the toolbar lies above it, because `--z-tool` is above `--z-head`.

### Requirement: Tokens before values
A new page element SHALL use the existing tokens and building blocks (controls, cards, chips, tabs, disclosure, tiles).
A new token or building block SHALL be added to this guide and to `:root` before it is used; a colour token has a light
and a dark value. Colours outside the token blocks SHALL NOT be written as hex, `rgb()`, `rgba()`, `hsl()` or `hsla()`,
in CSS, in TypeScript or in the page script. Treemap tiles and their legend take their colours from `--c-direct` and
`--c-indirect`.

#### Scenario: New emphasis colour
- **WHEN** an element would need a grey between two levels
- **THEN** it uses one of the three levels, or the guide adds a level first.

#### Scenario: Treemap tile colour
- **WHEN** a company is held 50 % directly
- **THEN** its tile is the even mix of `--c-direct` and `--c-indirect`, and the page holds no hex value for it.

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

### Requirement: Text on a state tint
Text on a state background SHALL use the tinted levels `--good-fg`/`--good-muted` or `--bad-fg`/`--bad-muted` in
place of `--fg` and `--muted`, and every text level used there SHALL keep 4.5:1 contrast in both themes.

#### Scenario: Faint text on a tint
- **WHEN** text that is faint elsewhere is shown on `--good-bg` or `--bad-bg`
- **THEN** it uses `--muted`, whose contrast there is at least 4.5:1 in both themes.

#### Scenario: Tinted text
- **WHEN** the lead card carries the `--bad-bg` tint
- **THEN** its body text uses `--bad-fg` and its labels `--bad-muted`, each at least 4.5:1 on the tint in both themes.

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

### Requirement: Row stripes
Tables with more than five data rows SHALL give every other data row the background token `--row-alt`, with a light
and a dark value distinct from `--hover`. Detail rows, group headings and total rows SHALL NOT count; a detail row
SHALL take the stripe of its row, and group headings and total rows SHALL NOT be striped. Text on stripes SHALL keep
4.5:1.

#### Scenario: Instrument with an open detail
- **WHEN** a row of the Performance table is opened to show its detail
- **THEN** the detail row takes the stripe of its row and the rows below keep their alternation.

### Requirement: Space above headings
A heading SHALL sit closer to the content it introduces than to the content before it: the space above a heading
SHALL be at least twice the space below it and more than the space between the rows before it. A block heading SHALL
have `--sp-4` above it. A heading inside a block, such as a signal kind, SHALL have `--sp-4` above it after rows and
`--sp-3` after its block's own heading or legend. The first heading in a card SHALL have no extra space above it.

#### Scenario: Signal kinds
- **WHEN** the Signals view lists "Behind benchmark" and then "Behind portfolio" in the Performance card
- **THEN** "Behind portfolio" is `--sp-4` below the last "Behind benchmark" row and close above its own rows.

### Requirement: Touch screens
On a touch screen (`pointer: coarse`) tabs and controls SHALL be at least 40px high (`--ctl-h`), with the top bar
grown to fit, the info hint SHALL be at least 24px, and text inputs SHALL use at least 16px text so the browser does
not zoom in on focus. A row that scrolls sideways SHALL scroll only sideways and SHALL NOT pass the swipe to the page,
and on narrow screens a tab row SHALL fade out at the edge where more tabs follow. An opened info hint SHALL stay
inside the window.

#### Scenario: Swiping the period tabs on a phone
- **WHEN** the user swipes the period tabs sideways or up and down on a phone
- **THEN** the row moves only sideways, and an up or down swipe scrolls the page.

#### Scenario: Info hint at the right edge
- **WHEN** the user opens an info hint near the right edge of a phone screen
- **THEN** its text moves left so that it stays fully on screen.

### Requirement: Guide building blocks
The guide SHALL use two new building blocks: the popover (a card with `--shadow`, `--r-l` and an arrow toward its
element) and the term marker (a dotted underline in `--muted`, solid in `--fg` on hover and focus). The accent SHALL
mark only the guide's main action, never data.

#### Scenario: Contrast
- **WHEN** the popover text and the term marker are measured in the light and the dark theme
- **THEN** text reaches at least 4.5:1, and the ring and marker at least 3:1 against their background.

#### Scenario: Popover on a phone
- **WHEN** a tour step is shown on a screen 375px wide
- **THEN** the popover stays fully inside the window and its buttons are at least `--ctl-h` high.

### Requirement: Guide tokens
The tokens `--scrim` (the dimmed page around the spotlight) and `--ring` (the spotlight outline) SHALL have a light and
a dark value in `:root`. The layer `--z-guide` SHALL lie above `--z-bar`. Guide motion SHALL use `--dur-1` and `--ease`.

#### Scenario: Spotlight in the dark theme
- **WHEN** the tour shows a step in the dark theme
- **THEN** the scrim and ring use their dark values, and the spotlit element keeps its own colours.

### Requirement: Breakpoints
The page SHALL change its layout only at the widths 640, 700, 1100 and 1280 px, and at a height of 960 px together with
a width of 1100 px, because media queries cannot read tokens. A new breakpoint SHALL be added here before it is used.

#### Scenario: Phone width
- **WHEN** the page or the breakdown table container is narrower than 640 px
- **THEN** the lead comparison stacks, and two columns of the breakdown tables get narrow (a container query).

#### Scenario: Top bar
- **WHEN** the window is narrower than 700 px
- **THEN** the top bar wraps, and it is taller on touch screens.

#### Scenario: Two panes
- **WHEN** the window is at least 1100 px wide
- **THEN** the page shows two panes; below that width the lead card puts its chart under the text.

#### Scenario: Wide screen
- **WHEN** the window is at least 1280 px wide
- **THEN** the overview cards stand in pairs.

#### Scenario: Tall screen
- **WHEN** the window is at least 1100 px wide and 960 px high
- **THEN** the treemap and the bars are shown together, and the chart tabs are hidden.

#### Scenario: New narrow layout
- **WHEN** a card needs its own layout on phones
- **THEN** it uses the 640 px breakpoint, or this guide adds a breakpoint first.
