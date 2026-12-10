# Design: "What should I do?"

## Context

The page data already holds what a trade needs: each holding's value (`performance.results[].instruments[]`), the
open lots with entry and current value and the losses elsewhere (`strategy.sales`), the switch tax and break-even
(`strategy.switches`), the fund TERs (`strategy.cost.ters`), the look-through per company and line of business, the
core and bets (`strategy.bets`), the gap levels, and the tax rate. "Try it" (`web/src/lib/trade.ts`) already
computes the effect of one trade. What is missing: what the person wants (the plan), share counts and prices for an
order, and the ISINs.

## Decisions

### D1. Advice only from the person's own rules
An action exists only when a rule of the plan asks for it, and it names that rule and the measured value. Lens never
ranks securities, never forecasts prices, and never proposes a security outside the holdings, the benchmark and the
instruments named in the plan. This keeps Lens a calculator for the person's own plan, like a rebalancing tool,
rather than a stock picker. Existing signals stay measurements; they can feed a rule (a limit), never become a step
on their own.

### D2. The plan lives in the page
The plan is edited in the view, kept in `localStorage`, and can be saved and loaded as a small JSON file. No
configuration file to edit and no server: the page stays static (ADR 0001). The first plan is a tree of two groups, the core and the bets as Lens sorts them today, at today's
shares rounded,
with the default limits, so a person sees a calm "Nothing to do" until they change something. (Alternative: a
`LENS_PLAN` setting like `LENS_BETS`; rejected as default because laypeople do not edit env files. It can be added
later for the hosted run.)

### D2a. A target mix of any shape
The plan is a tree. A node is a group or a holding (by ISIN, or by PP's id without one). A group has a name, a target
as a share of its parent with a band (in percentage points of the parent, default ±5), or only a maximum, or
neither; a holding can carry a maximum and exit rules. Targets of the children with a target add up to 100 % of
their parent; children without a target share what is left. Shares are measured on the money in securities (and
cash, when the person adds a cash group).

Checks run top down: a step at a level only moves money between that level's children, so fixing "Base 80 / Satellite
20" never reshuffles the inside of a group that is in band. Inside a group without targets, money is taken from or
added to the children in proportion to their value, unless a child is above its maximum.

A holding that no node names lands in "Not in your plan" and gets no step; the view lists it so the person can place
it. A plan names holdings the person does not hold yet only as buy targets (for example a second EM fund), never as
suggestions from Lens (D1).

Scenarios: the plan file holds several named trees and marks one as active; the view shows the active one and a
compare table of all of them (steps, tax now, fees a year, largest company, largest line of business). Switching the
active scenario changes nothing outside the page.

### D3. Rules, in this order
1. **Limits** (largest company, largest line of business): sell the holding that adds most to the excess, prefer
   bets over core, and buy core with the money.
2. **Bands**: when a group leaves its band, bring it back to its target, not to the band edge, level by level
   from the top (D2a). A maximum on a group or holding works like a limit.
3. **New money first**: with cash, or a monthly amount the person sets, buy the parts that are under target before
   any sale. A sale is proposed only when new money cannot close the gap within the person's horizon (default 12
   months of the monthly amount).
4. **Small positions**: below the smallest position, propose selling it into core, only when the tax is under a set
   amount.
5. **Tax**: sell lots in FIFO order (as Austrian and German brokers do) and show the tax; for a bet without a rule,
   name the gains realized this year that a loss could offset. No wash-sale logic; the view says to check local
   rules.

Built (2026-12-10): exit rules that fire are applied first. The money of a sale stays in the nearest group above
that holds something else, so other levels keep their mix; a purchase into a group without targets goes into its
largest holding (one order, not many), and holdings that add to a limit are avoided. Moves below 0.1 % of the money
are left out. A "costly fund" rule (switch to the benchmark by break-even) was dropped: it would buy the benchmark,
which the plan need not name (D1); the Strategy view and "Try it" keep showing the switch.
Every step is merged per holding, so a holding is never bought and sold in the same list.

### D3a. Exit rules for bets
A bet (as in `bet-scoreboard`: every instrument that is not core) can carry exit rules from the plan: trailing stop
(percent below the highest price since the first open lot), stop loss (percent below the average entry price), take
profit (percent above the entry price, with the part to sell) and time limit (months held, then sell if behind the
benchmark since the first lot). Lens turns each into one instruction per run:

- the **stop price** to keep as a standing stop or trailing-stop order at the broker, and when the high moved, the
  new stop price. Lens runs every 5 to 15 minutes at best and never trades, so only an order at the broker protects
  the person between runs; the instruction says so;
