## ADDED Requirements

### Requirement: Main page
A run SHALL write the new page as `index.html` and today's page as `lens-classic.html`: each one HTML file with its
scripts, styles, fonts and the page data inside, that loads nothing from the internet, both from the same inputs. A run
SHALL write no `lens-next.html` and SHALL remove one left by an earlier run.

#### Scenario: Opened from disk
- **WHEN** `index.html` is opened from the file system without a network
- **THEN** the "How am I doing?" view shows the figures of the page data.

#### Scenario: Classic page beside it
- **WHEN** a run succeeds
- **THEN** the output directory holds `index.html` (the new page) and `lens-classic.html` (today's page), and no
  `lens-next.html`.

#### Scenario: No web build
- **WHEN** Lens runs from a build without the web app
- **THEN** it writes today's page as `index.html`, no `lens-classic.html`, and logs why.

### Requirement: Page footer
Every view of the new page SHALL end with the same footer: the independence notice, the Lens version and the date the
page data was made, and a link to the classic page's view that answers the same question. The classic page SHALL link
back to the new page from its header.

#### Scenario: From a view to the details
- **WHEN** a person on "What do I own?" follows "Details on the classic page"
- **THEN** `lens-classic.html` opens on its Breakdown view.

#### Scenario: Back
- **WHEN** a person on the classic page follows "New page"
- **THEN** `index.html` opens.

## REMOVED Requirements

### Requirement: Self-contained preview page
**Reason**: The new page is no longer a preview; it is written as `index.html` (Requirement: Main page).
**Migration**: Open or link `index.html` instead of `lens-next.html`; today's page is `lens-classic.html`.
