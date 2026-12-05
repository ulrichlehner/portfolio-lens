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
The page SHALL change its layout only at these widths, because media queries cannot read tokens: 640 px (the lead comparison
stacks; as a container query: two columns of the breakdown tables get narrow), 700 px (the top bar wraps, taller on touch screens),
1100 px (two panes; below it the lead card puts its chart under the text) and 1280 px (overview cards in pairs), and at
a height of 960 px together with 1100 px width (treemap and bars shown together, chart tabs hidden). A new breakpoint
SHALL be added here before it is used.

#### Scenario: New narrow layout
- **WHEN** a card needs its own layout on phones
- **THEN** it uses the 640 px breakpoint, or this guide adds a breakpoint first.
