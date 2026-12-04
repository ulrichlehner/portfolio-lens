## ADDED Requirements

### Requirement: Company identity across listings
Companies whose ISINs the public legal entity register links to the same legal entity identifier SHALL count as one
company wherever the look-through's companies are used: the Breakdown, the fund overlaps, the review signals and the
risk budget. The merged company SHALL carry the name and attributes of its listing with the largest value and SHALL
name its other listings. Values SHALL be added, not changed.

#### Scenario: Two share classes
- **WHEN** a fund holds 600 of class A shares and another fund 400 of class C shares of one company, and the register links both ISINs to the same identifier
- **THEN** the Breakdown shows one company of 1,000 with the name of the class A listing, its detail names the class C listing, and the two funds overlap in that company.

#### Scenario: Depositary receipt
- **WHEN** a depositary receipt and the home share are linked to the same identifier
- **THEN** they count as one company.

#### Scenario: No register link
- **WHEN** the register has no record for one of two listings of a company
- **THEN** the two listings stay separate companies.

#### Scenario: Register switched off
- **WHEN** `LENS_REGISTER_LOOKUP` is `false`
- **THEN** no companies are merged.
