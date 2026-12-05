## MODIFIED Requirements

### Requirement: Tokens before values
A new page element SHALL use the existing tokens for colour, type size, font family, line height, spacing, radius,
control height, shadow, widths, layers and motion, and the existing building blocks: controls, cards, chips, tabs,
disclosure, tiles. The tokens on `:root` are:
- colours: surfaces, text levels, accent, state colours and data colours, each with a light and a dark value;
- type: sizes `--fs-*`, families `--font` and `--font-mono`, line heights `--lh-1` (1) to `--lh-5` (1.45);
- spacing `--sp-1` to `--sp-4` (4, 8, 16, 32 px), radii `--r`, `--r-l`, `--r-pill`, control height `--ctl-h`,
  `--shadow`;
- widths: the page `--w-page`, the info hint `--w-hint`, table columns `--w-*`;
- layers: `--z-head` (sticky table heads), `--z-hint` (info hints), `--z-tool` (toolbar), `--z-bar` (top bar);
- motion: `--dur-1` and `--ease`.

A new token or building block SHALL be added to this guide and to `:root` before it is used; a colour token has a
light and a dark value. Colours outside the token blocks SHALL NOT be written as hex, `rgb()`, `rgba()`, `hsl()` or
`hsla()`, in CSS, in Java or in the page script. Treemap tiles and their legend take their colours from `--c-direct`
and `--c-indirect`.

#### Scenario: New emphasis colour
- **WHEN** an element would need a grey between two levels
- **THEN** it uses one of the three levels, or the guide adds a level first.

#### Scenario: Treemap tile colour
- **WHEN** a company is held 50 % directly
- **THEN** its tile is the even mix of `--c-direct` and `--c-indirect`, and the page holds no hex value for it.

## ADDED Requirements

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
