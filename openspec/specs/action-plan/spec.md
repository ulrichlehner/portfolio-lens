# action-plan Specification

## Purpose
Steps from the person's own plan: a target mix as a tree of groups, limits, exit rules for bets and an order list. Lens applies the rules the person sets and never picks a holding on its own.

## Requirements

### Requirement: Actions follow the plan
Lens SHALL propose a buy or a sell only when a rule of the person's plan asks for it, and every step SHALL name the
rule, the measured value and the target. Lens SHALL NOT propose a security that the person neither holds nor named
in the plan, and SHALL NOT state that a time is good or bad to buy or sell.

#### Scenario: Satellite above the band
- **WHEN** the plan says Satellite 20 % ± 5 and Satellite is 31 % of the money
- **THEN** the view proposes sales from Satellite and buys in Base that bring Satellite to 20 %, each step reading "Satellite is 31 % of your money, your plan says 20 % ± 5".

#### Scenario: Within the band
- **WHEN** Satellite is 23 % and the plan says 20 % ± 5
- **THEN** no step is proposed, and the view says a step will be due when Satellite passes 25 %.

### Requirement: Target mix as a tree
The plan SHALL be a tree of groups and holdings of any depth. A group SHALL have a target share of its parent with a
band, or only a maximum, or neither, and a holding MAY have a maximum. The view SHALL check the tree from the top and
SHALL move money only between the children of the level that is out of band. A holding that the plan does not name
SHALL be listed as not in the plan and SHALL get no step.

#### Scenario: Core-satellite with a split base
- **WHEN** the plan is Base 80 % ± 5 (World 80 %, Emerging markets 20 %, each ± 5 of Base) and Satellite 20 % ± 5, Base is 80 % of the money and Emerging markets is 10 % of Base
- **THEN** the view proposes moving money inside Base from World to Emerging markets until it is 20 % of Base, and no step between Base and Satellite.

#### Scenario: Group with a maximum only
- **WHEN** a Themes group inside Satellite has no target and a maximum of 8 % of the money, and it is 11 %
- **THEN** the view proposes selling from the theme funds in proportion to their value until Themes is 8 %.

#### Scenario: Holding not in the plan
- **WHEN** the person holds a fund that no group of the plan names
- **THEN** it is listed under "Not in your plan" with its value, and no step buys or sells it.

### Requirement: Scenarios
The person SHALL be able to keep several named plans and mark one as active. The view SHALL show the steps of the
active plan and a table that compares all plans by number of steps, tax now, fees a year, largest company and
largest line of business.

#### Scenario: Compare two plans
- **WHEN** the person has "80/20" and "70/30" and 80/20 is active
- **THEN** the view shows the steps of 80/20 and a table with one row for each plan.

### Requirement: Default plan
Without a saved plan, the plan SHALL be two groups, the core and the bets as Lens sorts them, at today's shares
rounded to whole percent, with the default limits, so that the
view says "Nothing to do" unless a limit is exceeded.

#### Scenario: First opening
- **WHEN** a person opens the view for the first time and no company is above 5 %
- **THEN** the verdict is "Nothing to do" and the plan editor shows today's mix.

### Requirement: New money before sales
With cash or a monthly amount, the view SHALL first split the money over parts below their target, and SHALL propose
a sale only when buying alone cannot bring the part back within the horizon.

#### Scenario: Monthly amount closes the gap
- **WHEN** core is €3,000 below target and the person invests €500 a month with a horizon of 12 months
- **THEN** the view proposes "Put your next €500 into core" and no sale.

### Requirement: Limits
When the largest company through all funds or the largest line of business is above its limit, the view SHALL
propose selling from the holding where it weighs most, a direct holding first, and SHALL keep the money in the
nearest group of the plan above that holding, in a holding that does not add to it where there is one.

#### Scenario: Company above the limit
- **WHEN** a company is 7 % of the money, 3 % of it from a direct holding, and the limit is 5 %
- **THEN** the view proposes selling part of the direct holding so the company falls to 5 %, with the tax of that sale.

### Requirement: Tax of each step
Every sale SHALL show its tax from the lots it closes in FIFO order at the tax rate, and the view SHALL name losses in
other holdings that could offset it. Without a tax rate it SHALL ask for one.

#### Scenario: Sale with a gain
- **WHEN** a step sells €2,000 that realizes a gain of €444 at 27.5 %
- **THEN** the step shows a tax of about €122.

### Requirement: Order list
The view SHALL list the steps as orders with ISIN, name, buy or sell, amount, shares rounded down at the last price
with its date, and a suggested limit, and SHALL offer copy, print and CSV download. It SHALL send nothing.

#### Scenario: CSV
- **WHEN** the person downloads the order list with two steps
- **THEN** the file has a header row and two rows, and no account number.

### Requirement: Plan kept locally
The plan SHALL be kept in the browser and SHALL be saved to and loaded from a file on request. It SHALL NOT be sent
anywhere.

#### Scenario: Reload
- **WHEN** the person changes the bets target and reloads
- **THEN** the view shows the changed plan and the steps that follow from it.

### Requirement: Not advice
The view SHALL say once that its steps follow the person's plan and are not personal investment advice, and once why
it does not time the market.

#### Scenario: Shown
- **WHEN** the view is shown with steps
- **THEN** both lines are visible below the steps.

### Requirement: Exit rules for bets
A bet SHALL carry the exit rules the person picks: trailing stop, stop loss, take profit and time limit. On every run
the view SHALL turn each rule into one instruction with a price or a date: the stop price to keep at the broker and
whether it changed since it was last shown, the limit price and shares for a take profit, and a sell step when a time
limit is due and the bet is behind the benchmark. It SHALL say that only an order at the broker sells between runs.

#### Scenario: Trailing stop rises
- **WHEN** a bet has a 20 % trailing stop, was bought at €100 and its highest price since then is now €148
- **THEN** the view says "Keep a stop order for Chip Co at €118.40" and marks that it rose from the last shown price.

#### Scenario: Stop loss hit
- **WHEN** a bet has a 15 % stop loss, was bought at €100 and is now at €84
- **THEN** the view proposes selling it, with the realized loss and the gains this year it could offset.

### Requirement: What a rule would have done
For each preset rule of a bet the view SHALL replay the rule on the holding's month-end prices since its first lot and
show the date it would have sold, the price, the result and the tax against holding until today, titled as hindsight,
and SHALL show how many times a year a stop at that distance was hit without a lasting fall.

#### Scenario: Missed high
- **WHEN** a bet bought at €100 rose to €148 and fell to €80
- **THEN** the 20 % trailing stop replay shows a sale at about €118 with a gain, the hold line shows a loss of 20 %, and the card says the replay is hindsight.

### Requirement: A bet without a rule
For a bet without an exit rule the view SHALL show hold, sell now and move into the core side by side with their tax,
the losses or gains a sale could offset this year, and what the bet earned against the benchmark, and SHALL ask the
person to pick a rule without picking one.

#### Scenario: Bet at a loss
- **WHEN** a bet without a rule is €2,000 below what was paid and the person realized gains of €3,000 this year
- **THEN** the view shows that selling now realizes a €2,000 loss that could offset part of those gains, the tax it would save at the rate, and asks for a rule.
