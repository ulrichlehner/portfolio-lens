## ADDED Requirements

### Requirement: Tax rate setting
The setting `LENS_TAX_RATE` SHALL take a percentage from 0 to 100, with a decimal point, for example `26.375`. A
value outside that range or not a number SHALL stop the run with a configuration error that names the setting.
Without the setting Lens SHALL infer the rate as the benchmark comparison specifies. The `check` command SHALL report
the rate's source, set or inferred, without the portfolio's values.

#### Scenario: Invalid rate
- **WHEN** `LENS_TAX_RATE` is `26,4`
- **THEN** the run stops with a configuration error naming `LENS_TAX_RATE`.

#### Scenario: Check command
- **WHEN** `lens check` runs without `LENS_TAX_RATE`
- **THEN** it reports that the tax rate will be inferred from the bookings.
