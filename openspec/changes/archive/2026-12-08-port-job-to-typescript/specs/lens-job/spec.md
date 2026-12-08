## MODIFIED Requirements

### Requirement: Logging
The job SHALL log to standard error with one line per event: run start, skip, counts of requests and pending work, warnings and the result. Logs SHALL NOT contain amounts, quantities or holdings names; instrument identifiers MAY appear at debug level only.

#### Scenario: Normal run log
- **WHEN** a run completes at the default log level
- **THEN** the log names the number of funds, provider requests, pending lookups and the output file, and no amount or holding name.

#### Scenario: Requests by type
- **WHEN** a run made provider and register requests
- **THEN** one INFO line counts them by type (fund composition, company profile, classification search, revenue split, GLEIF register) with found, not found and failed answers, without identifiers.

#### Scenario: Debug level
- **WHEN** `LENS_LOG_LEVEL` is FINE
- **THEN** each provider and register request logs one FINE line with its type, outcome, HTTP status and the ISIN it asked for, and each company lookup put on hold logs one FINE line with the next attempt; no URL, header or other query value is logged.
