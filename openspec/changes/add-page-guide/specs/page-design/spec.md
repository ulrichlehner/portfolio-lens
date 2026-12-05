# Spec Delta

## ADDED Requirements

### Requirement: Guide building blocks
The guide SHALL use two new building blocks: the popover (a card with `--shadow`, `--r-l` and an arrow toward its
element) and the term marker (a dotted underline in `--muted`, solid in `--fg` on hover and focus). The tokens
`--scrim` (the dimmed page around the spotlight) and `--ring` (the spotlight outline) SHALL have a light and a dark
value in `:root`; the layer `--z-guide` SHALL lie above `--z-bar`. Guide motion SHALL use `--dur-1` and `--ease`. The
accent SHALL mark only the guide's main action, never data.

#### Scenario: Spotlight in the dark theme
- **WHEN** the tour shows a step in the dark theme
- **THEN** the scrim and ring use their dark values, and the spotlit element keeps its own colours.

#### Scenario: Contrast
- **WHEN** the popover text and the term marker are measured in the light and the dark theme
- **THEN** text reaches at least 4.5:1, and the ring and marker at least 3:1 against their background.

#### Scenario: Popover on a phone
- **WHEN** a tour step is shown on a screen 375px wide
- **THEN** the popover stays fully inside the window and its buttons are at least `--ctl-h` high.
