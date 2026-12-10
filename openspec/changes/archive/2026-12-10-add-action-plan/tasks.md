# Tasks

## 0. Decisions (Ulrich)
- [x] 0.1 Approve the exception to "measurements, never advice" for actions; ADR in `docs/adr/`.
- [x] 0.2 Approve the README notice sentence; glossary terms "plan", "step" and "exit rule".
- [x] 0.3 Pick the order option: order list (Ulrich, 2026-12-10).

## 1. Page data
- [x] 1.1 Check REST v1 for shares, price and cash; ISIN, shares, price per holding (schema 1.x, additive), golden files.
- [x] 1.2 Month-end price index per holding from the interval returns; highest price kept across runs in `highs.json`; golden files.

## 2. Plan and rules
- [x] 2.1 `web/src/lib/plan.ts`: plan tree (groups, targets, bands, maximums), scenarios, default plan from core and bets, localStorage, save and load file; unit tests.
- [x] 2.2 Exit rules for bets: stop, take profit, time limit instructions; replay on month-end prices; whipsaw count; unit tests.
- [x] 2.3 `web/src/lib/actions.ts`: the rules of D3, merged per holding; a unit test per scenario.

## 3. View
- [x] 3.1 "What should I do?": verdict, your bets (rule, status, order), steps, scenario compare, plan tree editor (mobile-first), new money, when; opens a step in "Try it".
- [x] 3.2 Order list: copy, print, CSV.
- [x] 3.3 Browser tests (no layout shift, no sideways scroll at 320 px, axe light and dark).

## 4. Docs and evidence
- [x] 4.1 README (preview, notice if approved) and `docs/` (the view, the plan, the rules).
- [x] 4.2 Screenshots from synthetic data only for the PR.
- [ ] 4.3 A run against a real PP on the owner's machine (output stays in `scratch/`); left to the owner after the merge.
