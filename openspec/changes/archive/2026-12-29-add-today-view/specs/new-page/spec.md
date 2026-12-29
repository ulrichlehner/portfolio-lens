## ADDED Requirements

### Requirement: Today
"Today" SHALL show what the held funds and shares are worth without cash, the change of the last price day and the gain
since the first trade, each in the reporting currency and percent; the money put in; the gain of this year; and the
return a year with one plain sentence and its name, internal rate of return. It SHALL name the date of the prices, and
SHALL name the day of the change when it is not the day of the run. It SHALL need no benchmark.

#### Scenario: A trading day
- **WHEN** the holdings are worth 48,250.40 EUR and were worth 48,064.10 EUR the day before, without a trade
- **THEN** the headline shows €48,250.40 and "Today" with +€186.30 and +0.39%.

#### Scenario: Weekend
- **WHEN** the page is written on a Sunday and the newest prices are from Friday
- **THEN** the change is labelled "Friday", not "Today", and is not zero.

#### Scenario: No benchmark
- **WHEN** no benchmark is configured
- **THEN** the view shows all its figures.

#### Scenario: No yearly return
- **WHEN** the first trade was four months ago
- **THEN** the return a year shows no figure and says that it needs a year of history.

### Requirement: Movers of the day
"Today" SHALL name the holdings that added and cost the most on the last price day, by amount, and SHALL count how many
rose and how many fell.

#### Scenario: Two fell
- **WHEN** five of seven holdings rose and two fell
- **THEN** the headline card says "5 of 7 holdings went up today" and "2 went down", and names the best and the worst.

### Requirement: Value over time
"Today" SHALL chart the value of the holdings for 1 week, 1 month, this year, 1 year and all, as far as the history
reaches, with the gain of the chosen period in the reporting currency and percent. For this year and longer it SHALL also chart the money
put in. It SHALL open with all, and a change of period SHALL move nothing on the page.

#### Scenario: Money added
- **WHEN** the value rose by 1,000 EUR in a month in which 800 EUR were added
- **THEN** the gain of that month is +€200.00.

#### Scenario: One month
- **WHEN** a person picks 1 month
- **THEN** the chart shows the value alone, and its axis fits that line.

### Requirement: Where the gain comes from
"Today" SHALL split the gain since the first trade into holdings still held, holdings sold, dividends, and fees and
taxes, as bars from a common zero line with their amounts. The four SHALL add up to the gain overall.

#### Scenario: Parts add up
- **WHEN** the parts are 10,420.10, 1,960.00, 845.50 and −875.20 EUR
- **THEN** the gain overall is +€12,350.40 in this card and in the headline.

### Requirement: What you hold
"Today" SHALL list every held fund and share with its shares, current price, value, share of the portfolio, change of
the last price day and gain since bought, the last two in the reporting currency and percent. The list SHALL sort by value, change and
gain, by value at first. A phone SHALL show the same figures without scrolling sideways.

#### Scenario: Old price
- **WHEN** a holding's newest price is five days older than the last price day
- **THEN** its row shows the date of that price and no change, not a change of zero.

#### Scenario: Bought today
- **WHEN** a holding was bought on the last price day
- **THEN** its change runs from the purchase price, not from zero.

## MODIFIED Requirements

### Requirement: Page shell
The page SHALL show the seven views in this order: "Today", "How am I doing?", "What drove it?", "What do I
own?", "Is my approach worth it?", "Try it", "What should I do?". Without a view in the address it SHALL open "Today". A view that is not built yet SHALL be marked as coming and not open. The page SHALL
offer a theme switch with dark, automatic and light, where automatic follows the system, and SHALL keep the choice.
When the view tabs do not fit their row, the row SHALL scroll sideways, SHALL show a previous and a next button at
its ends, and SHALL fade only at an end where more tabs follow. A button SHALL be disabled while its end is reached,
SHALL keep its place and size while the row scrolls, and its state SHALL follow every scroll and resize. The open
view's tab SHALL be scrolled into view, moving only the row.

#### Scenario: Theme
- **WHEN** a person picks dark
- **THEN** the page turns dark and stays dark after a reload, whatever the system setting.

#### Scenario: Tabs on a narrow phone
- **WHEN** the page opens "Today" on a 320 px wide screen
- **THEN** the previous button is disabled, the next button is enabled, and the row fades at its right end only.

#### Scenario: End of the tab row
- **WHEN** the person taps the next button until the last tab is fully visible
- **THEN** the next button is disabled and the previous button is enabled.

#### Scenario: Extra tap at the end
- **WHEN** the person taps the next button once more after the last tab is fully visible
- **THEN** nothing happens: the open view stays the same and no tab is followed.

#### Scenario: Tabs fit
- **WHEN** all view tabs fit their row
- **THEN** neither button nor fade is shown.

#### Scenario: Opening view
- **WHEN** a person opens the page without a view in the address
- **THEN** "Today" is shown, and `#doing` still opens "How am I doing?".

#### Scenario: Page data without the figures of "Today"
- **WHEN** the page data is of schema version 1.6.0
- **THEN** the page opens "How am I doing?", shows no "Today" tab and no error.

### Requirement: How am I doing?
"How am I doing?" SHALL show for the chosen period: the gap to the benchmark in euros before taxes as the headline, the
gap per year, its level (within the usual ups and downs or a clear gap), how €100 grew for the portfolio, the
benchmark and gold, the value today, the return, the gap after taxes, the holdings with the largest effect on the gap,
and the first three signals.

#### Scenario: Behind the benchmark
- **WHEN** the page data shows a gap of −2,065.59 EUR before taxes for a period
- **THEN** the headline reads "You're behind by" with "€2,065.59" in the colour for bad, and the level matches the gap level of that period.

#### Scenario: Period change
- **WHEN** a person picks another period
- **THEN** every figure of the view changes to that period and nothing on the page moves.

#### Scenario: Holdings behind the gap since the first trade
- **WHEN** the first trade is before the first benchmark price and the person picks "All"
- **THEN** "What made the gap" shows what each holding earned more or less than the same money in the benchmark from the
  comparison start, like the headline, never what the holding earned in total.

### Requirement: Main page
A run SHALL write the new page as `index.html` and today's page as `lens-classic.html`: each one HTML file with its
scripts, styles, fonts and the page data inside, that loads nothing from the internet, both from the same inputs. A run
SHALL write no `lens-next.html` and SHALL remove one left by an earlier run.

#### Scenario: Opened from disk
- **WHEN** `index.html` is opened from the file system without a network
- **THEN** the "Today" view shows the figures of the page data.

#### Scenario: Classic page beside it
- **WHEN** a run succeeds
- **THEN** the output directory holds `index.html` (the new page) and `lens-classic.html` (today's page), and no
  `lens-next.html`.

#### Scenario: No web build
- **WHEN** Lens runs from a build without the web app
- **THEN** it writes today's page as `index.html`, no `lens-classic.html`, and logs why.
