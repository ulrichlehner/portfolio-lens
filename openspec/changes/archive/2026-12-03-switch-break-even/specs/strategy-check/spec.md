## MODIFIED Requirements

### Requirement: Keep or switch a fund
For each held fund, in one table, the view SHALL show the tax a sale today would cost, less tax already paid on the
fund's deemed income, the yearly running-cost difference to the benchmark, and for 5 and 10 years the break-even:
the yearly excess after the fund's costs at which keeping and switching end equal, both sides selling at the end.
The benchmark return assumed SHALL be the middle return of the cost drag, else 0%, and SHALL be named.

#### Scenario: Break-even
- **WHEN** a fund worth 20,000 has unrealized gains of 4,000, the rate is 25%, its TER is 0.6%, the benchmark's 0.2%, and the middle return is 6% a year
- **THEN** a switch costs 1,000 in tax now and saves 0.4% a year, and keeping does better unless the fund trails the benchmark by more than about 0.27% a year over 5 years and 0.24% a year over 10 years.

#### Scenario: Flat benchmark
- **WHEN** the same fund is shown and the middle return is 0% a year
- **THEN** the break-even is 0.00% for 5 and for 10 years, because keeping only postpones the tax.

#### Scenario: No return range
- **WHEN** the benchmark's history is too short for the range of returns
- **THEN** the break-even assumes a benchmark return of 0% and the view says so.

#### Scenario: Tax prepaid on deemed income
- **WHEN** a fund has unrealized gains of 1,000 at a rate of 27.5% and paid 150 of tax on deemed income without a sale or dividend
- **THEN** a switch costs 125 in tax now.

#### Scenario: No gain to tax
- **WHEN** a fund has no unrealized gain
- **THEN** a switch costs no tax now and the break-even is 0.00% for 5 and for 10 years.
