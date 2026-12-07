# Design

## Context

See proposal.md for the motivation. The tracking error exists as `MonthlyReturns.Risk` for the period since the
comparison start, from at least 36 monthly intervals. The lead card's state classes (`good up`, `bad down`, `even`)
are chosen by the sign alone in `OverviewSection`. The page-design spec ties the lead card's background to the state.

## Goals / Non-Goals

**Goals:**

- One function decides the level, and every view calls it.
- No new colour: the neutral lead card uses the plain card tokens, the scale uses existing line and state tokens.

**Non-Goals:**

- A statistical test per period. The level is a reading aid; the Strategy view keeps the test against luck.

## Decisions

1. **One tracking error for all periods.** The tracking error since the comparison start scales to each period by the
   square root of its length. Alternative: a tracking error per period. Rejected, because one year has only 12
   monthly intervals, too few for a stable figure.
2. **Thresholds at 1 and 1.96 usual swings.** One usual swing covers about two of three chance outcomes and gives the
   plain sentence of the explanation; 1.96 is the 95% level the Strategy view already uses. Alternative: user
   settings. Rejected for now, to keep one meaning of each level across installations.
3. **The level applies to the lead card's difference in percentage points**, the returns on the same average capital,
   although the tracking error comes from time-weighted monthly returns. The two differ little, and the level is
   a reading aid. The design names this in the explanation of the calculations page.
4. **A new core class `ExcessLevel`** with the level enum and the function from difference, tracking error and period
   length. `PerformanceInput` carries the tracking error to the page; the sections render words and classes.
5. **The scale is inline SVG built in Java**, like the other page graphics, with a text alternative. It needs no
   script.
6. **The Strategy verdict keeps its sentence on luck** and adds the level in front of it, so both readings stand
   side by side and cannot disagree in words: the level speaks of the gap's size, the sentence of the evidence.

## Risks / Trade-offs

- [A reader takes "about level" for "no difference"] → The verdict keeps the money and the percentage points.
- [A large loss in money on a large portfolio reads calm] → The money figure stays at the same weight as the words.
- [The level changes when the tracking error changes between runs] → Boundaries are inclusive and the scale shows how
  close the marker is to a boundary.
- [Tests assert the old verdict text] → They change with the spec scenarios in this change.
