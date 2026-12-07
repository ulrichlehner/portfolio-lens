---
status: accepted
date: 2026-12-07
---

# Build the page from a page data file; the job moves to TypeScript after the new page

## Context and problem

Lens writes one self-contained `index.html` from Java: the figures, the wording and the markup are built in the same
code (about 12,000 lines in `page/`). A new page with interactive what-ifs needs the figures as data, and a leaner job
needs a way to replace the Java code without changing a single figure. How should the page get its data, and what
happens to the Java job?

## Considered options

1. Keep building the page in Java (do nothing).
2. A small server with a REST API that the page queries.
3. The job writes a versioned page data file next to the page; a static page reads it. The job stays Java until the
   new page ships, then moves to TypeScript (Deno) one module at a time.
4. As option 3, but the job stays Java for good.

## Decision

Chosen option: 3, because a static file needs no server, no login and no open port, so the hosting stays as it is,
and the page data with its golden files is the yardstick a port must meet.

- The page data (`lens-data.json`, schema version 1) holds facts only: numbers, identifiers, dates and states,
  never wording or markup. Amounts are in major units, returns and shares are fractions.
- Golden files of the synthetic portfolios and a parity test against today's page guard every figure.
- A module moves to TypeScript only when its page data equals the Java output on every golden file. Java is removed
  after the last module.

### Consequences

- Good: the page and the job can change on their own; what-ifs run in the browser from the same facts; no server to
  secure.
- Good: a changed figure shows as a changed golden file in the pull request.
- Bad: for a while Lens writes the page and the page data from Java and keeps both in step.
- Bad: the page data of a large portfolio is about 11 MB (1.6 MB compressed), more than today's page; the new page
  may need a leaner format, which is a new schema version.

## More information

- OpenSpec change `add-page-data-contract` (`openspec/changes/add-page-data-contract/`).
