## MODIFIED Requirements

### Requirement: Page shell
The page SHALL show the six views in this order: "How am I doing?", "What drove it?", "What do I own?", "Is my
approach worth it?", "Try it", "What should I do?". A view that is not built yet SHALL be marked as coming and not
open. The page SHALL offer a theme switch with dark, automatic and light, where automatic follows the system, and
SHALL keep the choice.

#### Scenario: Theme
- **WHEN** a person picks dark
- **THEN** the page turns dark and stays dark after a reload, whatever the system setting.

## ADDED Requirements

### Requirement: What should I do?
The view "What should I do?" SHALL show first a verdict (nothing to do, or the number of steps), then the steps with
their rules, tax and before and after figures, the split of new money, what makes the next step due, the order list
and the plan editor, in an equal-height grid that is one column on phones. A step SHALL open in "Try it" with that
trade.

#### Scenario: Open a step
- **WHEN** the person taps "Try it" on the step "Sell €2,400 of Fund A"
- **THEN** "Try it" opens with Fund A, sell and €2,400.
