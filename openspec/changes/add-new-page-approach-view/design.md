# Design: "Is my approach worth it?"

## Context

The page data already holds what the Strategy view uses: `strategy.evidence` (each complete calendar year's return
of the portfolio before taxes and of the benchmark, and the risk measures from the monthly returns),
`strategy.cost` (fees, extra taxes and running costs above the benchmark, per year), `strategy.bets` (core and bets
with their money excess, share and verdict), the money comparison since the first trade
(`periods[SINCE_FIRST_TRADE].beforeTax`), its gap level (`compare.reading`) and the monthly growth of 100 for the
portfolio and the benchmark (`compare.growth`). What it lacks is the fund fees in euros on both sides.

## Decisions

### D1. Always since the first trade
The question is about the approach as a whole, so the view has no period switch: it uses the money comparison since
the first trade (from the comparison start when it is later, as "How am I doing?" does) and every complete calendar
year. The shared period of the other views stays untouched.

### D2. The headline from the money comparison
"Your mix beat <benchmark> alone by €N" uses the same money comparison as "How am I doing?" for the whole history,
so the two views never disagree. The line under it counts the calendar years in `strategy.evidence.years` with a
positive excess.

### D3. Deepest drop from the monthly growth line
The deepest drop is the largest fall from a running high in the monthly growth of 100 since the first trade, for
the portfolio and the benchmark alike. It is computed in the page, not in the job, and says "month-end values", so a
fall and recovery inside one month does not count. Without the growth line the card says it appears after a run
with monthly prices.

### D4. Fund fees a year (schema 1.3.0)
`strategy.cost.funds`: `{ portfolio, benchmark, unknown }`. `portfolio` is the sum over held funds with a known TER
of TER times today's value; directly held shares cost nothing. `benchmark` is the benchmark's TER times the same
securities value. `unknown` lists the funds whose TER is not known, which the card names. Null without the
benchmark's TER. Both figures are yearly, at today's values, and use the TERs the Strategy view already reads.

### D5. Your bets in plain words
Each row of `strategy.bets.rows` becomes a line: the name (the core as "Your core funds"), its share of your money,
the euros it earned more or less than the same money in the benchmark, and the verdict in words: "Too early to
tell" (TOO_SHORT), "Could be luck" (LUCK, with the years needed to tell when known) or "More than luck"
(DISTINGUISHABLE). Rows sort by money excess.
Left-out instruments are named in one line under the list.

### D6. Chart
Grouped bars per calendar year from one zero line, your mix in the "you" colour and the benchmark in its grey, a
percent axis with round ticks, values above the bars on wide screens and in the readout on phones, and the same
keyboard readout as the other charts. The partial current year is not shown, because the evidence has only complete
years; the line under the headline says which years count.

## Risks

- The yearly returns are before the person's taxes and after fees, the money headline is before taxes; the view
  says "before taxes" once in its footer, as the other views do.
- Short histories: under 12 months the view shows the headline, the facts and the bets only, and says the yearly
  comparison needs a full calendar year.
