# Proposal: Switch to the new page

## Why

All five views of the new page are built ("How am I doing?", "What drove it?", "What do I own?", "Is my approach
worth it?", "Try it"), but people still open today's page first, because a run writes it as `index.html` and the new
page only as the preview `lens-next.html`. The new page answers the questions people ask in plain words; today's page
stays useful for the details the new page leaves out (all signals, data quality, every fund's holdings, every
grouping, the full Strategy tables, the guided tour). This change makes the new page the page Lens opens with, keeps
today's page one click away, and documents the switch with a before and after report.

## What Changes

- A run writes the new page as `index.html` and today's page as `lens-classic.html`, both with the same page data and
  the same `generatedAt`. `lens-next.html` is no longer written; a leftover one from an earlier run is removed.
- Without the web build (a jar built without `web/`), a run writes today's page as `index.html`, as it does now, and
  logs why.
- The new page gets a page footer on every view: the independence notice, the Lens version and when the page data was
  made, and a link "Details on the classic page" to the matching view of today's page.
- Today's page links back to the new page in its header ("New page").
- Project rules and docs follow: the page design rules (tokens, light and dark, accessibility) name `web/` for the
  new page; the guide rule applies to the classic page. README, configuration, how-it-works, releases and
  development docs name `index.html` as the new page and `lens-classic.html` as the classic one.
- The pull request carries a before and after report: every view of today's page next to the view of the new page that
  answers its question, phone and desktop, light and dark, rendered from the same synthetic page data. No real
  portfolio data appears in the report.

## Capabilities

### Modified Capabilities
- `new-page`: from preview to main page; the page footer; the link to the classic page.
- `lens-job`: the files a run writes.
- `page-data`: parity is checked against the classic page.

## Impact

- Java: the page writer and the page data writer swap file names; tests for the files a run writes and for the
  fallback without the web build. No new requests, no change to `lens-data.json` or `status.json`.
- Web: the page footer and the classic link; browser tests.
- Hosting: anything that links `lens-next.html` should link `index.html` instead; the release notes say so.
- Versioning: the look of `index.html` is not part of the public interface, so this is a `feat` (minor release).
- Not in this change: porting the classic page's details into the new page, removing the classic page, the guided
  tour on the new page.
