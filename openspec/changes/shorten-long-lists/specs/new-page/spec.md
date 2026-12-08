## ADDED Requirements

### Requirement: Long lists
"Every holding" in "What drove it?" and "Your bets" in "Is my approach worth it?" SHALL show their first 10 rows in
the chosen order when they have more than 12, with a button that names the full count and opens the rest, and that
closes them again. "Every holding" SHALL keep the choice in the address.

#### Scenario: Many holdings
- **WHEN** a period has 150 holdings
- **THEN** "Every holding" shows 10 rows and a button "Show all 150 holdings".

#### Scenario: Few holdings
- **WHEN** a period has 12 holdings
- **THEN** all 12 rows show and there is no button.
