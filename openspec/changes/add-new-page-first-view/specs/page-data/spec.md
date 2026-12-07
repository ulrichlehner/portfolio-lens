# Spec Delta

## ADDED Requirements

### Requirement: Gap level
For each period with a benchmark comparison and a known usual swing, the page data SHALL hold the gap level the page
shows: the difference, the usual swing and the level. The schema version SHALL be 1.1.0.

#### Scenario: Clear gap
- **WHEN** the lead card of a period reads the gap as clearly behind
- **THEN** that period in the page data has the same level, with the difference and the swing it was read from.
