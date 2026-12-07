## ADDED Requirements

### Requirement: Try it
The view "Try it" SHALL let the person pick a holding, sell part or all of it or buy more, and an amount, and SHALL
show what would change: the money invested, the biggest company's share, the biggest line of business's share, the
fund fees a year and, for a sale, the tax due. It SHALL compute everything in the page and send nothing.

#### Scenario: Sell part of a fund
- **WHEN** the person sells €5,000 of a fund worth €20,000
- **THEN** everything held through that fund shrinks by a quarter, the shares are recomputed, and each row shows now,
  after and the change.

#### Scenario: Reload
- **WHEN** the person has picked a trade and reloads the page
- **THEN** the same holding, direction and amount are shown.

### Requirement: Tax of a sale
For a sale the view SHALL estimate the tax from the lots the sale closes first, in FIFO order, at the tax rate, never
below zero, say whether the rate is set or inferred, and name the losses in other holdings that could offset it.
Without a tax rate it SHALL ask for one instead of showing a figure.

#### Scenario: Two lots
- **WHEN** a position has a lot bought for €1,000 now worth €1,500 and a later lot bought for €2,000 now worth €1,800,
  and the person sells €2,000 at a rate of 25 %
- **THEN** the sale closes the first lot and 500/1,800 of the second, realizes a gain of about €444, and the tax is
  about €111.

### Requirement: Switch instead
For a fund the view SHALL add what switching it to the benchmark would cost in tax now, save in fees a year, and the
break-even the Strategy view computes.

#### Scenario: Fund with a gain
- **WHEN** the picked holding is a fund with a switch in the page data
- **THEN** one line states the tax now, the fee difference and the break-even over 10 years.
