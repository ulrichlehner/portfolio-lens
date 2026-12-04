## ADDED Requirements

### Requirement: Risk limit settings
The settings `LENS_LIMIT_DRAWDOWN`, `LENS_LIMIT_TRACKING_ERROR` and `LENS_LIMIT_COMPANY` SHALL each take an optional
percentage greater than 0 and at most 100, with a decimal point, for example `12.5`. A value outside that range or
not a number SHALL stop the run with a configuration error that names the setting. Without a setting there SHALL be
no limit and no default. The `check` command SHALL name each limit that is set with its value, and the limits that
are not set.

#### Scenario: Invalid limit
- **WHEN** `LENS_LIMIT_DRAWDOWN` is `0`
- **THEN** the run stops with a configuration error naming `LENS_LIMIT_DRAWDOWN`.

#### Scenario: Limit with a comma
- **WHEN** `LENS_LIMIT_COMPANY` is `7,5`
- **THEN** the run stops with a configuration error naming `LENS_LIMIT_COMPANY`.

#### Scenario: Check command
- **WHEN** `lens check` runs with `LENS_LIMIT_TRACKING_ERROR` set to `5` and the other two limits not set
- **THEN** it reports the tracking error limit of 5% and that the drawdown and company limits are not set.
