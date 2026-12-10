## MODIFIED Requirements

### Requirement: Page shell
The page SHALL show the six views in this order: "How am I doing?", "What drove it?", "What do I own?", "Is my
approach worth it?", "Try it", "What should I do?". A view that is not built yet SHALL be marked as coming and not open. The page SHALL
offer a theme switch with dark, automatic and light, where automatic follows the system, and SHALL keep the choice.
When the view tabs do not fit their row, the row SHALL scroll sideways, SHALL show a previous and a next button at
its ends, and SHALL fade only at an end where more tabs follow. A button SHALL be disabled while its end is reached,
SHALL keep its place and size while the row scrolls, and its state SHALL follow every scroll and resize. The open
view's tab SHALL be scrolled into view, moving only the row.

#### Scenario: Theme
- **WHEN** a person picks dark
- **THEN** the page turns dark and stays dark after a reload, whatever the system setting.

#### Scenario: Tabs on a narrow phone
- **WHEN** the page opens "How am I doing?" on a 320 px wide screen
- **THEN** the previous button is disabled, the next button is enabled, and the row fades at its right end only.

#### Scenario: End of the tab row
- **WHEN** the person taps the next button until the last tab is fully visible
- **THEN** the next button is disabled and the previous button is enabled.

#### Scenario: Extra tap at the end
- **WHEN** the person taps the next button once more after the last tab is fully visible
- **THEN** nothing happens: the open view stays the same and no tab is followed.

#### Scenario: Tabs fit
- **WHEN** all view tabs fit their row
- **THEN** neither button nor fade is shown.

## ADDED Requirements

### Requirement: What should I do?
The view "What should I do?" SHALL show first a verdict (nothing to do, or the number of steps), then the steps with
their rules, tax and before and after figures, the split of new money, what makes the next step due, the order list
and the plan editor, in an equal-height grid that is one column on phones. A step SHALL open in "Try it" with that
trade.

#### Scenario: Open a step
- **WHEN** the person taps "Try it" on the step "Sell €2,400 of Fund A"
- **THEN** "Try it" opens with Fund A, sell and €2,400.
