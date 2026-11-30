# Spec Delta

## MODIFIED Requirements

### Requirement: Page sections
The page SHALL present its content in five sections in this order: Performance, Review, Exposure, Funds and Data quality. Each section SHALL have a visible heading. The top bar SHALL link to each section, and following a link SHALL show the heading of that section below the bar. Without scripts all five sections SHALL be shown.

#### Scenario: Jump to the funds
- **WHEN** the user activates the Funds link in the top bar while the table of the Exposure section is in view
- **THEN** the page shows the Funds section with its heading visible below the bar.

#### Scenario: Section order
- **WHEN** the page shows a result
- **THEN** the performance summary, value bridge and instrument table come first, the review signals second, the exposure summary, the charts and the table third, the fund table and the overlap matrix fourth, and the coverage bar and the data status fifth.

#### Scenario: No fund held
- **WHEN** the portfolio holds no fund
- **THEN** the Funds section states that no fund is held and shows neither a table nor a matrix.

#### Scenario: No performance data
- **WHEN** the file contains no trade
- **THEN** the Performance section states that there is no performance to show yet, the Review section lists the performance and lot signal kinds as not evaluated, and the other sections are shown as before.

### Requirement: Top bar
The page SHALL show a bar that stays at the top of the viewport while scrolling. It SHALL contain the "Breakdown by" selector, the company search, the links to the five page sections, the generation time and the staleness notice. The Performance section SHALL follow below the bar and SHALL scroll with the page.

#### Scenario: Scrolled down
- **WHEN** the user has scrolled to the end of the table
- **THEN** the grouping selector, the search field and the section links are visible without scrolling back.

#### Scenario: No application link configured
- **WHEN** an application link is configured or not
- **THEN** the bar contains no application link and no placeholder for it.
