# UI checklist

Use it to set up tokens, and before you report UI work as done. Each item prevents a common defect.

## Tokens

- [ ] Colour: surfaces, text (normal, muted, faint), border, accent, focus, and status (success, warning, error, info) kept apart from the brand accent.
- [ ] Accent split by role when one colour cannot pass every pair: non-text (3:1), text (4.5:1), and fill under text (4.5:1).
- [ ] Typography: font families with full fallback stacks, a size scale of at most about 12 steps, line heights, letter spacing, weights.
- [ ] Font sizes in `rem`, none in `px`: `grep -rnE 'font(-size)?:[^;]*[0-9]px' src` finds nothing, and the size tokens and the root (`html`) hold no `px` either.
- [ ] Fluid sizes (websites): `clamp(min, base + slope, max)` in the size tokens, never in a component. Slope in `vw` = (max − min) / (widest − narrowest page) × 100; base = min − slope × narrowest page / 100, in `rem`. The largest value is at most 2.5 times the smallest, so readers can still double the text with browser zoom. Line height is a plain number, tighter for large text.
- [ ] Spacing: a primitive scale on a 4 px grid, plus role tokens: inset, inline gap, stack gap, group gap, section gap. Breaks in running text (paragraph, block, heading by level) scale with the body text size.
- [ ] Layout: container widths, header height, scroll offset for anchor jumps.
- [ ] Breakpoints: 3 to 5 named ones. Code that needs them (JS, native) reads the same source, or a check proves they match.
- [ ] Every number with a visual effect in script (offsets, thresholds, durations) reads a token.
- [ ] Radius, elevation, z-index, motion durations and easings.
- [ ] Stylesheets outside the token source (docs, email, print) are listed in the design brief, so a primitive change reaches them.

## Accessibility (WCAG 2.2 AA, every theme)

- [ ] Text contrast at least 4.5:1, large text and UI parts at least 3:1, including hover, focus and selected states. Automated page scans miss these states; check the token pairs.
- [ ] Focus ring visible and solid (not translucent), at least 3:1. It also shows in forced-colours mode. Non-text parts (icons, switch tracks, pressed states) at least 3:1 too.
- [ ] Everything works with the keyboard; overlays trap focus, close with Escape and return focus.
- [ ] Targets at least 24 x 24 px; aim for 44 x 44 px on touch.
- [ ] No information by colour alone. One `h1` per page; headings in order. Zoom is never disabled.
- [ ] Forms: every field has a label; errors are tied to their field and announced.
- [ ] The scan ran on one page of every layout, with all entrance animations finished. See [pitfalls.md](pitfalls.md).
- [ ] Under reduced motion nothing moves that is not needed.

## Layout and loading

- [ ] Mobile first. No horizontal scroll at 320 px on any page. Long words and URLs wrap; grid columns can shrink below their content.
- [ ] No layout shift: media has dimensions or an aspect ratio; web fonts swap in with metric-matched fallbacks, never block text.
- [ ] Theme set before first paint; the platform knows it (for example CSS `color-scheme`), so native controls match.
- [ ] Text over images keeps its contrast (a scrim or solid surface behind it).
- [ ] Large elements animate only cheap properties (on the web: `transform`, `opacity`).

## Pitfall check, by part

Run the groups for the parts your change touches, and name them in your report. Each item is a defect that came back in real projects; the cause and the fix are in [pitfalls.md](pitfalls.md).

**Styles and layout**

- [ ] `undefined-vars.sh` lists nothing new: every custom property in use exists.
- [ ] Every page type and component that a changed selector matches was looked at.
- [ ] Widths between phone and desktop checked (600, 768, 900, 1024 px, phone landscape), and 1 px on each side of a changed breakpoint.
- [ ] The left edge, title height and card rows line up, also with the other pages. No lone last item, no word broken in a headline.
- [ ] Font size, weight or typeface changed: the longest real title fits at 320 px, just above each breakpoint and at 1920 px. At 200% browser zoom, and with the browser's font size set to 24 px, the text is clearly larger and nothing is cut off.
- [ ] No code, price, date or short label splits inside in a card, list row or drawer, checked with the longest real value.
- [ ] The rendered text was read: no words glued together, none split apart.

**Header, menu, dialog, toast**

- [ ] On a real iPhone: the status bar stays see-through, and an open menu shows no page behind the browser's bars. If you have no phone, say so.
- [ ] The bar is right in each state: at the top, scrolled, hidden, back again; and after reload, back and an anchor link to the middle of the page.
- [ ] Logo and links do not move when the bar changes its look. The blur survives every fade.
- [ ] Open and close with keyboard and touch: focus returns, no ring around the page, nothing scrolls behind.
- [ ] Toast, cookie notice, bottom bar and menu do not cover each other.

**Motion and loading**

- [ ] Each animated property has one owner, and nothing keeps its last value after the animation.
- [ ] First visit, second visit, reload at the top, reload further down, and back were each tried.
- [ ] Pointer moved 1 px back and forth at the element's edge, then quickly in and out: a hover animation starts once and runs to its end.
- [ ] With script blocked, with slow images and with a skipped page transition, all content still shows.
- [ ] After hiding the tab for a while, motion runs smoothly.

**Colour and themes**

- [ ] Lines, shadows, strokes, `::selection` and text on tints are visible in every theme.
- [ ] Images, logos and the browser tab icon work on light and dark.

**Controls and forms**

- [ ] Fast repeated taps, taps at the edge and a slow press all work.
- [ ] Scrolling rows show that more follows, and the selected item is in view.
- [ ] A failed send is stored and reported, and no input is lost.

**Text, tables, data, media**

- [ ] Tried with 0, 1 and many items, and with the longest real name at 320 px.
- [ ] Shown numbers agree with each other. No invented facts, no copy that goes stale.
- [ ] Every crop shows the subject. Photos carry no location data.

**Titles, URLs, build**

- [ ] Every page type has its title, description, canonical address and share image; previews are `noindex`.
- [ ] Old addresses arrive in one redirect. A real visit shows up in the analytics.
- [ ] The host's own build of the pull request is green, and the change was seen on its preview.

## Before you report

- [ ] Checks pass: token contrast, `literals.sh` (colours and spacing), `undefined-vars.sh`, `spacing-check.js`, accessibility scan, overflow.
- [ ] The UX check in [ux.md](ux.md) passes.
- [ ] Screenshots at 375 px and desktop, every theme, reduced motion on; once more with the spacing overlay.
- [ ] For a change to an existing UI: before and after screenshots, and the user's OK for each visible change.
