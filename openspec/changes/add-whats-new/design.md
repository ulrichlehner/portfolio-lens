# Design

## Context

The page guide (`openspec/specs/page-guide/spec.md`) has the Guide button and menu, a tour with spotlight ring and
popover, and a state in local storage (`portfolio-lens.guide`: welcomed, step, seen version). Content is written in
Java (`Guide`, `GuideTexts`) and embedded in `lens-data.guide`; `GuideScript` shows it. Tour targets are `#id` or
`[data-guide="…"]`, and `GuidePageTest` checks that each has its element. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:**
- Reuse the tour's ring and popover and the existing badge and chip styles: no new building block or token.
- Make adding an entry one line of data plus a test that fails when its element is missing.

**Non-Goals:**
- Ordering entries by release version, or any server-side knowledge of what a user has seen.

## Decisions

### D1 Seen ids, not versions
An entry is new when its id is not in the stored `known` list. *Alternative:* compare the entry's release version with
the last seen page version. Rejected: the version of a feature is unknown when its PR is written (the release workflow
picks it from the commit types), and a dev or release-candidate build would compare wrongly. The stored version stays,
as the guide spec requires, but nothing depends on it.

### D2 Entries as data with a date
`GuideTexts.WhatsNew` lists `{id, added (ISO date), view, target, title, text}`, newest first. The page writes them into
`lens-data.guide.news` with the page's generation date. The script filters: not known, `added` at most 180 days
before generation, target present; then takes the first five. Dates come from the PR that adds the entry; a test checks
that they are valid dates, not in the future of the build, ids unique and kebab-case.

### D3 First use
When `welcomed` is false at load, the script adds all current ids to `known` before anything is shown. A user who
updates from a page without the guide is a first-time user of the guide and gets the welcome card instead of a list.

### D4 Marker, badge and panel
- The marker is a `button.new-mark` appended by the script into the target element (or, for elements that hold
  controls such as `#grouping`, placed next to it), styled as the existing chip with the accent outline. The page itself
  carries no markers, so a page without scripts shows nothing.
- The count on the Guide button reuses the `.count` badge of the Signals tab.
- The panel reuses the concept panel's list, with "Show me" per entry and a "Mark all as seen" button in its foot.
- "Show me" reuses `showStep` with a one-step list; Done/Close marks the entry known.

### D5 Storage format
`{"v":1,"welcomed":…,"step":…,"seen":…,"known":["whats-new",…]}`. `known` keeps only ids that are still in the page's
list plus at most 50 others, so it never grows without bound. Parsing drops non-string ids.

### D6 Project rule and first entry
`AGENTS.md` rule 10 grows: a `feat` PR that users can see adds a what's new entry. The first entry is `whats-new`
itself, on `#guide-btn`, so users who already had the guide see the feature at work.

## Risks / Trade-offs

- [A feature PR forgets its entry] → the rule in `AGENTS.md` and the `pr` checklist; it is a soft rule, as no test can
  tell a visible feature from an internal one.
- [An entry's element disappears later] → `GuidePageTest` fails, and the entry is removed or moved.
- [Markers inside tables or headings shift layout] → the marker is inline and small; checked in the browser at desktop
  and 375px widths.

## Migration Plan

None. Stored states without `known` parse as an empty list; a user with `welcomed` true then sees the first entry.
