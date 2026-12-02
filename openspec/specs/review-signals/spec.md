# review-signals Specification

## Purpose

Flags positions, lots and fund pairs that meet fixed, documented rules over the portfolio's measured performance,
benchmark comparison, fund overlap and look-through, and states why each flag fires, without recommending any
action.

## Requirements

### Requirement: Signals are measurements, not advice
Every signal SHALL state its subject, the measured values, the threshold of its rule and the periods or windows it
was measured over. Signal texts SHALL NOT recommend buying, selling, holding or switching anything, and SHALL NOT
rate a subject as good or bad.

#### Scenario: Reason stated
- **WHEN** an instrument fires `behind-benchmark` with excess returns of -4.1 and -6.0 percentage points in two windows
- **THEN** the signal shows both values with their windows and the rule "below the benchmark in at least 2 windows", and no suggested action.

### Requirement: Fixed thresholds
The signal kinds and thresholds SHALL be: `behind-benchmark` 2 windows, `behind-portfolio` 2 periods,
`return-for-risk` a window of at least 1 year, `fund-duplication` 50 % overlap, `held-via-funds` 1 % of the
portfolio, `small-position` 0.5 % of the securities value, `lot-at-loss` a loss of 10 %, `costs-vs-result` 25 %
of the gross result. The thresholds SHALL NOT be configurable, and the page SHALL state the threshold of each kind.

#### Scenario: Threshold on the page
- **WHEN** the Review section is shown
- **THEN** every signal kind is listed with its rule and threshold, including kinds that did not fire.

### Requirement: Short holdings and incomplete data excluded
An instrument whose holding window in the evaluated period is shorter than 30 days, an open lot held for less than
30 days, and an instrument with trade warnings from PP SHALL NOT fire a signal that depends on its performance or
lots. The Review section SHALL state how many instruments were left out for each reason.

#### Scenario: Recent purchase with a loss
- **WHEN** a lot bought 12 days before the valuation date is down 15 %
- **THEN** it does not fire `lot-at-loss` and is counted as a short holding left out.

#### Scenario: Instrument with trade warnings
- **WHEN** PP reports a trade warning for an instrument that trails the benchmark in every period
- **THEN** it fires neither `behind-benchmark` nor `lot-at-loss`, and is counted as left out because of incomplete lot data.

### Requirement: Behind the benchmark
An instrument SHALL fire `behind-benchmark` when its excess return over the benchmark is below zero in at least 2
of its holding windows in the periods 1 year, 3 years and since the first trade. Periods in which the instrument
has the same holding window SHALL count once. The excess SHALL be the one defined by the benchmark comparison.

#### Scenario: Two distinct windows behind
- **WHEN** an instrument held for 4 years has an excess of -2.0 pp over 1 year, -3.5 pp over 3 years and +1.0 pp since the first trade
- **THEN** it fires `behind-benchmark` in 2 of 3 windows.

#### Scenario: Same window counted once
- **WHEN** an instrument was first bought 14 months before the valuation date and trails the benchmark over 1 year and over the identical 3-year and since-first-trade windows
- **THEN** it is behind in 2 distinct windows and fires.

#### Scenario: Only one window
- **WHEN** an instrument was first bought 8 months before the valuation date
- **THEN** all its periods share one window and it does not fire.

### Requirement: Behind the portfolio
An instrument SHALL fire `behind-portfolio` when its time-weighted return is below the portfolio's return before
taxes in at least 2 of the periods 1 year, 3 years and since the first trade in which it was held for the whole
period: from at most 7 days after the opening to the closing date. The portfolio's return before taxes SHALL be
linked from the monthly intervals with benchmark prices, else the period's own add-back.

#### Scenario: Held for two full periods
- **WHEN** an instrument held for 5 years returned 3 % over 1 year and 10 % over 3 years, and the portfolio returned 8 % and 21 %
- **THEN** it fires `behind-portfolio` in 2 periods.

#### Scenario: Bought during the period
- **WHEN** an instrument was first bought 2 years before the valuation date
- **THEN** only the 1-year period counts for it and it does not fire.

#### Scenario: Same basis
- **WHEN** an instrument returned 7.0 % and the portfolio 6.5 % after taxes of 150 on an opening value of 10,000 without deposits
- **THEN** the portfolio's return before taxes is 8.0 % and the instrument is behind it in that period.

