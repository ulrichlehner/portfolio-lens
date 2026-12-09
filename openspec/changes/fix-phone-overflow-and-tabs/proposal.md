# Proposal: No sideways scrolling on phones, and a tab row that shows it scrolls

## Why

On a phone the page can be dragged sideways. In "How am I doing?" two parts are wider than the screen at every phone
width: the chart readout below "How €100 grew" (a wrapping column grows to its longest line) and the marker of the
hero scale (moved with a transform on a full-width layer). Long fund names make it worse: the readout then reaches
twice the screen width.

Long names also stretch rows. With names like "… UCITS ETF (Acc) EUR Hedged Distributing Share Class", rows in
"Every holding", "Your bets" and the holding picker of "Try it" grow to eight or ten lines, and the axis labels of the
gap charts run into each other at 320 px.

The view tabs show one or two of five views on a phone. Only a fade hints that more follow, and a fade alone is easy to
miss. Current guidance agrees: edge fades help but are not enough on their own; hidden scrollbars leave mouse users
stuck; previous and next buttons work, but only when their state is right: a button that still looks active at the end
of the row makes people tap and think the page is broken.

## What Changes

- **No sideways page scroll.** No view, in any state, is wider than the screen from 320 px up, in light and dark. A
  browser test checks it at 320 and 375 px with long synthetic names.
- **Long names in rows.** Names in table and list rows show at most two lines and end with "…"; the full name stays in
  the accessible text and as a tooltip. Headings and sentences still wrap in full. Axis labels that would touch are
  thinned out.
- **Tab row on phones and tablets** (below 1040 px, where the tabs have their own row):
  - a previous and a next button at the ends of the row, shown only when the tabs do not fit;
  - a button is disabled (dimmed, not clickable) as soon as its end is reached, and its state follows every scroll,
    tap, swipe and resize;
  - a fade only on a side where more tabs follow;
  - a button moves to the next tab that is not fully visible; tabs snap gently;
  - the open view's tab is scrolled into view on load and on every change, moving only the row, never the page;
  - the scrollbar stays hidden; keyboard users reach every tab with Tab, and a focused tab scrolls into view, so the
    buttons are for pointer and touch only and stay out of the tab order.
- **Classic page.** Its section tabs and its period tabs get the same buttons, states and fade. It has no sideways
  page scroll today; its browser check is added too.

## Capabilities

### Modified Capabilities
- `new-page`: page shell (tab row on narrow screens), and a requirement for no sideways scroll with long names.
- `page-design`: touch screens (the classic tab rows get buttons, not only a fade).

## Impact

- Users see it on phones and tablets only; desktop is unchanged. A fix release (`fix(page): …`).
- Code: `web/src/components/Masthead.svelte`, a small shared scroll-row helper, `GrowthChart.svelte`,
  `Hero.svelte`, row styles in the views; classic `job/src/page/style.ts` and its view script. Guide steps that point
  at the section tabs are checked.
- Tests: a new Playwright check for page width and the tab buttons; unit test for the button state logic; classic
  page smoke test.
- Docs: `docs/design-system.md` (the tab row pattern).
