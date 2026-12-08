# Proposal: Exit status 75 when the file is not open in PP

## Why

Today `check` and `run` exit with 69 when PP is not reachable, the token is rejected, the API is
incompatible, or the file is not open. A host that runs Lens next to PP cannot tell the temporary state
(PP restarted and the file is not open yet) from a real failure (a wrong token) without reading log
text, which is not part of the interface. A host that treats 69 as a failure restarts Lens in a loop
until someone opens the file.

## What Changes

- `check` and `run` exit with 75 (`EX_TEMPFAIL` in sysexits) when PP answers and accepts the token, but
  the file to read is not open or not enabled for the REST API: the configured file is missing from the
  files PP offers, PP offers no file, or PP answers 409 file-not-open during the run.
- 69 keeps the other PP cases: not reachable, token rejected, refused, incompatible API, and several
  files without a configured one.
- A failed run with 75 still records the failure in `status.json`.

## Capabilities

### Modified Capabilities
- `lens-job`: a separate exit status for a file that is not open.

## Impact

- Interface: a new exit status value, so a minor release. Hosts that treat every nonzero status as a
  failure behave as before.
- Code: `ExitStatus`, file selection in `LensRun`, `Main.check`. Docs: `docs/configuration.md`,
  `docs/releases.md`.
