# Design: Exit status 75 when the file is not open in PP

## Decisions

- **D1 One mapping.** `ExitStatus.of(PpException)` maps the kind `FILE_NOT_OPEN` to 75 and every other
  PP failure to 69. `check`, the portfolio read and the performance read all use it.
- **D2 What counts as not open.** The kind `FILE_NOT_OPEN` now also covers the two cases that file
  selection detects: the configured file is missing from `/v1/files`, and `/v1/files` is empty. PP
  lists only files that are open and enabled, so both mean the file is not available yet. A configured
  name with a typo looks the same; `check` names the enabled files in its message.
- **D3 Stays 69.** Several enabled files without `LENS_PP_FILE`, an alias that matches several files,
  and a 404 at a file endpoint keep 69: they need a change of configuration, or point at an
  incompatible PP.
