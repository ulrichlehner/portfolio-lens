# Spec Delta

## MODIFIED Requirements

### Requirement: Guide state stays in the browser
The guide SHALL keep its state (welcome answered, tour step, last seen page version, ids of the what's new entries seen)
only in the browser's local storage, under one key, and SHALL store no figure, name or identifier of the portfolio.
When the browser refuses storage the guide SHALL still work for the open page and show the welcome card again on the
next opening.

#### Scenario: No portfolio data stored
- **WHEN** the user has taken the tour, opened three concepts and seen two what's new entries
- **THEN** the stored guide state holds only the answered flag, the tour step, the page version and the two entry ids.

#### Scenario: Storage blocked
- **WHEN** the browser blocks local storage and the user activates "Later"
- **THEN** the card hides for the open page, no error is shown, and the card returns on the next opening.

## ADDED Requirements

### Requirement: What's new entries
The page SHALL carry a list of what's new entries, each with a stable id, the date it was added, its view, its element,
a title and at most three sentences. An entry SHALL explain a feature the user can see, and never advise.

#### Scenario: Entry with its element
- **WHEN** a page is written with an entry for the risk budget card
- **THEN** the page holds the entry's id, date, view, title and text, and the risk budget card is on the page.

### Requirement: Unseen entries
An entry SHALL count as new when its id is not among the seen ids, it was added at most 180 days before the page was
generated, and its element is on the page. At most five entries SHALL count as new at once, newest first.

#### Scenario: After an update
- **WHEN** the user has seen the entries a and b and opens a page with the entries a, b and c
- **THEN** only c counts as new.

#### Scenario: Long break
- **WHEN** the user opens a page with an unseen entry added 200 days before the page was generated
- **THEN** the entry does not count as new and is not marked.

### Requirement: First use marks nothing new
When the guide state holds no answer to the welcome card, every current entry SHALL be stored as seen and none SHALL be
marked, so that the welcome card alone introduces the page.

#### Scenario: First opening
- **WHEN** a user opens a page with three entries in a browser without guide state
- **THEN** the welcome card is shown, no New marker or count is shown, and the three ids are stored as seen.

### Requirement: New markers
The element of each new entry SHALL show a small "New" marker that is a button, operable by keyboard. Activating it
SHALL explain the entry in a popover next to the element and store the entry as seen; the marker SHALL then disappear.

#### Scenario: Open a marker
- **WHEN** the user activates the New marker on the risk budget card
- **THEN** the entry's title and text appear next to the card, and after a reload the marker is gone.

### Requirement: What's new in the Guide menu
While entries are new, the Guide button SHALL show their number, and its menu SHALL offer "What's new". It SHALL open a
panel listing the new entries, each with "Show me", and "Mark all as seen". "Show me" SHALL switch to the entry's
view, spotlight its element, explain it and store it as seen.

#### Scenario: Show me
- **WHEN** the user opens What's new and activates "Show me" on an entry of the Strategy view
- **THEN** the Strategy view is shown, the element is in the spotlight with the entry's text, and the count drops by one.

#### Scenario: Mark all as seen
- **WHEN** the user activates "Mark all as seen"
- **THEN** all markers and the count disappear, and "What's new" leaves the menu.

#### Scenario: Nothing new
- **WHEN** no entry is new
- **THEN** the Guide button shows no count and the menu has no "What's new".