- a **take profit** as a limit sell order at the target price, with the shares for the part;
- a **time limit** as a sell step on the day it is due, if the bet is behind.

The highest price comes from the holding's price history (D5) and, once the job runs, from the prices each run sees;
the job keeps the highest one in its run state.

### D3b. Picking a rule: hindsight shown as hindsight
For each preset, Lens replays the rule on the holding's own price history since the first lot (month-end prices, so
the replay is coarse and says so): the day it would have sold, the price, the result and the tax against holding to
today. The card is titled "What this rule would have done" and says that a rule chosen because it would have worked
on one past curve may not work on the next. Next to it, the holding's usual monthly swing and how many times a year a
stop at that distance would have been hit with no lasting fall (whipsaw), so a too-tight stop is visible.

### D3c. A bet without a rule
For a bet with no exit rule, the view shows the choices side by side, with figures only: hold (no tax now), sell now
(realized gain or loss, tax, losses or gains it could offset this year), and move it into the core (tax now, fees,
break-even from `strategy.switches`), with what the bet earned against the benchmark since the first lot and whether
that can be told from luck. It asks the person to pick a rule; Lens does not choose between them. This keeps the
advice tied to the person's own rule (D1).

### D4. "When" without timing the market
The view never says "now is a good time to buy". A step is due when a rule is crossed in the latest run; when
nothing is due, it names the nearest trigger. It says once why: the gap levels show that most differences against
the benchmark are within the usual swings, so the plan, not the price, decides.

### D5. Shares and prices (page data, additive)
Per holding (`positions`, schema 1.5.0): `isin`, `shares`, `value`, `price` per share in the reporting currency and
`quote` as PP gives it, from the holdings and instruments Lens already reads; `history`, the price at each interval
end linked back from today with the interval returns Lens reads for the bets (from the comparison start); and
`high`, the highest of those and of earlier runs, kept in `highs.json` in the cache directory (not in the run state,
whose file format stays as it is). Cash comes from `run.accountCash`, which the page data already has. Cash: the
account balances if REST v1 reports them; else the person types the amount. To verify against PP's `openapi.yaml`
at `rest-api-v1.0.0` before building.

### D6. Order list
Per step: ISIN, name, buy or sell, amount, shares rounded down (funds: amount only, as savings plans and fractional
brokers take amounts), last price and its date, and a limit 1 % beyond the last price, labelled as a suggestion.
Copy as text, print, download as CSV. The list carries no account numbers.

### D7. Placing orders: not in this change
Options, with what each costs:

| Option | What it does | Risk | Fits Lens |
| --- | --- | --- | --- |
| A. Order list (this change) | Person types the orders into any broker | none | yes, static, read-only |
| B. Deep link per order | Opens the broker's page for the ISIN | low | partly: few brokers prefill an order, most only open the security |
| C. Broker API | Lens places the orders | high: needs broker credentials and a process that moves money | no: breaks static page, no secrets, read-only |

For C, of the brokers common in Austria and Germany only Interactive Brokers offers an official retail trading API;
Trade Republic, Scalable Capital and flatex/DEGIRO have none, and the unofficial libraries break their terms and can
get an account blocked. flatex Austria, the person's broker for the first use, has no public order API and no
documented way to prefill an order from a link; so option B would at best open the security page. flatex does take
stop-loss orders (and limit orders), which is what the exit rules need: Lens says the stop price, the person keeps the
order at flatex, and flatex sells between runs. PP cannot help either: its REST API v1 is read-only, and Lens reads it GET only. After the
person trades, PP learns the trades as today (broker PDF import), and the next run shows the new state.

### D8. Regulation (not legal advice)
Under MiFID II and Austria's WAG 2018, investment advice is a personal recommendation to a person as an investor,
presented as suitable for them or based on their circumstances, given by a firm as a business (ESMA's 2023
supervisory briefing on the definition of advice). A free, open-source tool that each person runs on their own data,
applying rules they set, is far from that. It moves closer if Lens is ever offered as a hosted service to others,
proposes securities on its own, or is paid for; that needs a lawyer first. The view and the README say Lens is not
investment advice.

## Risks
- A layperson may follow steps blindly: every step shows its rule, its tax and a link to "Try it"; the verdict for
  a default plan is "Nothing to do".
- Wrong share counts from stale prices: the order list shows the price date and suggests limits.
- Stop orders can sell in a short dip and miss the recovery; the whipsaw count and the hindsight card show this
  before the person picks a rule.
- Month-end prices miss intraday highs; the replay says so, and the live high comes from the runs.
- Tax rules differ by country: Lens uses the configured rate and FIFO and says so.
