## MODIFIED Requirements

### Requirement: Touch screens
On a touch screen (`pointer: coarse`) tabs and controls SHALL be at least 40px high (`--ctl-h`), with the top bar
grown to fit, the info hint SHALL be at least 24px, and text inputs SHALL use at least 16px text so the browser does
not zoom in on focus. A row that scrolls sideways SHALL scroll only sideways and SHALL NOT pass the swipe to the page,
and on narrow screens a tab row that does not fit SHALL show a previous and a next button, each disabled while its end is reached, and SHALL fade out only at an edge where more tabs follow. An opened info hint SHALL stay
inside the window.


#### Scenario: Swiping the period tabs on a phone
- **WHEN** the user swipes the period tabs sideways or up and down on a phone
- **THEN** the row moves only sideways, and an up or down swipe scrolls the page.

#### Scenario: Info hint at the right edge
- **WHEN** the user opens an info hint near the right edge of a phone screen
- **THEN** its text moves left so that it stays fully on screen.

### Requirement: Guide building blocks

#### Scenario: Section tabs at their end
- **WHEN** the person scrolls the classic section tabs to the last tab on a phone
- **THEN** the next button is disabled and the right edge does not fade.