### Requirement: Return for the risk taken
An instrument SHALL fire `return-for-risk` when, over the longest period of at least 1 year in which it was held
for the whole period, its time-weighted return is lower than the benchmark's and its maximum drawdown is larger
than the benchmark's over the same window. The benchmark's maximum drawdown SHALL be measured from its daily prices
in the reporting currency.

#### Scenario: Lower return, deeper drawdown
- **WHEN** over 3 years an instrument returned 12 % with a maximum drawdown of 35 %, and the benchmark returned 25 % with a maximum drawdown of 20 %
- **THEN** it fires `return-for-risk` and shows all four values.

#### Scenario: Lower return, smaller drawdown
- **WHEN** over 3 years an instrument returned 12 % with a maximum drawdown of 10 %, and the benchmark returned 25 % with a maximum drawdown of 20 %
- **THEN** it does not fire `return-for-risk`.

### Requirement: Fund duplication
A pair of decomposed funds SHALL fire `fund-duplication` when their overlap, as defined by the fund overlap, is
50 % or more. The signal SHALL name both funds, the overlap and the number of shared companies. Funds that are not
decomposed SHALL NOT fire it.

#### Scenario: Two world funds
- **WHEN** two held funds overlap by 72 % with 1,350 shared companies
- **THEN** one `fund-duplication` signal names both funds, 72 % and 1,350 shared companies.

### Requirement: Company held directly and through funds
A company SHALL fire `held-via-funds` when the portfolio holds it directly and its exposure through funds is 1 % or
more of the portfolio's look-through total. The signal SHALL show the direct exposure, the exposure through funds,
the funds that contribute most, and the look-through coverage of the portfolio.

#### Scenario: Share also in world funds
- **WHEN** a share is held directly at 4 % of the portfolio and two funds hold the same company at 1.6 % of the portfolio together
- **THEN** it fires `held-via-funds` with 4 % direct, 1.6 % through funds and the two funds.

#### Scenario: Small exposure through funds
- **WHEN** a directly held company is held through funds at 0.3 % of the portfolio
- **THEN** it does not fire.

### Requirement: Small position
A held instrument SHALL fire `small-position` when its value is below 0.5 % of the portfolio's securities value on
the valuation date.

#### Scenario: Leftover position
- **WHEN** a position held for 2 years is 0.2 % of the securities value
- **THEN** it fires `small-position` with 0.2 % and the threshold 0.5 %.

### Requirement: Open lot at a loss
An open lot SHALL fire `lot-at-loss` when its return since purchase, as reported by PP, is -10 % or lower. The
signal SHALL show the purchase date, the entry amount, the current value and the return, and, when a benchmark is
available, the benchmark return since the purchase day.

#### Scenario: Lot down 18 percent
- **WHEN** an open lot bought 9 months ago for 2,000 is worth 1,640
- **THEN** it fires `lot-at-loss` with -18 %.

### Requirement: Costs against the result
An instrument SHALL fire `costs-vs-result` when, over the 1-year period, its fees and taxes are 25 % or more of its
gross result, which is its money contribution plus its fees and taxes, and that gross result is positive. The
signal SHALL state that fund running costs are not included.

#### Scenario: Costs take a third of the gain
- **WHEN** an instrument's gross result over 1 year is 300 and its fees and taxes are 100
- **THEN** it fires `costs-vs-result` with 33 % and states that running costs are not included.

#### Scenario: Negative gross result
- **WHEN** an instrument's gross result over 1 year is -200 and its fees are 20
- **THEN** it does not fire `costs-vs-result`.

### Requirement: Signal kinds that cannot be evaluated
A signal kind whose input is missing SHALL be listed as not evaluated with the reason: no benchmark prices for
`behind-benchmark` and `return-for-risk`, fewer than two decomposed funds for `fund-duplication`, no look-through for
`held-via-funds`, and no trades for the performance and lot kinds.

#### Scenario: One decomposed fund
- **WHEN** only one fund of the portfolio is decomposed
- **THEN** `fund-duplication` is listed as not evaluated because fewer than two funds are decomposed.

