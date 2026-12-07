## MODIFIED Requirements

### Requirement: Atomic output
The pages, the page data (`lens-data.json`) and the status file SHALL be replaced atomically, so that a reader never sees a partial file. The pages and the page data SHALL be written together from the same inputs. A failed run SHALL leave the previous pages and page data in place and SHALL record the failure and its time in the status file.

#### Scenario: PP closed during the day
- **WHEN** a run fails because PP is not reachable
- **THEN** the previous pages and page data remain, and the status file records the failure, its time and the time of the last successful run.

#### Scenario: Files after a run
- **WHEN** a run succeeds
- **THEN** the output directory holds `index.html`, `lens-classic.html`, `lens-data.json` and `status.json`, and the first three carry the same `generatedAt`.
