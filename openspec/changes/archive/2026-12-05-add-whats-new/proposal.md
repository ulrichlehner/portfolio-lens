# Proposal

## Why

Lens gains features with most releases, but a user who updates sees the same page and does not notice what changed. The
page guide (change `add-page-guide`) now teaches what is there; it does not yet point at what is new. Users need a
short, quiet hint at new features after an update, explained in place, which goes away once seen.

## What Changes

- The page carries a list of **what's new** entries. Each names a feature, the element it lives in, the view, a title
  and up to three sentences.
- After an update, an entry the user has not seen yet marks its element with a small **New** marker. Activating the
  marker explains the feature in a popover next to it and marks it as seen.
- The **Guide** button shows the number of unseen entries, and its menu gets **What's new**: a list of the unseen
  entries, each with "Show me" (switch to its view, spotlight the element, explain it) and "Mark all as seen".
- On first use nothing is marked new: all current entries count as seen, and the welcome card does the introduction.
- Entries older than 180 days before the page was generated are no longer marked, so a user returning after a long
  break is not flooded. At most five entries are marked at once, newest first.
- The guide state in the browser also keeps the ids of the entries the user has seen. It still holds nothing of the
  portfolio.
- A project rule: every pull request with a `feat` the user can see adds a what's new entry, and a test checks that each
  entry has its element on the page.
- The first entry announces "What's new" itself, on the Guide button.

## Out of scope

- A changelog or release notes inside the page: the GitHub releases page stays the full list.
- Entries for fixes or internal changes.
- Notifications outside the page (mail, system notifications).
- Showing what's new to users who never opened a page with the guide.

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `page-guide`: the stored guide state also holds the seen entry ids; new requirements for what's new entries, New
  markers, the What's new menu item and panel, first use, the age and count limits.

## Impact

- Code: `src/main/java/io/portfoliolens/page/` - `GuideTexts` (entries and labels), `Guide` (entry list, marker slots,
  embedded data), `GuideScript` (unseen entries, markers, badge, panel), `Style` (marker and badge from tokens).
- Tests: `GuideTest` (entry rules), `GuidePageTest` (every entry has its element), Node tests for the unseen logic.
- Docs: `docs/how-it-works.md` (The guide), `AGENTS.md` project rule for new entries.
- No new dependency, request or setting.