### Requirement: Reason for a missing benchmark
A missing benchmark SHALL be explained with the same cause the Performance view gives: the benchmark is turned off,
the provider key is missing, the local storage confirmation is missing, the price currency is unknown, or the prices
could not be loaded.

#### Scenario: No benchmark
- **WHEN** `LENS_BENCHMARK` is `none`
- **THEN** `behind-benchmark` and `return-for-risk` are listed as not evaluated because the benchmark is turned off, and the other kinds are evaluated.

#### Scenario: Benchmark without provider key
- **WHEN** no provider key is set
- **THEN** `behind-benchmark` and `return-for-risk` are listed as not evaluated because the benchmark needs a provider key.

### Requirement: No additional requests
Signal evaluation SHALL use only data the run has already read or computed and SHALL NOT send requests to PP or the
provider.

#### Scenario: Run with signals
- **WHEN** a run evaluates signals
- **THEN** the number of PP and provider requests is the same as without signal evaluation.

### Requirement: Review section
The Review section SHALL show one card per signal group in the order of the group tiles, within a card the kinds in
the order of the fixed thresholds requirement, and within a kind the signals by the subject's value on the
valuation date, descending. The section SHALL state that the signals are measurements against fixed rules and not
recommendations. Without scripts the full list SHALL be shown.

#### Scenario: No signal fires
- **WHEN** no signal fires
- **THEN** the section states that no position meets any rule, shows every group tile muted and names every kind with its threshold in the muted line of its group.

#### Scenario: Scripts disabled
- **WHEN** the page is opened with scripts disabled
- **THEN** all signals with their charts are shown, and the rule and reason of each signal can be opened.

### Requirement: Review group tiles
The Review section SHALL open with one tile per signal group, performance (behind benchmark, behind portfolio,
return for the risk taken), structure (fund duplication, company held directly and through funds, small position),
lots (open lot at a loss) and costs (costs against the result). A tile SHALL show the number of signals of the
group and one line per kind with its count, or that it was not evaluated. A tile SHALL lead to its group card. A
group without signals SHALL be shown muted.

#### Scenario: Group tile
- **WHEN** the user activates the lots tile
- **THEN** the lots card is shown below the top bar.

#### Scenario: Kind not evaluated
- **WHEN** the benchmark is turned off
- **THEN** the performance tile shows "not evaluated" on the lines of behind benchmark and return for the risk taken, and the count on the line of behind portfolio.

### Requirement: Review signal rows
Each signal SHALL be one row with its subject and a second line of context where the subject needs one, the key
value in bold directly after the subject, a chart that takes the remaining width, and a disclosure control at the
end of the row. The opened row SHALL show one line per measured value and the reason on its own line. The rule of a
kind SHALL be in the info hint next to the kind heading. Both SHALL work without scripts.

#### Scenario: Rule of a kind
- **WHEN** the user opens the info hint next to the heading "Lot at loss"
- **THEN** the rule of the kind is shown and no row moves.

#### Scenario: Several lots of one instrument
- **WHEN** three lots of the same instrument are at a loss
- **THEN** the lots card shows the instrument once with "3 lots" and a row per lot below it, each with its shares, purchase date and lot return in bold.

#### Scenario: Opened row with two windows
- **WHEN** the user opens a behind-benchmark row with a 1-year and a 3-year window
- **THEN** it shows a line per window with its dates and gap, and the reason on a third line.

#### Scenario: Sold instrument
- **WHEN** a signal concerns an instrument sold on 2026-03-12
- **THEN** its context line includes "sold 2026-03-12".

### Requirement: Review chart axis and legend
The charts of a kind SHALL share one scale, shown once above the rows as an axis with labelled zero, the threshold
where it is a value, and both ends. Zero SHALL always be labelled; another label too close to it is left out. An
axis of amounts SHALL name the currency. A chart with one track per period SHALL name the tracks, each centred on
its bar. Each group card SHALL have a legend with a colour sample for each colour and mark its charts use.

#### Scenario: Lot at a loss with benchmark
- **WHEN** an open lot at a loss is shown and a benchmark is configured
- **THEN** its chart shows the lot return as a bar, the threshold as a dashed line and the benchmark return as a dot, the axis labels 0 and −10%, and the legend names the bar, the dot and the dashed line.

#### Scenario: Costs axis
- **WHEN** costs against the result are shown in EUR
- **THEN** the axis labels read "EUR 0" and the end value with "EUR".

