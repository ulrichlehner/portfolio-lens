# Tasks

## 1. Entries in Java

- [x] 1.1 Add `GuideTexts.WhatsNew` (id, added date, view, target, title, text) with the first entry `whats-new` on `#guide-btn`, and the labels (What's new, Show me, Mark all as seen, New); verify with `GuideTest`: ids unique and kebab-case, valid dates not after the build, at most three sentences, no advice words
- [x] 1.2 Write the entries and the generation date into `lens-data.guide.news`; verify in `GuidePageTest` that every entry's element is on the synthetic page

## 2. Script

- [x] 2.1 Extend `G.parse`/`G.serialize` with `known` (strings only, pruned per D5) and add `G.unseen(news, known, generated, has)` (180 days, element present, at most five, newest first) and the first-use rule; Node tests cover the spec scenarios "After an update", "Long break", "First opening" and the stored fields
- [x] 2.2 Add the New markers, the count on the Guide button, the What's new menu item and panel with "Show me" and "Mark all as seen", reusing ring, popover and badge; verify in the browser pane on the synthetic page with a stored state that lacks the first entry

## 3. Style and accessibility

- [x] 3.1 Style the marker from existing tokens (chip with accent outline, 24px high on touch screens like the info hint); verify `StyleTest` and measure the marker's contrast in light and dark (WCAG 2.2 AA)
- [x] 3.2 Check keyboard use (marker, menu, panel) and the layout at desktop and 375px in the browser pane; attach screenshots to the PR

## 4. Docs and rules

- [x] 4.1 Update `docs/how-it-works.md` (The guide) with What's new and the stored seen ids; verify links
- [x] 4.2 Extend `AGENTS.md` rule 10: a `feat` PR that users can see adds a what's new entry

## 5. Integration and delivery

- [x] 5.1 Run `scripts/dev.sh test` (includes the package) and attach the result
- [x] 5.2 Run `sh .agents/scripts/secret-scan.sh` on the diff and check it for personal data before each commit
- [x] 5.3 Commit on `feat/add-whats-new` (with the archive of `add-page-guide`) and open the PR into `main` once the user authorizes it

## Workflow follow-up

- Archive the change after the PR is merged.
