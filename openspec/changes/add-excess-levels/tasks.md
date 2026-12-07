# Tasks

## 1. Level

- [x] 1.1 Add the usual swing and the level in a new core class; verify with a unit test per scenario of "Usual swing" and "Level of a gap" (`scripts/dev.sh test ExcessLevelTest`).
- [x] 1.2 Carry the tracking error and the period lengths to the page input; verify with an existing run test that the value reaches the page model.

## 2. Page

- [x] 2.1 Word the Overview verdict by the level and add the explanation sentence; verify with page tests for the four verdict scenarios of "Overview lead card" and for "Words for a level".
- [x] 2.2 Give the lead card the state background only at the clear level and keep an about-level difference plain; verify with page tests for the scenarios of "State colours" and "Meaning markers", tokens only.
- [x] 2.3 Draw the scale with its text alternative; verify with a page test for both scenarios of "Scale" and for no scale without a usual swing.
- [x] 2.4 Use the level in the Performance excess figure and in front of the Strategy verdict; verify with a page test for "Same level in every view".
- [x] 2.5 Update the guide: the concept for the level, the tour step and "How to read" note of the lead card, and a what's new entry at the top of `GuideTexts.WhatsNew`; verify with `GuidePageTest`.

## 3. Docs

- [x] 3.1 Describe the levels and the usual swing in `docs/calculations.md` and the lead card in `docs/how-it-works.md`; README needs no change because it does not describe the lead card. Verify by reading the rendered Markdown.

## 4. Verification and delivery

- [ ] 4.1 Run `scripts/dev.sh test` and the script tests; all pass.
- [ ] 4.2 Make one run against a local PP and check the level of each period against the figures by hand.
- [ ] 4.3 Scan the diff for personal data (`sh .agents/scripts/secret-scan.sh`), commit on `feat/add-excess-levels` and open the pull request into `main` with the `pr` skill.
