# How Portfolio Lens works

```
Portfolio Performance  --(read only, local REST API)-->  Portfolio Lens  -->  index.html
  your holdings, trades,                                   |      ^             one page,
  prices and returns                                       v      |             works offline
                                              fund compositions, company data,
                                              benchmark and gold prices (Eulerpool, your key)
                                              company headquarters and issuers (GLEIF, public)
```

1. **Read.** Lens asks PP for the holdings, trades and returns of one open portfolio file, through
   PP's local REST API. PP answers only requests from the same computer.
2. **Look up.** With your own Eulerpool API key, Lens asks for the companies inside each fund, for
   company data and for the prices of the benchmark fund and of gold. GLEIF, a free public register, gives the
   headquarters of companies and the legal entity behind each listing. Requests contain only identifiers such as ISINs, never your amounts.
   Answers are cached, so later runs ask only for what is missing or out of date.
3. **Calculate.** Lens combines your holdings with the fund compositions, compares your returns with
   the benchmark and checks the signal rules.
4. **Write.** Lens writes `index.html`, a single file that loads nothing from the internet,
   `lens-data.json`, the figures of the page as data, `lens-classic.html`, the classic page with every
   detail, and `status.json` for monitoring.

Lens is a job that runs once and exits. Run it every 5 to 15 minutes from a scheduler; a run whose
inputs did not change does almost nothing.

## Do I hold a company?

"What do I own?" has a search, "Do I hold it?". Type a company name, a stock symbol, an ISIN or a WKN, and Lens says
whether you hold it directly, through which funds, and how much. It searches the data in the page, so nothing you type
leaves your browser.

- **Names:** the start of each word is enough. Capitals, accents and endings such as "AG" or "Inc." do not matter.
- **Stock symbols:** they come from the fund data and from PP. The exchange is optional: `ABC` also finds `ABC.DE`. A
  few companies have no symbol in the fund data; search for their name.
- **WKNs:** they come only from PP, so they find what you hold directly.
- **Not found:** Lens says how much of your money it has not looked inside or could not tie to a company, because the
  company could still be there. It says "No" only when nothing is left open.

## Today

The page opens with "Today", the plain figures of what you hold, without a benchmark:

- what your funds and shares are worth, and the change of the last day with prices and overall,
- a chart of the value and of the money you put in, for a week, a month, this year, a year or all of it,
- the money you put in, the gain this year and your return a year,
- where the gain comes from: holdings you still have, holdings you sold, dividends, fees and taxes,
- every holding with its shares, current price, value, change today and gain since you bought it.

What each figure counts is in [Today](calculations.md#today). For these figures a run asks PP for the gains per
period and for the holdings of about 100 earlier days. All of it stays on your computer.

## The page

This part describes the classic page. It follows the light or dark setting of your system and has seven views. A period picked in
one view (year to date, 1, 2, 3, 5 or 10 years, or since the first trade) applies to the others.

- **Overview:** the answer first. A card says whether you are ahead of, behind or about level with the
  benchmark, in money and in percentage points, before taxes. The words follow the size of the gap
  against the usual swing, and a small scale shows where you stand; the card turns red or green only
  when the gap is clear (see [How large a gap is](calculations.md#how-large-a-gap-is)). Below it: the returns before and after taxes next to
  the benchmark's, one line on whether you are ahead of or behind gold, up to three holdings that
  cost the most and three that helped the most, and where every figure comes from. Beside it, or
  below it on a small screen, a chart shows how 100 grew over the period in your portfolio, the
  benchmark and gold. Then what lifts and drags against the benchmark, the returns per
  period, the largest contributors, the first signals and the largest companies.
- **Performance:** every holding with its return, its return against the benchmark, its
  contribution, volatility and largest drop, plus a value bridge, contributions by kind of
  instrument and your open lots against the benchmark.
- **Strategy:** the way of investing as a whole: your bets against the benchmark (each instrument is
  core or a bet, with what it earned before taxes against the same money in the benchmark), what trading, taxes and fund costs cost per year,
  the result of each calendar year, whether the difference to the benchmark and its part at the same
  market exposure (alpha) are more than luck, and what replacing a fund or selling a position would mean, with the tax it would cost. For each fund
  a break-even over 5 and 10 years gives the excess per year, after the fund's costs, above which
  keeping it ends ahead of replacing it with the benchmark. Both sides are assumed sold at the end
  and taxed at the same rate, so keeping only postpones the tax: the break-even is zero when the
  benchmark is flat and below zero when it rises. The benchmark is assumed to return the middle of
  its rolling returns, or 0% when its history is too short. A risk budget card puts the largest
  drop, the tracking error and the largest single company of the portfolio next to the
  benchmark's and next to the limits you set (see [Risk budget](calculations.md#risk-budget)). It opens with the
  same card and chart as the Overview, since the first trade.
- **Signals:** the review signals (see [Signals](calculations.md#signals)).
- **Breakdown:** your look-through exposure as a treemap and a table, grouped by company, country,
  region, sector, industry, currency or revenue region, with a search.
- **Funds:** your funds with their size, number of companies, composition date and how much they
  overlap with each other.
- **Data quality:** how much of your portfolio Lens could look through, and what is missing and why.

Every chart has its values as text next to it, and the page works without scripts, then showing the
1 year figures and the company table.

### The guide

The page explains itself:

- On first opening, a card on the Overview offers a short tour. "Later" hides it.
- The **Guide** button at the top brings back the tour at any time. If you closed the tour before
  its end, the button lets you resume at the same step or start again.
- **Concepts** explains the terms of the page in plain words: look-through, excess return,
  time-weighted return, IRR, percentage points, overlap, drawdown and more. Underlined terms in
  table headers and headings open their explanation in place.
- Every view has a **How to read this view** note, with an example from your own numbers where the
  page has one, such as your largest company and the funds it comes from.
- After an update, new features get a small **New** marker, and the Guide button shows how many there
  are. Open a marker, or choose **What's new** in the Guide menu, to see what a feature does; the
  marker then goes away. On your first opening nothing is marked new, and features older than 180
  days are never marked.

The guide explains what a figure means. It does not advise you to buy or sell anything. It keeps
only its own state in your browser's local storage: whether you answered the card, the tour step,
the page version you last saw and the names of the new features you have seen. Nothing of your portfolio is stored there, and nothing is sent
anywhere. Without scripts, the concepts are listed at the end of the page.

The page contains your holdings and values. Keep it private: open it as a local file or serve it
only behind a login.
