# Design: "Try it"

## Context

The page data holds, for each company, its value through each fund and directly (`lookThrough.COMPANY.rows[]
.contributions[]`: origin name, direct, value) with its line of business; each holding's value
(`performance.results[].instruments[]`); the open lots of each position with entry and current value and the lots at
a loss in other positions (`strategy.sales`); for each fund the tax a switch costs now, the fee difference and the
break-even (`strategy.switches`); and the tax rate, set or inferred (`performance.taxRate`). What it lacks is each
fund's running cost.

## Decisions

### D1. All in the page
The view computes the trade from the page data in the browser. It sends nothing and stores nothing beyond the
address. The page says so in one line.

### D2. A trade scales the holding
Selling an amount A of a holding worth V scales everything held through it by (1 − A/V): each company's contribution
from that fund, or the direct share, and the fund's fees. Buying more scales by (1 + A/V). The money from a sale
leaves the securities (it becomes cash, which the shares do not count). Shares are recomputed over the new total, so
the biggest company or line of business can change; the row names it when it does. Contributions are joined to the
holding by its name, as the look-through records them.

### D3. Tax from the lots a sale closes first
A sale closes the open lots of the position in FIFO order by start date, the last one in part, using each lot's
current value. The realized gain is the closed current value less its entry value; the tax is the gain at the tax
rate, never below zero. The row says whether the rate is set or inferred, and without any rate asks for one. Losses
in other positions (`strategy.sales[].offsets`) are named in one line as facts: "Losses of €N in A and B could offset
it."

### D4. Fund fees (schema 1.4.0)
`strategy.cost.ters`: `[{ uuid, name, ter }]` for each held fund with a known running cost. The fees a year are
the sum of TER times value over these funds, before and after the trade. A fund without a known TER is named under
the row.

### D5. Switch instead
For a fund, the view adds one line from `strategy.switches` for it: "Switching it to <benchmark> instead would cost
€N in tax now and save €M a year in fees; keeping it pays off only if it beats the benchmark by more than X % a
year over 10 years." No new computation.

### D6. Layout and controls
Mobile first, the 5/7 split from 1040px. Holdings as a list of choice buttons with their value (the largest eight,
then "More holdings" opens the rest), a two-way segmented control, and a native range input with the amount as its
label and keyboard steps of €1,000 (or 5% of the holding when smaller). Each "What would change" row keeps its height
whatever is picked, so nothing moves while the slider is dragged.

## Risks

- Names as join keys: two holdings with the same name would share contributions. Lens names holdings as PP does, so
  this is rare; the view joins by uuid wherever the data has one.
- The tax is an estimate: no church tax, allowances or loss pots; the view says "about" and names the rate.
