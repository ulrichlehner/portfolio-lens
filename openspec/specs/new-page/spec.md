# new-page Specification

## Purpose
The new page: a static app that shows the page data for people without a finance background, one view at a time,
without layout shifts.

## Requirements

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

### Requirement: Benchmark by name
The page SHALL name the benchmark by its name from the page data wherever it compares, never as "the benchmark"
alone.

#### Scenario: Headline
- **WHEN** the portfolio is behind its benchmark
- **THEN** the sentence under the headline names the benchmark fund.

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

### Requirement: Chart readability
Every chart SHALL have labelled axes with round tick values, a legend that names each series (the benchmark by its
name), end labels with values, and a readout for a point that works with the mouse, touch and keyboard.

#### Scenario: Keyboard readout
- **WHEN** a person focuses the growth chart and presses the left arrow
- **THEN** the readout shows the month before with the value of each series.

### Requirement: No layout shifts
Loading the page, changing the period, changing the theme and reading a chart point SHALL not shift content.

#### Scenario: Measured
- **WHEN** the browser test loads the page and changes period and theme
- **THEN** the cumulative layout shift is 0.

### Requirement: Design tokens
Colours, radii and shadows SHALL come from the token file, each with a light and a dark value. Chart colours SHALL be
for data only, and the accent SHALL never be data. Text SHALL keep a contrast of at least 4.5:1 on its surface.

#### Scenario: Accessibility check
- **WHEN** the browser test runs axe-core on the view in light and dark
- **THEN** it finds no violation.

### Requirement: What do I own?
The view "What do I own?" SHALL show, in this order: a headline on how concentrated the money is; key counts and the
biggest company, fund and country; what the money is made of; the ten biggest companies, split into direct and fund
parts; the treemap; and the shares by country and by line of business next to the benchmark's. A share SHALL be a
share of everything the person owns unless the view says otherwise.

#### Scenario: Concentrated portfolio
- **WHEN** the ten biggest companies make up a third of the money
- **THEN** the headline says so in plain words and the ten biggest companies list them with their direct and fund parts.

#### Scenario: No look-through yet
- **WHEN** no fund has been looked through yet
- **THEN** the view says that Lens is still looking inside the funds and when it tries again, and shows no empty chart.

#### Scenario: No benchmark composition
- **WHEN** the page data has no benchmark weights
- **THEN** the view shows everything except the benchmark columns and sentences, and names no benchmark figure.

### Requirement: Treemap
The treemap SHALL show everything the person owns as nested boxes, grouped by line of business or by country at the
person's choice, with areas exactly proportional to value and no gaps. Companies below a minimum area SHALL join one
"smaller companies" box per group. The directly held part SHALL be marked inside a company's box. Other assets and the
part not looked through SHALL be boxes of their own. The frame SHALL keep its size on any change.

#### Scenario: Group by country
- **WHEN** the person switches from line of business to country
- **THEN** the boxes regroup by country, the frame does not move, and the selected company stays selected.

#### Scenario: Thousands of companies
- **WHEN** the look-through holds thousands of companies
- **THEN** the larger ones keep their own boxes, the small ones of each group form one box with their count, and the view stays responsive.

#### Scenario: Directly held part
- **WHEN** a company is held directly and through funds
- **THEN** its box shows the direct part as a marked band whose width is the direct fraction.

### Requirement: Treemap selection
Selecting a box SHALL show in a panel beside or below the treemap its name, its line of business and country, its
share and its value, how it is held (directly and through each fund, with shares), and, when the page data has the
benchmark's weight, one sentence that names the benchmark, gives its weight and says whether the person holds more,
less or about the same. The biggest company SHALL be selected at first. The panel SHALL keep a fixed size.

#### Scenario: A company held through two funds
- **WHEN** the person selects a company held through two funds
- **THEN** the panel lists both funds with the share each contributes, and the sentence compares the total with the benchmark's weight.

#### Scenario: Smaller companies
- **WHEN** the person selects a "smaller companies" box
- **THEN** the panel gives how many companies it holds, their total share and the largest single one.

### Requirement: Treemap navigation
The boxes SHALL be reachable by keyboard in order of size, arrow keys SHALL move between neighbouring boxes and Enter
SHALL select. Activating a group label SHALL show that group alone over the whole frame; Escape and a visible back
control SHALL return. The grouping, the zoomed group and the selected box SHALL be kept in the page address.

#### Scenario: Zoom and back
- **WHEN** the person activates the label of a line of business and then presses Escape
- **THEN** the treemap shows only that line of business, then everything again.

#### Scenario: Reload
- **WHEN** the person reloads the page after selecting a company inside a zoomed country
- **THEN** the same grouping, zoom and selection are shown.

### Requirement: What drove it?
The view "What drove it?" SHALL show for the chosen period and benchmark: a headline naming the holding that did the
most for the person or cost the most, how many holdings beat the same money in the benchmark and how many fell short,
what the helping holdings added and the others cost with the gap that leaves, the gap per stretch, and every holding.

