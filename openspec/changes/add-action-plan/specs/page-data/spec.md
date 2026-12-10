## ADDED Requirements

### Requirement: Shares and prices
The page data SHALL carry, for each held instrument, its ISIN when PP knows one, the number of shares and the last
price with its date, and the cash of the portfolio's accounts when PP reports it, as an additive schema version.

#### Scenario: Fund held
- **WHEN** a fund is held with 12.5 shares at a last price of 98.40
- **THEN** its entry carries `shares` 12.5, `price` 98.40 and the price date.
