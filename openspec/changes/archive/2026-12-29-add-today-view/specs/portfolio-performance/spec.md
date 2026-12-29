## ADDED Requirements

### Requirement: Periods up to today
For the figures of today Lens SHALL evaluate the last price day, 1 week, 1 month, year to date, 1 year and the time
since the first trade, each closing on the holdings valuation date, whatever the comparison date is. The last price day
SHALL be the newest day for which holdings that make up at least half of the value have a price of that day or later.

#### Scenario: One price from the weekend
- **WHEN** the valuation date is a Sunday, one holding with 5% of the value has a price of that day and all others have prices of Friday
- **THEN** the last price day is Friday.

### Requirement: Return a year of funds and shares
Lens SHALL compute the internal rate of return of the funds and shares together from their purchases, sales, dividends,
fees and taxes on their dates and today's value. It SHALL give no figure for less than a year of history, with trade
warnings, or without a unique solution, and SHALL keep the reason.

#### Scenario: One purchase
- **WHEN** 1,000 EUR were invested exactly two years of 365 days ago and are worth 1,210 EUR today, without other flows
- **THEN** the return a year is 10%.

#### Scenario: Trade warning
- **WHEN** PP reports a trade warning for one instrument
- **THEN** there is no return a year, and the reason names the incomplete trades.
