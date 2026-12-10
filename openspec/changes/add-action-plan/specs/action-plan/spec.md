## ADDED Requirements

### Requirement: Actions follow the plan
Lens SHALL propose a buy or a sell only when a rule of the person's plan asks for it, and every step SHALL name the
rule, the measured value and the target. Lens SHALL NOT propose a security that the person neither holds nor named
in the plan, and SHALL NOT state that a time is good or bad to buy or sell.

#### Scenario: Bets above the band
- **WHEN** the plan says bets 20 % ± 5 and bets are 31 % of the money
- **THEN** the view proposes sales of bets and buys of core that bring bets to 20 %, each step reading "Bets are 31 % of your money, your plan says 20 % ± 5".

#### Scenario: Within the band
- **WHEN** bets are 23 % and the plan says 20 % ± 5
- **THEN** no step is proposed, and the view says a step will be due when bets pass 25 %.

### Requirement: Default plan
Without a saved plan, the plan SHALL be today's mix rounded to whole percent with the default limits, so that the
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
propose selling the holding that adds most to it, bets before core, and buying core with the money.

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
