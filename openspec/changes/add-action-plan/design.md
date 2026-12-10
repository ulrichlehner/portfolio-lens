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
configuration file to edit and no server: the page stays static (ADR 0001). The first plan is today's mix, rounded,
with the default limits, so a person sees a calm "Nothing to do" until they change something. (Alternative: a
`LENS_PLAN` setting like `LENS_BETS`; rejected as default because laypeople do not edit env files. It can be added
later for the hosted run.)

### D3. Rules, in this order
1. **Limits** (largest company, largest line of business): sell the holding that adds most to the excess, prefer
   bets over core, and buy core with the money.
2. **Bands**: when a part of the mix leaves its band, bring it back to the target, not to the band edge.
3. **New money first**: with cash, or a monthly amount the person sets, buy the parts that are under target before
   any sale. A sale is proposed only when new money cannot close the gap within the person's horizon (default 12
   months of the monthly amount).
4. **Small positions**: below the smallest position, propose selling it into core, only when the tax is under a set
   amount.
5. **Costly funds**: when the Strategy view's break-even says a switch to the benchmark pays off over 10 years even
   if the fund matched the benchmark, propose the switch.
6. **Tax**: sell lots in FIFO order (as Austrian and German brokers do) and show the tax; in the last quarter of the
   year, name losses that could offset gains realized this year. No wash-sale logic; the view says to check local
   rules.
Every step is merged per holding, so a holding is never bought and sold in the same list.

### D4. "When" without timing the market
The view never says "now is a good time to buy". A step is due when a rule is crossed in the latest run; when
nothing is due, it names the nearest trigger. It says once why: the gap levels show that most differences against
the benchmark are within the usual swings, so the plan, not the price, decides.

### D5. Shares and prices (page data, additive)
Per holding: `isin`, `shares`, `price` and its date, from PP's holdings endpoint that Lens already reads. Cash: the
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
get an account blocked. PP cannot help either: its REST API v1 is read-only, and Lens reads it GET only. After the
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
- Tax rules differ by country: Lens uses the configured rate and FIFO and says so.