#### Scenario: Behind because of a few holdings
- **WHEN** three holdings cost more than the others added
- **THEN** the headline names the one that cost the most, and the balance shows both sums and the gap they leave.

#### Scenario: No benchmark
- **WHEN** the page data has no comparison with a benchmark
- **THEN** the view says how to set a benchmark and shows no empty chart or table.

### Requirement: Gap per stretch
The view SHALL show the euros gained or lost against the benchmark in each stretch of the period, quarters for a
year or less and calendar years for longer periods, as bars from one zero line with a euro axis and values. When the
stretches do not add up to the period's gap within 5 %, one line SHALL say that a gap carries over and grows.

#### Scenario: Three years
- **WHEN** the person picks three years
- **THEN** the chart shows one bar per calendar year in the window, the first and last cut to it.

#### Scenario: Keyboard
- **WHEN** the chart has focus and the person presses the left arrow
- **THEN** the readout names the previous stretch and its gap.

### Requirement: Every holding
The view SHALL list every holding of the period with its share of the person's money, what it made, what the same
money in the benchmark made, and what it added to or took from the gap, sorted by effect at first and by size on
request. A holding without a comparison SHALL show a dash, not a zero.

#### Scenario: Sort by size
- **WHEN** the person picks "Biggest holdings"
- **THEN** the rows reorder by share of money, and the table keeps its height.

### Requirement: Shared period
"How am I doing?" and "What drove it?" SHALL share the chosen period, keep it in the page address and keep it when
the person switches between them. "What made the gap" SHALL link to "What drove it?". Until the person picks a period,
both SHALL show the time since the first trade ("All"), or the longest period that can be compared when that one cannot.

#### Scenario: First visit
- **WHEN** the person opens the page without a period in the address
- **THEN** both views show "All".

#### Scenario: All cannot be compared
- **WHEN** the benchmark has no comparison since the first trade, but has one for one and for three years
- **THEN** both views show three years.

#### Scenario: Switch views
- **WHEN** the person picks three years in "How am I doing?" and opens "What drove it?"
- **THEN** "What drove it?" shows three years.

### Requirement: Is my approach worth it?
The view "Is my approach worth it?" SHALL compare the person's mix with holding the benchmark alone since the first
trade: a headline with the money difference, how many of the complete calendar years the mix was ahead, the
difference per year, how sure it is, and the price of the approach in plain words.

#### Scenario: Behind the benchmark
- **WHEN** the money comparison since the first trade is negative
- **THEN** the headline says how much richer the benchmark alone would have left the person, in the same amount as
  "How am I doing?" shows for that period.

#### Scenario: No benchmark
- **WHEN** the page data has no comparison with a benchmark
- **THEN** the view says how to set a benchmark and shows no empty chart or card.

### Requirement: Year by year
The view SHALL show each complete calendar year's return of the mix next to the benchmark's, as grouped bars from
one zero line with a percent axis, values and a keyboard readout. Without a complete calendar year it SHALL say that
the comparison needs one.

#### Scenario: Keyboard
- **WHEN** the chart has focus and the person presses the right arrow
- **THEN** the readout names the next year with both returns.

### Requirement: Price of the approach
The view SHALL compare the mix with the benchmark alone in the deepest drop of the monthly growth line, the fund
fees a year in euros and the number of holdings to look after. A missing figure SHALL be named as missing, never
shown as zero.

#### Scenario: Unknown fund costs
- **WHEN** one fund's running costs are unknown
- **THEN** the fees card names that fund as left out.

### Requirement: Your bets
The view SHALL list the core and each bet with its share of the person's money, the euros it earned more or less
than the same money in the benchmark, and whether that can be told from luck yet, in plain words.

#### Scenario: Too early
- **WHEN** a bet has fewer than 36 months of history
- **THEN** its verdict says it is too early to tell.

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

### Requirement: Page footer
Every view of the new page SHALL end with the same footer: the independence notice, the Lens version and the date the
page data was made, and a link to the classic page's view that answers the same question. The classic page SHALL link
back to the new page from its header.

#### Scenario: From a view to the details
- **WHEN** a person on "What do I own?" follows "Details on the classic page"
- **THEN** `lens-classic.html` opens on its Breakdown view.

#### Scenario: Back
- **WHEN** a person on the classic page follows "New page"
- **THEN** `index.html` opens.

### Requirement: Long lists
"Every holding" in "What drove it?" and "Your bets" in "Is my approach worth it?" SHALL show their first 10 rows in
the chosen order when they have more than 12, with a button that names the full count and opens the rest, and that
closes them again. Sorted by effect, "Every holding" SHALL choose the 10 holdings with the largest effect in either
direction and show them from helped most to cost most. "Every holding" SHALL keep the choice in the address.

