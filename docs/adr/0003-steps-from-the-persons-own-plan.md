---
status: accepted
date: 2026-12-10
---

# Propose trades only from the person's own plan; never place orders

## Context and problem

Lens was built to show measurements and consequences, never advice: the signals, the Strategy view and "Try it"
state facts and leave every decision to the reader. Readers asked for the opposite as well: when to sell, when to
buy, what to buy or sell, and ideally to place the order. Concrete advice touches investment-advice rules (MiFID II,
in Austria the WAG 2018), and placing orders would need broker credentials and a process that moves money, while
Lens is a static page that only reads Portfolio Performance. How far should Lens go?

## Considered options

1. Keep measurements only.
2. Propose steps that follow rules the person sets (a target mix, limits, exit rules for bets), with an order list
   the person types into the broker.
3. As 2, plus a link per order to the broker's page for the security.
4. As 2, plus placing orders through a broker API.

## Decision

Chosen option: 2, because it answers "what should I do now?" with concrete trades and order prices while every step
stays the consequence of a rule the person chose, and Lens stays a static page that only reads.

- A step exists only when a rule of the plan asks for it, and names that rule and what Lens measured. Lens never
  proposes a security the person neither holds nor named, and never says that a time is good or bad to buy.
- For a bet without an exit rule, Lens shows the choices side by side and asks for a rule; it does not choose.
- The plan stays in the browser (and in a file the person saves). Nothing is sent.
- Lens never places orders. Option 3 adds little for the brokers we checked: flatex Austria documents no link that
  opens a filled-in order. Option 4 is available only with Interactive Brokers among common brokers in Austria and
  Germany; it would need secrets and a process that writes, which Lens does not have.
- Signals, the Strategy view and "Try it" stay measurements. The README notice says that Lens is not investment
  advice and that its steps follow rules the person sets.

### Consequences

- Good: a reader gets the trades and the stop and limit prices that their own plan implies, with tax and reasons.
- Good: no broker credentials, no writes, no server: the security model of ADR 0001 stays as it is.
- Bad: the person still types the orders, and a stop only protects between runs when it is kept at the broker.
- Bad: offering Lens as a hosted service to others, letting it pick securities, or charging for it would move it
  closer to regulated advice and needs legal advice first.

## More information

OpenSpec change `add-action-plan`; ESMA's 2023 supervisory briefing on the definition of advice
(ESMA35-43-3861).
