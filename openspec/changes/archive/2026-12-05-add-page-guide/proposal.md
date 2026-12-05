# Proposal

## Why

The Lens page answers many questions in seven views, with terms such as look-through, excess return, time-weighted
return, IRR, tracking error, drawdown and overlap. A user who meets the page for the first time does not know where to
start, what each view answers, or how to read a treemap or a table of signed percentage points. The page explains
little in place today: a few info hints and tooltips. Users need a guide inside the page that teaches the concepts on
their own numbers, on first use and whenever they want it again.

## What Changes

- A **Guide** button in the top bar opens the guide menu: start the tour, open the concepts, open "How to read" for the
  view on screen. It is always available.
- On first use a small **welcome card** on the Overview offers the tour ("Start tour", "Later"). It never blocks the
  page. The page remembers in the browser that the card was answered and does not show it again.
- A **guided tour** moves step by step through the views. Each step switches to its view, puts a spotlight on one
  element and says in a few sentences what it answers and how to read it. The user can go back, go on, skip, and
  resume later at the same step. It works with the keyboard and with a screen reader.
- **Concept explainers**: about 18 key terms are explained in plain words, each with a short example. Marked terms on
  the page open their explanation in place. A Concepts panel lists all terms.
- **How to read**: each main chart and table gets a "How to read" note with a worked example built from the user's
  own numbers (for example the largest company and the funds that hold it).
- The guide keeps the last version the user has seen, so the later change `add-whats-new` can mark new features.
- Without scripts the concepts and "How to read" notes stay readable as text; the tour and the welcome card need the
  script.

## Out of scope

- "What's new" markers for new features: the follow-up change `add-whats-new`.
- Languages other than English.
- Investment advice: the guide explains what a figure means, never what to buy or sell.
- Analytics or any request to a server: the guide runs only in the page and stores only its own state in the browser.
- Video, animation libraries or third-party tour libraries.

## Capabilities

### New Capabilities
- `page-guide`: the guide of the Lens page: guide button and menu, welcome card on first use, guided tour, concept
  explainers, "How to read" notes, and the guide state kept in the browser.

### Modified Capabilities
- `page-design`: new tokens and building blocks for the guide: the spotlight scrim and ring, the guide popover and the
  concept term marker, each with a light and a dark value.

## Impact

- Code: `src/main/java/io/portfoliolens/page/` - new `GuideScript` (inline script part), new `Guide` (tour steps,
  concepts, "How to read" texts with the user's numbers), `PageWriter` (button, card, term markers, notes),
  `Style` (tokens and styles), `Texts` (all guide texts).
- Tests: Java tests for the generated markup and texts; Node tests in the dev image for the tour logic and the stored
  state, as for the existing page scripts.
- Docs: `README.md` and `docs/how-it-works.md` mention the guide.
- No new dependency, no new request, no change to settings or to `status.json`.
