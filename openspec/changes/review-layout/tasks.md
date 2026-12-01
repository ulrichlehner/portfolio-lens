## 1. Preparation

- [x] 1.1 Check that `default-benchmark` (pull request #32) is merged; rebase `feature/review-layout` onto `main`
- [x] 1.2 Capture the current Review view of the synthetic sample (`PerformancePageTest.testSamplePageForTheBrowser`) as the before state, in `scratch/` only

## 2. Design system

- [x] 2.1 Add the disclosure building block to `Style` and its header doc (D6): chevron, hover row, focus ring, reduced motion
- [x] 2.2 Replace `td>details>summary::before`, `.toggle::before` and the status list summaries with the disclosure block
- [x] 2.3 Add the data tokens `--c-share`, `--c-share-2` and `--c-cost` with light and dark values (D7)
- [x] 2.4 Tests in `StyleTest`: every new token has a dark value, no text triangle remains, the disclosure rules use tokens only

## 3. Review structure

- [x] 3.1 Write one card per group with its kinds and the muted line for kinds without a signal or not evaluated (D1)
- [x] 3.2 List each kind with its count or "not evaluated" in the tiles, and point the tiles at the group cards (D2)
- [x] 3.3 Move the rule of a kind into `details.hint` next to the heading and remove `details.rule`
- [x] 3.4 Tests in `ReviewPageTest` and `PageViewsTest`: cards in group order, empty kinds only in the muted line, tile lines, rule hint, anchors of chips still resolve

## 4. Rows and charts

- [x] 4.1 Rows: subject with `data-sub` context line, bold value, fixed chart column, chevron; lot rows name shares and purchase date (D3)
- [x] 4.2 Track names via `data-tracks` for behind benchmark, behind portfolio and return for risk
- [x] 4.3 One labelled axis per kind from the kind's domain, with ticks as background layers (D4)
- [x] 4.4 One legend per card with colour samples; remove the prose chart keys (D5)
- [x] 4.5 Use `--c-share`, `--c-share-2` and `--c-cost` for shares and costs (D7)
- [x] 4.6 Tests in `ChartsTest` and `ReviewPageTest`: axis labels match the domain, the lot chart labels 0 and −10%, track names, legend entries per card, aria-label unchanged in content

## 5. Size and verification

- [x] 5.1 Run the large portfolio test with every kind firing; verify below 30,000 elements and 3 MB, apply the D8 fallback if not, and record the size in design.md
- [x] 5.2 Run `scripts/dev.sh test` and `scripts/openspec validate review-layout --strict`
- [x] 5.3 Check the synthetic sample in the browser: rows scan in one line each, chevron turns, hover and focus visible, no row moves when a row or hint opens, no sideways scroll at 800 px, no console errors
- [ ] 5.4 Run `scripts/dev.sh run` against the local PP, open the page with `scripts/dev.sh page`, and ask the user to check the light and dark theme
- [x] 5.5 Update the README description of the Review view

## 6. Delivery

- [x] 6.1 Scan the diff for personal data, commit as `feat(page): ...`, push `feature/review-layout` and open a pull request into `main` only after the user authorizes it
- [ ] 6.2 Run `scripts/dev.sh clean`
