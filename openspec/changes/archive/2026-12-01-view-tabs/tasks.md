## 1. Names

- [x] 1.1 Rename the views to Signals and Breakdown in `Views` and `Texts`, and the grouping heading to "Breakdown by …"; keep every id (D1)
- [x] 1.2 Update the links and texts that name the views, and the tests that expect the old names, including the page title

## 2. Tabs

- [x] 2.1 Give view, period, sub-view and chart tabs one tab block without padding or background pill, aligned to the content edge, without a weight change (D2)
- [x] 2.2 Turn the signal count into the badge with the `--on-accent` token in light and dark, and write no badge without signals (D3)
- [x] 2.3 Add `StyleTest` checks for the tab block and the badge token, and a page test that the badge is absent without signals

## 3. Verification

- [x] 3.1 Run `scripts/dev.sh test`
- [x] 3.2 Check in the browser at 1440 and 800 px, in light and dark: the first tab's text lines up with the heading, no tab moves on select or hover, and the badge reads as a count
- [x] 3.3 Update the README on the view names
- [x] 3.4 Run `scripts/dev.sh clean`
