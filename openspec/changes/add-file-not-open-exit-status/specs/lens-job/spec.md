## MODIFIED Requirements

### Requirement: Exit status
The job SHALL exit with 0 after a successful or skipped run, and with distinct nonzero statuses for configuration errors, PP access or compatibility errors, a file that is not open or not enabled in PP, and output or cache write errors. A file that is not open SHALL exit with 75 from `check` and `run`; PP not reachable, a rejected token and an incompatible API SHALL exit with 69.

#### Scenario: Unwritable output directory
- **WHEN** the output directory cannot be written
- **THEN** the run exits with the output error status and the message names the directory setting.

#### Scenario: File not open
- **WHEN** PP accepts the token but the file in `LENS_PP_FILE` is not among the open and enabled files, or no file is open
- **THEN** `check` and `run` exit with 75, and a failed run records the failure in `status.json`.

#### Scenario: Token rejected
- **WHEN** PP rejects the token
- **THEN** `check` and `run` exit with 69.
