# Spec Delta

## ADDED Requirements

### Requirement: Disclosure control
Every element of the page that opens and closes in place SHALL use one disclosure control of the design system: a
drawn chevron at a fixed position of the row that turns when the element is open, a hover background on the whole
clickable row and a visible focus ring for the keyboard. It SHALL work without scripts where the element is a
native disclosure, and SHALL use the existing tokens in the light and the dark theme.

#### Scenario: Review row and table row
- **WHEN** the user moves the pointer over a Review signal row and then over an expandable row of the Funds table
- **THEN** both rows show the same hover background and the same chevron, and opening either turns its chevron.

#### Scenario: Keyboard
- **WHEN** the user reaches a disclosure with the Tab key
- **THEN** it shows the focus ring and opens with Enter or Space.
