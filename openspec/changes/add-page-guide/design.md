# Design

## Context

The page is one static HTML file written by `PageWriter`, opened from `file://` or from the loopback server of
`lens-page`. Its inline script has parts: `ViewScript` (views and address), `Script` (Breakdown) and
`PerformanceScript` (periods). Explanations today are a few `details.hint` info hints and `title` tooltips. The page
uses no browser storage yet. All styles come from tokens in `Style.CSS` (`:root`, with a dark block); this change builds on the named tokens of
`name-ui-tokens` (layers `--z-*`, motion `--dur-1`/`--ease`, no `rgba()` outside the token blocks). Page scripts are
tested in Node in the dev image (`PageLogicTest`, parity tests). See proposal.md for the motivation and
`specs/page-guide/spec.md` for the behaviour.

## Goals / Non-Goals

**Goals:**
- One small script part for the guide, no library, works from `file://` and offline.
- Texts and the user's worked examples are written in Java, so they are tested and readable without scripts.
- A stable hook for `add-whats-new`: the last seen version and a way to point at an element.

**Non-Goals:**
- A general tour framework. The guide knows only this page.
- Changing the content or layout of existing views beyond term markers, "How to read" disclosures and `data-guide`
  attributes.

## Decisions

### D1 Content in Java, behaviour in the script
`Guide` (Java) builds the concept list, the "How to read" notes (with the user's numbers from the page models) and the
tour steps. Concepts and notes are written as HTML, so they work without scripts. The tour steps go into the existing
`lens-data` JSON as `guide.steps: [{id, view, target, title, text}]`. `GuideScript` only shows, moves and stores.
*Alternative:* texts in the script. Rejected: not testable in Java, not readable without scripts, two places for texts.

### D2 Targets by id or `data-guide` attribute
A tour target is an element id that already exists (`#perf-cost`, `#review-tiles`) or a `data-guide="<id>"` attribute
added in `PageWriter` and the sections. A step whose target is missing or hidden
is left out before counting (spec: step without its element). A Java test checks that every step id has a target in
the fixture page. *Alternative:* CSS selectors in the steps. Rejected: they break silently when markup changes.

### D3 Spotlight as one ring element
One fixed `div.guide-ring` is placed over the target's bounding box; its `box-shadow: 0 0 0 100vmax var(--scrim)`
dims the rest. No clone, no copy of the target, so the target keeps its colours and stays readable for a screen
reader. The ring has `pointer-events:none`, so the page behind stays usable while the tour runs. Position updates on resize and scroll in
one `requestAnimationFrame`. *Alternative:* an SVG mask overlay. Rejected: more code, the same result.

### D4 Popover and menu are non-modal dialogs
The popover is `role="dialog"` with `aria-labelledby` its title and the focus moved into it; it is not modal, so the
page stays readable (spec: tour is accessible). Placement: below the target, else above, else centred at the bottom of
the window; it is clamped into the window. The guide menu is a button with `aria-expanded` and a list of buttons.
*Alternative:* `<dialog>.showModal()`. Rejected: it makes the page inert, which hides the spotlit element from
assistive technology.

### D5 Terms are links to the concept list
The terms are marked after the page is written (`Guide.markTerms`), from a list of exact header and heading texts,
and also in the period variants the script builds later. A renamed header fails `GuidePageTest`.

A marked term is `<a class="term" href="#concept-irr">IRR</a>`. Without scripts it jumps to the concept in the list at
the end of the page. With scripts it opens the concept in a popover next to the term and stops the event, so a header
term never sorts its column. A table header is marked in every table that has it; a heading or lead card term only at its first place.

### D6 State in `localStorage`, guarded
Key `portfolio-lens.guide`, value `{"v":1,"welcomed":true,"step":6,"seen":"1.28.0"}`. Every read and write is in
`try/catch`; on failure the state lives in memory for the open page (spec: storage blocked). On load the script reads
`seen` into `Lens.guide.previousVersion`, then writes the page version from `lens-data.version`. Only these fields are
stored (spec: no portfolio data stored). Pages opened from `file://` share one storage per browser, which is the wanted
"per browser" behaviour; pages from the loopback server have their own.

### D7 Concept set
Eighteen concepts, first draft: look-through, direct and indirect holding, exposure share, fund overlap, composition
date, coverage, benchmark, excess return, percentage points, time-weighted return (TTWROR), IRR, contribution,
drawdown, volatility, tracking error, fund costs (TER), risk budget, signals. Texts are new, short, and agree with
`docs/calculations.md`; a test checks that each concept is reachable from at least one marked term or the panel.

### D8 Testing
Java: markup and texts (button, card, `data-guide` targets, notes with fixture numbers, no-script output, no advice
words such as "buy" or "sell" in guide texts). Node: the guide logic as pure functions on `Lens.guide` (state parse
and merge, step filtering, resume, version hand-over), like the existing parity tests. Browser: `lens-page` with the
fixture page, light and dark, 375px and desktop, keyboard only; contrast measured (`ui-design` skill).

## Risks / Trade-offs

- [The tour goes stale when views change] → D2 test fails when a target disappears; the `versioning` rules and a line
  in `AGENTS.md` ask page changes to update the guide.
- [Worked examples could show amounts in screenshots or docs] → docs and tests use the synthetic fixture only.
- [Too many term markers make the page noisy] → once per card, only in headings, headers and lead card labels.
- [Storage shared by all `file://` pages] → the key is namespaced and holds no portfolio data.

## Migration Plan

No data or settings migrate. A user with an older page sees the welcome card once after updating. Rollback: revert
the PR; the stored key is then unused and harmless.
