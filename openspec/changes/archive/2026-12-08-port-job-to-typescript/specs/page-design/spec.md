## MODIFIED Requirements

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
