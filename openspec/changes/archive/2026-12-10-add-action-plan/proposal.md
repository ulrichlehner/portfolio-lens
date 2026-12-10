# Proposal: "What should I do?": concrete buy and sell steps from your own plan

## Why

Lens tells a person how the portfolio did, what it holds and what a trade would change. It stops short of the
question people actually bring to it: what should I do now? When should I sell, when should I buy, and what? Today
the person has to read five views and the signals, and turn them into trades by themselves.

Lens has every figure needed for a concrete answer already: the value, lots and gains of each holding, the fund
fees, the look-through to companies and lines of business, the core and the bets, how each bet did against the
benchmark and whether that can be told from luck, the tax of a sale and the break-even of a switch. What it lacks is
a statement of what the person wants. With that, "what to do" becomes arithmetic: the trades that bring the portfolio
back to the person's own plan, at the lowest tax and fees.

## The rule this changes

Lens is built on one principle today: it shows measurements and consequences, never advice. The specs
`review-signals` ("Signals are measurements, not advice"), `strategy-check` ("Measurements and conditions only"),
the glossary ("signal ... Never advice") and the README all say so. This change keeps that principle for every
existing view and adds one place that does propose trades: **actions**. An action is a buy or a sell that follows a
rule of the person's own plan, and it always names that rule. Lens never proposes a trade that no rule of the plan
asks for, and never proposes a security the person neither holds nor named.

This needs Ulrich's decision, and so do the README notice (see Impact) and how far order placement goes (see
design D7).

## What Changes

- **Your plan.** The person sets, in the page, a short plan:
  - a target mix as a tree of groups, as deep as the person wants (design D2a). Each group holds holdings or
    other groups and has a target share of its parent with a band, or only a maximum, or neither. A core-satellite
    plan, for example: "Base 80 % ± 5" with "World 80 %" and "Emerging markets 20 %" inside it, and "Satellite 20 %
    ± 5" with "Themes" (two theme funds, at most 8 %), "Sector tilt" and "Chip Co" (at most 5 %) inside it;
  - several named scenarios: the person keeps more than one plan ("80/20 today", "70/30 more bets", "Core
    only") and sees side by side what each one would need: the steps, the tax and the fees a year;
  - limits: largest company through all funds (default 5 % of the money), largest line of business (default 25 %),
    smallest position worth keeping (default 0.5 %);
  - how to deal with tax: prefer new money over sales (default on), and the yearly tax-free amount if any.
  - **exit rules for each bet** (see below).
  A first plan is filled in from today's mix, with the core and the bets as Lens already sorts them (`LENS_CORE`,
  `LENS_BETS`) as the two top groups, so the view works before the person changes anything. The plan stays in
  the browser and can be saved as a file and loaded again. Nothing is sent.
- **Exit rules for bets.** A bet is a position the person holds to beat the market, such as a single share. For
  each bet the person picks, from presets or by hand, when to get out:
  - **protect gains:** a trailing stop, for example "sell when it falls 20 % from its highest price since I bought";
  - **cap the loss:** for example "sell when it is 15 % below what I paid";
  - **take profit:** for example "sell half when it is up 50 %";
  - **time limit:** for example "after 24 months, sell if it is behind the benchmark".
  For each rule Lens gives a precise instruction: the stop price to place as a standing order with the broker today,
  and, on every run, whether to raise it ("Raise your stop for Chip Co to €118.40, its high is now €148.00"). A stop
  order at the broker sells even between Lens runs; Lens tells the person where to put it.
  To help pick a rule, Lens shows what each preset would have done on this holding's own history (sell date, price,
  result and tax against holding until today), marked as hindsight, and how often a stop that close is hit by the
  holding's normal swings.
  For a bet without a rule, the view shows the choices and their consequences side by side (hold, sell now, move it
  into the benchmark: tax, losses that could offset gains this year, what the bet earned against the benchmark so
  far) and asks the person to pick a rule. It does not pick one.
- **A new view "What should I do?"** (sixth tab, `#do`), mobile-first, equal-height grid:
  - **Verdict first:** "Nothing to do" or "3 steps bring you back to your plan", with the date of the data.
  - **Your bets:** each bet with its rule, its status ("Stop at €118.40, 12 % below today's price") and the order to
    place or change.
  - **Steps:** each step is one trade: "Sell €2,400 of Fund A", "Buy €2,400 of Fund B", with the rule that asks for
    it ("Satellite is 31 % of your money, your plan says 20 % ± 5"), the tax it costs, the fees it changes, and the
    figures before and after, computed the way "Try it" computes them. A step opens in "Try it" with one tap.
  - **New money:** "Put your next €500 into ..." split so that buying alone moves the mix toward the plan, without a
    sale and without tax.
  - **When:** each step says why it is due now: a band is crossed, a limit is exceeded, there is cash, a fund costs
    more than switching to the benchmark would over 10 years, a loss could offset gains before the year ends. When
    nothing is due, the view says what would make a step due (for example "when bets pass 25 %").
  - **Order list:** the steps as orders to type into the broker: ISIN, name, buy or sell, amount, about how many
    shares at the last price, and a suggested limit. Copy, print or download as CSV.
  - **Honesty lines:** one line that Lens does not time the market and why (the gap levels show that most
    differences are within the usual swings); one line that the steps follow the person's plan and are not personal
    investment advice.
- **Page data (schema 1.x, additive):** per holding its ISIN, the number of shares and the last price; the cash in
  PP's accounts if the REST API gives it. No new requests to providers.
- **Classic page: unchanged.**

## Capabilities

### New Capabilities
- `action-plan`: the plan, the rules that turn it into steps, and the order list.

### Modified Capabilities
- `new-page`: the sixth view and its place in the shell.
- `page-data`: ISIN, shares and last price per holding; cash.

## Impact

- Users: a new view; nothing else on the page changes. A `feat` release.
- Rules and docs that change with Ulrich's OK: the glossary gains "action" (a trade that follows a rule of the
  person's plan); `review-signals` and `strategy-check` stay as they are; the README notice gains one sentence
  ("Portfolio Lens is not investment advice. Its steps follow rules you set.") — the notice is kept word for word
  and copied into every release, so this is Ulrich's call. An ADR records the decision.
- Code: web only for the view and the plan (`web/src/lib/plan.ts`, `actions.ts`, the view, tests); job: three fields
  in the page data and golden files.
- Not in this change: placing orders with a broker (design D7, a later change at most); proposing securities the
  person does not hold or name; any change to how PP is read (GET only stays).