### Requirement: Review charts of performance signals
The chart of a performance signal SHALL depend on its kind.

| Kind | Chart |
| :--- | :--- |
| Behind the benchmark | gap to the benchmark in percentage points per window, and the number of windows below |
| Behind the portfolio | instrument and portfolio return per period |
| Return for the risk taken | return and maximum drawdown, each next to the benchmark value |

#### Scenario: Behind the benchmark in two windows
- **WHEN** an instrument is behind the benchmark in the 3-year and the since-first-trade window
- **THEN** its chart shows one gap bar per window in percentage points to the left of the zero line, on tracks named 3Y and Max, and the axis above the rows labels zero and both ends in percentage points.

### Requirement: Review charts of structure signals
The chart of a structure signal SHALL depend on its kind.

| Kind | Chart |
| :--- | :--- |
| Fund duplication | overlap against the threshold line |
| Company held directly and through funds | through-fund and direct share stacked, against the threshold line |
| Small position | value share against the threshold line |

#### Scenario: Company held both ways
- **WHEN** a company is held directly and through funds above the threshold
- **THEN** its chart shows the through-fund and the direct share stacked in the two share colours against the dashed threshold line.

### Requirement: Review charts of lot and cost signals
The chart of a lot or cost signal SHALL depend on its kind.

| Kind | Chart |
| :--- | :--- |
| Open lot at a loss | lot return against the threshold line, with the benchmark return as a dot |
| Costs against the result | costs next to the result |

#### Scenario: Costs against a gain
- **WHEN** the costs of an instrument are shown against a positive result
- **THEN** its chart shows the costs in the cost colour next to the result in the colour of its sign.

### Requirement: Signal chips on rows
A row of the Performance instrument table, the open lot table or the Funds table whose subject has a signal SHALL
show one chip with the number of its signals that links to the first of them in the Review section and names the
signal kinds in its title. Chips SHALL use the page's chip building block and SHALL NOT use chart colours.

#### Scenario: Instrument with two signals
- **WHEN** an instrument fires `behind-benchmark` and `small-position`
- **THEN** its row in the instrument table shows one chip "2 signals" with both kinds in its title, linking to the first signal.

### Requirement: Signals in the status file
The status file SHALL contain a `signals` object with the state and, for each signal kind identifier, whether it
was evaluated, the reason when it was not, and the number of signals that fired. It SHALL NOT contain names,
identifiers of instruments or companies, amounts or returns.

#### Scenario: Status without benchmark
- **WHEN** a run without benchmark finds three small positions
- **THEN** the status file reports `small-position` evaluated with count 3, and `behind-benchmark` not evaluated with the reason that no benchmark is configured.

### Requirement: Signals in the log
A run that evaluates signals SHALL log one INFO line with the number of signals per kind, without names, amounts
or returns.

#### Scenario: Normal run
- **WHEN** a run evaluates signals
- **THEN** the log contains one line with the count per kind and no figure of the portfolio.

### Requirement: Review kinds without a signal
A group card SHALL show only the kinds that have signals. One muted line at the end of the card SHALL name the kinds
of the group without a signal and the kinds that were not evaluated, with the reason.

#### Scenario: Group with an empty kind
- **WHEN** the structure group has two signals of "company held directly and through funds" and none of the other two kinds
- **THEN** the structure card shows that kind with its two rows, and one muted line names fund duplication and small position as without a signal.

### Requirement: Review lot rows
Lot signals SHALL be grouped per instrument with the number of its lots, ordered by the summed value of the listed
lots on the valuation date, descending, and within an instrument by lot return, ascending. A lot row SHALL name the
shares and the purchase date.

#### Scenario: Lots of two instruments
- **WHEN** one instrument has two lots at a loss with a summed value of 3,000 and another has one lot with a value of 5,000
- **THEN** the lots card shows the instrument with the one lot first, then the other with its two lots in ascending order of lot return.

### Requirement: Left out only when something is
The list of what was left out of the evaluation SHALL show only entries with a count above zero. When every count
is zero it SHALL be one line stating that nothing was left out.

#### Scenario: Nothing left out
- **WHEN** no instrument or lot was left out
- **THEN** the Review section shows "Nothing was left out of the evaluation." and no list.
