## MODIFIED Requirements

### Requirement: Parity with the page
Every figure that the classic page (`lens-classic.html`, or `index.html` in a build without the new page) shows for a
synthetic portfolio SHALL be derivable from its page data. A test SHALL compare them and fail on a figure that the
page shows and the page data lacks.

#### Scenario: Complete page data
- **WHEN** the parity test reads the classic page and the page data of the large synthetic portfolio
- **THEN** it finds every figure of the page in the page data.