#### Scenario: Many holdings
- **WHEN** a period has 150 holdings
- **THEN** "Every holding" shows 10 rows and a button "Show all 150 holdings".

#### Scenario: Few holdings
- **WHEN** a period has 12 holdings
- **THEN** all 12 rows show and there is no button.

#### Scenario: The biggest loser stays visible
- **WHEN** a period has 13 holdings sorted by effect and one of them cost more than any other holding helped or cost
- **THEN** that holding is among the 10 rows, as the last one.

### Requirement: Fits the screen
No view SHALL be wider than the screen from 320 px up, in any state, in light and dark. Names in table and list rows
SHALL show at most two lines and end with an ellipsis, with the full name in the accessible text and a tooltip;
headings and sentences SHALL wrap in full.

#### Scenario: Long names on a small phone
- **WHEN** the browser test opens each view at 320 and 375 px with long synthetic fund names
- **THEN** the page cannot be scrolled sideways, and no row name shows more than two lines.

### Requirement: What should I do?
The view "What should I do?" SHALL show first a verdict (nothing to do, or the number of steps), then the steps with
their rules, tax and before and after figures, the split of new money, what makes the next step due, the order list
and the plan editor, in an equal-height grid that is one column on phones. A step SHALL open in "Try it" with that
trade.

#### Scenario: Open a step
- **WHEN** the person taps "Try it" on the step "Sell €2,400 of Fund A"
- **THEN** "Try it" opens with Fund A, sell and €2,400.

### Requirement: Old prices
When the comparison date is more than 7 days before the valuation date, every view that compares with the benchmark
SHALL say up to which day it compares and that newer prices are missing, and SHALL name when Lens asks again when that
is more than a day ahead. When a benchmark is set but has no prices, the view SHALL say that its prices are missing.

#### Scenario: Provider asks to wait
- **WHEN** the newest prices are from 2026-12-11, the valuation date is 2026-12-22 and the next attempt is on 2027-01-01
- **THEN** the view shows the comparison up to 11 Dec 2026 and says that Lens asks for new prices on 1 Jan 2027.

#### Scenario: Prices of yesterday
- **WHEN** the comparison date is the day before the valuation date
- **THEN** the view shows no such line.

### Requirement: Company search
"What do I own?" SHALL offer a search field below its headline and key facts that finds what the person holds,
directly or inside funds, by name, stock symbol, ISIN and WKN, as far as the page data has them. The search
SHALL cover all companies of the page data, held funds, and holdings that are not tied to a company. It SHALL send no
request and SHALL keep its text in the address.

#### Scenario: Small company by name
- **WHEN** the portfolio holds 4,000 companies and the person enters the name of the company ranked 3,500
- **THEN** the search finds it.

#### Scenario: Older page data
- **WHEN** the page data is of schema version 1.5.0
- **THEN** the search works by name and ISIN and the page shows no error.

### Requirement: Search matching
The search SHALL ignore capitals and accents, and SHALL match a symbol with or without its exchange ending. An equal
symbol, ISIN or WKN SHALL come before other matches.

#### Scenario: By symbol
- **WHEN** a company has the symbol `ABC.DE` and the person enters `abc`
- **THEN** the search finds that company, before companies whose name contains a word that starts with "abc".

#### Scenario: By ISIN or WKN
- **WHEN** the person enters the ISIN of a company inside a fund, or the WKN of a share held directly
- **THEN** the search finds it.

#### Scenario: Several matches
- **WHEN** three companies match the text
- **THEN** the search lists all three with their shares, and choosing one shows its answer.

### Requirement: Search answer
For a found company the search SHALL say in one sentence whether the person holds it directly, through funds or both,
and SHALL give the share and value of each part and the funds it comes from. For a held fund it SHALL say that this is
a fund the person holds. For a holding not tied to a company it SHALL say so. The answer SHALL not move the content
below it.

#### Scenario: Directly and through funds
- **WHEN** a company is held directly and through two funds
- **THEN** the answer says both, with the direct share and value and those of each of the two funds.

#### Scenario: Only through funds
- **WHEN** a company is held only inside one fund
- **THEN** the answer says that the person holds it through that fund and not directly.

### Requirement: Search without a match
When nothing matches, the search SHALL say that Lens did not find the text. When a part of the portfolio is not looked
inside or not tied to a company, it SHALL give that part's share, say that the company could still be in it, and name
the largest funds concerned. Only without such a part, and when Lens could
value and read every holding, SHALL it answer "No".

#### Scenario: Part not looked inside
- **WHEN** nothing matches and 7% of the portfolio is not looked inside
- **THEN** the answer says that Lens did not find it and that it could be in the 7% Lens has not looked inside.

#### Scenario: Everything looked inside
- **WHEN** nothing matches and every fund is fully looked inside
- **THEN** the answer is "No" and says that nothing the person holds matches.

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
