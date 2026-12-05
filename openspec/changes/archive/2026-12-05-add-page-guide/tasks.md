# Tasks

## 1. Tokens and building blocks

- [x] 1.1 Add `--scrim` and `--ring` (light and dark) to `:root` in `Style.java` and to the page design spec; add popover, menu and term marker styles from tokens only, with reduced motion and `pointer: coarse` rules; verify `StyleTest` passes with `scripts/dev.sh test StyleTest`
- [x] 1.2 Measure contrast of popover text, ring and term marker in light and dark (WCAG 2.2 AA) and record the result in the PR

## 2. Guide content in Java

- [x] 2.1 Write the 18 concept texts in `GuideTexts.java` (D7), checked against `docs/calculations.md`; add `Guide` with the concept list; test that every concept has a name, at most four sentences, and no advice words (`GuideTest`)
- [x] 2.2 Add a "How to read this view" note to each of the seven views, covering its main charts and tables, with worked examples from the page models (largest company, signal count, funds, coverage) and a general fallback; test on the synthetic whole-page run (`GuidePageTest`)
- [x] 2.3 Build the tour steps (one to three per view) and write them into `lens-data` as `guide.steps`; add `data-guide` targets in `PageWriter` and the sections; test that every step has a target in the fixture page

## 3. Page markup

- [x] 3.1 Add the Guide button and menu to the top bar, the welcome card slot on the Overview, the Concepts list below the views and the "How to read" disclosures; test the markup and the no-script output in `PageViewsTest`
- [x] 3.2 Mark terms once per card in headings, column headers and lead card labels as links to `#concept-<id>`; test that headers keep their sort attributes and each concept is reachable

## 4. Guide script

- [x] 4.1 Add `GuideScript` with pure functions on `Lens.guide`: state read/write with storage fallback, version hand-over (`previousVersion`), step filtering, resume; Node tests in the dev image cover each spec scenario of state, resume and missing targets
- [x] 4.2 Add menu, welcome card, ring, popover placement, keyboard (arrows, Escape, focus return) and concept popovers on terms (no sort on header terms)
- [x] 4.3 Check in the browser pane with `lens-page` and the fixture page: first use, Later, tour through all views, resume, Done, Escape, keyboard only, light and dark, 375px and desktop; attach screenshots to the PR

## 5. Docs and rules

- [x] 5.1 Update `README.md` and `docs/how-it-works.md` ("The page") with the Guide button, the welcome card, and that the guide stores only its own state in the browser; verify links work
- [x] 5.2 Add one line to the project rules in `AGENTS.md`: a page change that adds, moves or renames a view element updates the guide steps and texts

## 6. Integration and delivery

- [x] 6.1 Run `scripts/dev.sh test` and `scripts/dev.sh package`, one after the other, and attach the result
- [x] 6.2 Run `sh .agents/scripts/secret-scan.sh` and check the diff for personal data (fixtures and screenshots synthetic only) before each commit
- [x] 6.3 Commit on `feat/add-page-guide` with a `feat:` message and open the PR into `main` (`pr` skill) once the user authorizes it

## Workflow follow-up

- Archive the change after the PR is merged.
- Propose `add-whats-new`: "New" markers and notes from `Lens.guide.previousVersion`, plus a release rule that every user-visible feature adds a what's-new entry.
