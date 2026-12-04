# Portfolio Lens

Portfolio Lens shows what you really own when you invest through funds, and whether your way of
investing pays off.

It works next to [Portfolio Performance](https://github.com/portfolio-performance/portfolio) (PP).
It reads your portfolio from PP, looks inside each of your funds and ETFs, and writes one web page
that answers three questions:

- **Am I doing better than a simple world ETF?** The page compares your portfolio with a benchmark
  fund, with the same money on the same dates, before and after taxes, and names the holdings that
  helped or cost the most.
- **What do I own in total?** If you hold an S&P 500 ETF, a world ETF and Apple shares, you hold
  Apple three times. Lens adds it all up by company, country, region, sector, industry and currency.
- **What deserves a second look?** Signals point at things such as two funds that overlap heavily,
  a position that has trailed the benchmark for years, or costs that eat a large part of the gains.
  They are measurements against fixed rules, never advice.

Lens only reads. It never changes your portfolio.

**Status:** early development, tested against Portfolio Performance 0.90.0. The plans are in
[`openspec/`](openspec/).

## Notice

Portfolio Lens is an independent project. It is not part of Portfolio Performance and is not
supported by the Portfolio Performance maintainers. It is not affiliated with any data provider.
Fund and company data comes from providers using your own account. Provider permissions and data
completeness are not verified: make sure your plan allows your use, including local caching. Use at
your own risk.

## How it works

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
4. **Write.** Lens writes `index.html`, a single file that loads nothing from the internet, and
   `status.json` for monitoring.

Lens is a job that runs once and exits. Run it every 5 to 15 minutes from a scheduler; a run whose
inputs did not change does almost nothing.

## The page

The page follows the light or dark setting of your system and has seven views. A period picked in
one view (year to date, 1, 2, 3, 5 or 10 years, or since the first trade) applies to the others.

- **Overview:** the answer first. A card says whether you are ahead of or behind the benchmark, in
  money and in percentage points, before taxes. Below it: the returns before and after taxes next to
  the benchmark's, one line on whether you are ahead of or behind gold, up to three holdings that
  cost the most and three that helped the most, and where every figure comes from. Beside it, or
  below it on a small screen, a chart shows how 100 grew over the period in your portfolio, the
  benchmark and gold. Then what lifts and drags against the benchmark, the returns per
  period, the largest contributors, the first signals and the largest companies.
- **Performance:** every holding with its return, its return against the benchmark, its
  contribution, volatility and largest drop, plus a value bridge, contributions by kind of
  instrument and your open lots against the benchmark.
- **Strategy:** the way of investing as a whole: what trading, taxes and fund costs cost per year,
  the result of each calendar year, whether the difference to the benchmark and its part at the same
  market exposure (alpha) are more than luck, and what replacing a fund or selling a position would mean, with the tax it would cost. For each fund
  a break-even over 5 and 10 years gives the excess per year, after the fund's costs, above which
  keeping it ends ahead of replacing it with the benchmark. Both sides are assumed sold at the end
  and taxed at the same rate, so keeping only postpones the tax: the break-even is zero when the
  benchmark is flat and below zero when it rises. The benchmark is assumed to return the middle of
  its rolling returns, or 0% when its history is too short. A risk budget card puts the largest
  drop, the tracking error and the largest single company of the portfolio next to the
  benchmark's and next to the limits you set (see [Risk budget](#risk-budget)). It opens with the
  same card and chart as the Overview, since the first trade.
- **Signals:** the review signals (see [Signals](#signals)).
- **Breakdown:** your look-through exposure as a treemap and a table, grouped by company, country,
  region, sector, industry, currency or revenue region, with a search.
- **Funds:** your funds with their size, number of companies, composition date and how much they
  overlap with each other.
- **Data quality:** how much of your portfolio Lens could look through, and what is missing and why.

Every chart has its values as text next to it, and the page works without scripts, then showing the
1 year figures and the company table.

The page contains your holdings and values. Keep it private: open it as a local file or serve it
only behind a login.

## Quick start

You need Portfolio Performance 0.89.0 or newer and a Java 21 runtime. An Eulerpool API key is
needed for the look-through and the benchmark; without it Lens shows your holdings and returns only.

### 1. Turn on PP's REST API

In Portfolio Performance, with your file open:

1. Preferences > **MCP Server & REST API**: tick *Enable MCP server and REST API (localhost only)*.
2. Enable your portfolio file there, optionally with an alias.
3. Click **Add client** and copy the token. It is shown only once.

### 2. Download Lens

Download `portfolio-lens-<version>.tar.gz` and its `.sha256` file from the
[releases page](https://github.com/ulrichlehner/portfolio-lens/releases), then verify and unpack
it as described in [Releases](#releases).

### 3. Configure

Put the settings into a file, for example `lens.env`, and keep secrets in files of their own:

```bash
LENS_PP_TOKEN_FILE=/path/to/pp-token
LENS_EULERPOOL_API_KEY_FILE=/path/to/eulerpool-key
LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true
LENS_OUTPUT_DIR=/path/to/output
```

Set `LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true` only if your Eulerpool plan allows storing its
data locally (see [Local storage confirmation](#local-storage-confirmation)). All settings are in
[Configuration](#configuration).

### 4. Check and run

```bash
set -a; . ./lens.env; set +a
java -jar portfolio-lens-<version>/portfolio-lens.jar check
```

```bash
java -jar portfolio-lens-<version>/portfolio-lens.jar run
```

Open `index.html` in the output directory. The first run with a new key fills the cache over
several runs, largest funds first, so the page gets more complete with each run. Then schedule it
(see [Scheduling](#scheduling)).

## Configuration

Settings come from environment variables, or from a properties file given with
`--config <file>` (environment variables win). Every secret can also be read from a file named by
the `_FILE` variant. Secrets are never accepted as command-line arguments and never appear in logs,
the page or the status file.

| Setting | Default | Meaning |
| :--- | :--- | :--- |
| `LENS_PP_URL` | `http://127.0.0.1:5712` | Portfolio Performance REST API; loopback only |
| `LENS_PP_TOKEN` / `LENS_PP_TOKEN_FILE` | required | token from *Add client* |
| `LENS_PP_FILE` | the only enabled file | file id or alias |
| `LENS_REPORTING_CURRENCY` | the file's base currency | currency of all amounts |
| `LENS_EULERPOOL_API_KEY` / `LENS_EULERPOOL_API_KEY_FILE` | none | your Eulerpool API key |
| `LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED` | `false` | `true` confirms that your Eulerpool plan allows storing its data locally; the key has no effect without it |
| `LENS_GOLD` | `DE000A0S9GB0` | ISIN of an exchange-traded gold product to compare the portfolio with, or `none` to turn the gold comparison off; used only with a benchmark, and needs what it needs |
| `LENS_BENCHMARK` | `IE00BK5BQT80` | ISIN of an ETF to compare the portfolio with, or `none` to turn the benchmark off; needs the Eulerpool key and `LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true` |
| `LENS_TAX_RATE` | inferred | rate of the tax on investment income in percent, such as `27.5`, for the comparison after taxes; without it Lens infers the rate from the taxes booked on realized gains and dividends and matches it to a known flat rate, such as the Austrian 27.5%, when close; income tax and other personal taxes are not modelled |
| `LENS_LIMIT_DRAWDOWN` | not set | your limit for the largest drop in percent, such as `25`, shown in the risk budget card |
| `LENS_LIMIT_TRACKING_ERROR` | not set | your limit for the tracking error against the benchmark in percent, such as `5` |
| `LENS_LIMIT_COMPANY` | not set | your limit for the largest single company's share in percent, such as `10` |
| `LENS_REGISTER_LOOKUP` | `true` | look up company headquarters and legal entities at GLEIF; with `false`, listings of one company are not merged (see [Look-through](#look-through)) |
| `LENS_REQUEST_BUDGET` | `20000` | Eulerpool request units per rolling 24 hours |
| `LENS_RUN_TIMEOUT` | `PT2M` | time limit for provider work in one run; the rest waits for the next run |
| `LENS_CACHE_DIR` | `$XDG_CACHE_HOME/portfolio-lens`, else `~/.cache/portfolio-lens` | cache and run state |
| `LENS_OUTPUT_DIR` | required for `run` | where `index.html` and `status.json` are written |
| `LENS_LOG_LEVEL` | `INFO` | `FINE` adds one line per provider and register request (type, outcome, HTTP status, ISIN) and one per company lookup put on hold; JDK loggers stay at `INFO` |

`true` and `false` are the only accepted values of the switches; anything else is an error. The
three limits accept a percentage above 0 and at most 100, written with a decimal point rather than
a comma; anything else is an error. They have no defaults, and `check` shows each limit or that it
is not set.

### Local storage confirmation

Each run is a new process, so Lens can only use provider data that it stores in its cache, and the
page itself keeps results derived from it. Therefore provider data is requested and used only with
`LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true`.

If a key is set without that confirmation, Lens makes no provider request, deletes provider data
left in its cache, and shows the holdings without a breakdown. This state does not go unnoticed:

- `check` fails and names the setting,
- every `run` logs a warning,
- `status.json` has `"providerData": "unconfirmed"`,
- the page shows a banner at the top naming `LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true`.

Turning the confirmation off later deletes the stored provider data on the next run. Register data
from GLEIF is kept.

## Commands and exit statuses

```bash
java -jar portfolio-lens.jar check   # configuration, PP version and file; no provider request, no page
```

```bash
java -jar portfolio-lens.jar run     # one complete run
```

| Status | Meaning |
| :--- | :--- |
| 0 | success, nothing changed, or another run holds the lock |
| 64 | configuration error, or `check` found a key without the confirmation |
| 69 | Portfolio Performance not reachable, token rejected, file not open, or incompatible API |
| 70 | unexpected error |
| 73 | output or cache directory cannot be written |

A failed run leaves the previous page in place and records the failure in `status.json`.

Each run logs one line with its provider and register requests by type (fund composition, company
profile, classification search, revenue split, GLEIF register) and outcome (found, not found,
failed). A lookup that fails waits before its retry, from one hour up to a week, so a company the
provider cannot answer does not cost a request on every run.

## Scheduling

The job does not schedule itself. Examples, with the configuration in `/etc/portfolio-lens.env`:

```bash
# cron, every 10 minutes
*/10 * * * * set -a; . /etc/portfolio-lens.env; java -jar /opt/portfolio-lens/portfolio-lens.jar run
```

```bash
# a shell loop, for example in a container
while true; do java -jar portfolio-lens.jar run; sleep 600; done
```

A systemd timer with `OnUnitActiveSec=10min` and `EnvironmentFile=` works the same way.
Overlapping runs are safe: a run that finds another one active exits without changes.

PP answers only requests to `127.0.0.1`, `[::1]` or `localhost`, so Lens must run on the same
machine as PP or in the same network namespace (a container started with
`--network container:<pp>`).

## How the numbers are calculated

### Comparison with the benchmark

The benchmark is a fund you could have bought instead. Without `LENS_BENCHMARK` it is the Vanguard
FTSE All-World UCITS ETF (USD) Accumulating, `IE00BK5BQT80`, a broad world equity ETF that
reinvests its dividends. Set `LENS_BENCHMARK` to another ISIN to compare with another ETF, or to
`none` to turn it off.

Lens asks: what if every euro that went into or came out of your holdings had gone into or come out
of the benchmark on the same day? It keeps one benchmark account per period that copies the cash
flows of your holdings:

- what each holding was worth at the start of the period goes in on that day,
- each purchase goes in with its amount, and each sale comes out with its amount,
- each dividend comes out on its day,
- each amount buys or sells benchmark units at the benchmark price of that day.

Amounts of the same day are netted first. If you take out more than the account holds, its balance
goes below zero and the figures stay defined. Your side is what your holdings earned, with the
taxes they paid added back. The benchmark side is what the account earned: its value at the end,
plus what came out, less what went in. Both are shown as returns on the same average capital, in
which each amount counts for the share of the period it stayed in. Purchases and sales are copied
without their fees, so the fees count against your side only.

Cash is not part of either side: a deposit that stays in a cash account changes nothing. A holding
is left out of both sides when PP reports incomplete trade data for it, when it has a short
position or a position type Lens does not know, when a purchase or sale has no value, when it has
no value at the start although it was held, or when a day with one of its cash flows has no
benchmark price. The page then names the compared share of your holdings, each weighed by the
larger of its value at the start and at the end, and how many holdings were left out for each
reason. The holdings that cost or helped the most, in the card and in the Performance view, are
compared lot by lot, so their figures need not add up to the card's.

Both sides use the same basis, following the practice of the investment industry (GIPS):

- **Before taxes**, after fees and fund costs, is the fair comparison of the investments. The
  Overview leads with this figure.
- **After taxes** is what you would keep if both sides were sold on the comparison date. The
  benchmark pays your tax rate on its gains. Your portfolio counts the taxes you actually paid
  plus the tax a sale today would cost, since the first trade; in a shorter period it is taxed at
  the rate on that period's gains, like the benchmark, and the page says which basis it uses.
  It is the second row of the card's table. Without a tax rate there is no comparison after taxes.
- The figures as PP shows them (time-weighted and money-weighted return, after taxes and fees) are
  named next to the comparison, so you can match them with PP.
- The time-weighted return before taxes, used for the returns per period against the benchmark and
  the growth chart, comes from short intervals: PP reports returns after the taxes you paid, so
  Lens adds the taxes of each interval back and links the intervals. The intervals end on the
  comparison date's day of each month (see below), on every 31 December and at every period's
  start.
- From at least 36 monthly returns Lens reports tracking error, information ratio, beta and alpha,
  with a risk-free rate of zero. Beta shows how much of the difference comes from more or less
  market exposure, including cash the benchmark does not hold.
- From the same returns Lens says whether the excess, and separately alpha, is consistent with luck
  or distinguishable from it at the 95% level, and how many years telling it from zero takes: the
  years needed are (1.96 / ratio)², and a figure is distinguishable when they are at most the years
  measured. For the excess the ratio is the information ratio. For alpha it is alpha divided by the
  residual risk, the annualized spread of the monthly returns that the benchmark does not explain
  at the measured beta. An excess that comes only from holding more or less of the market, such as
  cash, can thus be distinguishable from luck while alpha is not. Without residual risk, when the
  portfolio moves exactly as a mix of the benchmark and cash, the page leaves the verdict on alpha
  out. The test treats the months as independent and leaves out the uncertainty of beta.
- From 5% upward the cash share of the portfolio is named next to the comparison.

For each interval Lens makes two requests to PP: one for the portfolio's return and one for the
dividends of each holding. A holding with one dividend in an interval has it taken out of the
account on its date; several dividends in one interval are taken out together on the interval's
last day, because PP reports only their sum and the date of the last one. That is about 26
requests per year of history, made only with a benchmark and only when the portfolio changed.

Benchmark prices come from Eulerpool and are converted to your currency with the provider's
exchange rates. Lens asks for the whole history once, from 2000, and then only for new days; how far
back it goes depends on the provider (for the default benchmark, 2 January 2020). A period that
opens earlier has no benchmark return. The benchmark is
measured by price only, so a distributing ETF would understate its return: use an accumulating ETF,
such as an MSCI ACWI or FTSE All-World accumulating ETF. The benchmark costs one to three provider
requests per day, counted against `LENS_REQUEST_BUDGET`.

Eulerpool has closing prices only, so during the day the newest benchmark price is usually from the
day before. Both sides must end on the same day, so the performance periods, and with them every
figure of the Overview card, the Performance view and the Strategy view, end on the comparison
date: the valuation date, or the newest benchmark price day when that is earlier. With gold, its
newest price day counts as well. A price more than 7 days older than the valuation date does not
hold the date back, because that yardstick is not compared at all. The page then says "Compared up
to" with that date. The holdings views and the open lots stay on the valuation date, because PP
reports the current value of an open lot only for that day. Once the next price arrives, the next
run recalculates up to it.

Since the first trade, the comparison in money starts on the comparison start: the first day with
benchmark prices, and with gold the first day with both, when that is after your first trade. A
position you held on that day counts with its value on that day, as if you had put that amount in
then, so the comparison covers all of your capital instead of leaving out what you bought earlier.
This costs one more request to PP. The page says "Compared from" with that date. Your own figures
since the first trade (the time-weighted and money-weighted return, the value bridge and the
contributions) still cover the whole history. After taxes, a comparison from the comparison start
uses the basis of a shorter period, because some of the taxes you paid belong to earlier years; the
Strategy view then estimates the extra taxes per year on that basis and leaves out the step from
before to after taxes.

### Risk budget

The risk budget card in the Strategy view covers the period since the first trade, from the
comparison start, and is shown only with a benchmark. Each row shows your portfolio, the benchmark
and your limit. A value above your limit, compared after rounding to two decimals of a percent, is
marked "above your limit"; a limit you did not set shows "not set". Lens only reports against the
limits: no signal, no field in `status.json` and no exit status depends on them.

- Largest drop: the largest fall from a previous high of the growth before taxes, measured for both
  sides on the same month ends that the growth chart uses. A drop within a month can be deeper.
- Tracking error: the figure from the comparison above, which needs at least 36 monthly returns;
  the benchmark's is 0%.
- Largest single company: for the portfolio, the company with the largest share in the
  look-through, labelled approximate, because funds without a composition are missing and listings
  that GLEIF does not link to their company count separately. For the benchmark, the largest
  weight in the benchmark fund's own composition, with its name.

The benchmark's composition costs one Eulerpool request at most every 30 days, counted against
`LENS_REQUEST_BUDGET`, and only with the local storage confirmation. Its constituents are not
looked up, and it does not enter the look-through, exposures or signals. Only the name and weight
of its largest constituent are kept, or that no usable composition was available.

### Comparison with gold

Gold is a second, very different yardstick. Without `LENS_GOLD` Lens prices it with Xetra-Gold,
`DE000A0S9GB0`, a physically backed gold product traded in euros. The comparison works exactly
like the benchmark's: the same purchases, sales and dividends copied into one gold account at the
gold price of each day, from the same start. The line below the card's table compares before taxes,
like the verdict. Tax rules that treat gold differently, such as the German exemption after
one year, are not applied. Gold appears only in the card on the Overview and in the Strategy view,
as one line below the table and in the chart; the card's colour follows the benchmark. Gold prices
are cached in their own file and cost one to three more provider requests per day. When gold
prices cover another share of your holdings than the benchmark's, the line says how much it
compares.

### The growth chart

The chart shows what 100 at the start of the period became in your portfolio, the benchmark and
gold, with one point per interval (see above). It is time-weighted and before taxes: your line is
PP's return with the taxes added back, the others are price returns. The table beside it copies the
cash flows of your holdings into the benchmark, so the end values can differ from the table,
because purchases, sales and dividends count in the table but not in the chart, and cash counts in
the chart but not in the table. A period that opens before the first
benchmark price starts at the first date with one. The values are listed below the chart.

### Colours

A figure whose sign is good or bad for you, such as a difference to the benchmark or gold, an
excess, a contribution, a gain or the return of a holding, is green when it is up and red when it
is down; the sign stays in the text. Where your return stands next to the benchmark's, only the
difference is coloured. Values, shares, costs, fees, taxes, rates and risk measures keep the normal
text colour. Tables with more than five rows shade every other row.

### Look-through

Lens multiplies the value of each fund you hold by the weight of each company in that fund and adds
everything up with your direct holdings.

Share classes and depositary receipts of one company, such as Alphabet's class A and class C
shares, count as one company when GLEIF links their ISINs to the same legal entity (LEI). The
merged company takes the name of its largest listing, its row names the other listings, and it
counts as one company in the Breakdown, the fund overlaps, the signals and the risk budget. Lens
asks GLEIF for the 500 largest companies by value, one request per ISIN at about one per second,
so the first pass spreads over several runs; answers are kept for 30 days. A listing without a
GLEIF record, a company below the 500 largest, or `LENS_REGISTER_LOOKUP=false` leaves the
listings apart, and a merge appears once GLEIF has answered.

Some funds report holdings that add up to slightly more than 100%, balanced by negative cash and
currency rows without a security identifier. Lens uses such a composition with its real weights
when these rows net to at most -10% of the fund, and shows the net as "Net cash of funds". A larger
negative net likely means leverage, and the fund stays unresolved.

The first fill needs about two Eulerpool requests per company (profile and revenue regions) plus a
few per fund: about 8,000 of the default 20,000 daily units for 4,000 companies. Each run stops
provider work after `LENS_RUN_TIMEOUT`, so a first fill spreads over several runs; funds are filled
largest first, and nothing resolved in an earlier run is lost. Fund compositions are refreshed at
most once a day, fund running costs (TER) at most every 30 days. `status.json` and the page show
the units used.

Grouping by market classification (developed, emerging) is not available yet.

### Signals

Signals are measurements against fixed rules. They are not recommendations and do not rate any
position. The thresholds cannot be configured.

| Kind | Rule | Threshold |
| :--- | :--- | :--- |
| `behind-benchmark` | excess return before taxes over the benchmark is below zero in the holding windows of the periods 1 year, 3 years and since the first trade; identical windows count once | 2 windows |
| `behind-portfolio` | time-weighted return is below the portfolio's, both before taxes, in the periods 1 year, 3 years and since the first trade that the instrument was held for the whole period | 2 periods |
| `return-for-risk` | over the longest period held for the whole period, the return is lower and the maximum drawdown larger than the benchmark's | period of at least 1 year |
| `fund-duplication` | overlap of two decomposed funds | 50 % |
| `held-via-funds` | a company held directly whose exposure through funds is at least this share of the portfolio's look-through total | 1 % |
| `small-position` | value of a held instrument as a share of the securities value on the valuation date | below 0.5 % |
| `lot-at-loss` | return of an open lot since purchase, as reported by Portfolio Performance | -10 % or lower |
| `costs-vs-result` | fees and taxes as a share of the gross result over 1 year (money contribution plus fees and taxes), when that result is positive | 25 % |

- Holdings and open lots held under 30 days, and instruments with trade warnings from PP, fire no
  signal that depends on their performance or lots. The Signals view says how many were left out
  and why.
- A kind whose input is missing is listed as not evaluated with the reason, for example no
  benchmark prices, fewer than two decomposed funds, or no look-through.
- `costs-vs-result` covers transaction fees and taxes only, because fund running costs are not
  available. The signal says so.
- Signals use data the run has already read and send no additional requests.

## Data on disk

- `LENS_CACHE_DIR`: compositions, company profiles, revenue splits, fund running costs and the
  benchmark's largest constituent (`benchmark-leader.json`) (only with the confirmation), GLEIF register data, and `state.json` (request budget, backoff, attempt
  times, lookups on hold by identifier, input fingerprint; no amounts, no provider payloads, no
  secrets). The directory is created readable only by its owner.
- `LENS_OUTPUT_DIR`: `index.html` and `status.json`. The page contains your holdings and values;
  serve it only behind authentication.
- `status.json` has the state of the run and of each part (`performance`, `benchmark` and `gold`
  with their state, the reason when they are not usable, the oldest and the newest price day
  as `firstPriceDate` and `lastPriceDate`, `signals`
  with `evaluated`, `reason` and `count` per kind) and the provider units used. It has no names,
  identifiers, amounts or returns of your holdings.

For 4,000 companies the page is about 1.6 MB, about 0.3 MB compressed. To serve it, compress it,
for example with Caddy:

```
handle_path /lens/* {
	root * /srv/portfolio-lens
	encode zstd gzip
	file_server
}
```

## Releases

A release follows a merge into `main` that contains a feature, a fix or a breaking change. Releases
are published on the GitHub releases page of this repository; the latest release there is the newest
final release. A version such as `X.Y.Z-rc.N` is a prerelease for testing an integration. Each
release has two files:

- `portfolio-lens-<version>.tar.gz`
- `portfolio-lens-<version>.tar.gz.sha256`

Verify and unpack (Linux; on macOS use `shasum -a 256 -c`):

```bash
sha256sum -c portfolio-lens-<version>.tar.gz.sha256
tar -xzf portfolio-lens-<version>.tar.gz
```

The archive has one directory `portfolio-lens-<version>/` with `portfolio-lens.jar`, `lib/` (the
runtime library), `LICENSE` and `NOTICE` (the notice above and the third-party licenses). `lib/`
must stay next to the jar. The checksum detects damaged downloads; the archive is not signed.

What a program that runs a release, for example a container on a server, can rely on:

- It needs a Java 21 runtime, for example the image `eclipse-temurin:21-jre`, and runs
  `java -jar portfolio-lens.jar check` and `java -jar portfolio-lens.jar run` as described in
  [Commands and exit statuses](#commands-and-exit-statuses). The exit statuses are 0, 64, 69, 70
  and 73.
- Configuration is only through the `LENS_*` settings in [Configuration](#configuration), as
  environment variables or a `--config` file. Secrets are never passed as arguments.
- Provider data needs `LENS_EULERPOOL_API_KEY` and `LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true`;
  with the key alone, `check` fails with status 64.
- Portfolio Performance's REST API must be reachable at `127.0.0.1:5712` on the loopback interface
  of the process, so the container shares Portfolio Performance's network namespace or uses a
  forwarder that keeps the `Host` header.
- `LENS_OUTPUT_DIR` receives `index.html` and `status.json`; monitor `status.json`. `LENS_CACHE_DIR`
  holds the cache and the run state. Both must be persistent directories. Only one run at a time
  uses a cache directory; a lock file guards it, and a second run exits with status 0.
- A release reads the cache of the previous release or rebuilds it by itself.

## Versions

Portfolio Lens uses [Semantic Versioning](https://semver.org/). Releases are tagged `vX.Y.Z`. The
commit types of a merged pull request decide the version: a breaking change raises the major
version, `feat` the minor version, `fix` and `perf` the patch version. The commands, settings, exit
statuses, `status.json` and the cache format are the interface the version number describes. Builds
made during development report `0.0.0-SNAPSHOT`. Details are in [AGENTS.md](AGENTS.md#versioning).

## Development

Requirements on the host: git and Docker. No Java or Maven: everything runs in a container.

```bash
scripts/dev.sh            # list of commands
scripts/dev.sh test       # unit and integration tests
scripts/openspec list     # OpenSpec changes
```

Or open the folder in VS Code and choose "Dev Containers: Reopen in Container". The rules for
contributors and AI agents are in [AGENTS.md](AGENTS.md). New features are planned with
[OpenSpec](https://openspec.dev) in [`openspec/`](openspec/) before code is written.

### Running against Portfolio Performance on this machine

PP on the host accepts only loopback requests. `scripts/dev.sh check` and `scripts/dev.sh run`
start a forwarder inside the container (`.devcontainer/pp-forward.sh`, socat) that listens on the
container's `127.0.0.1:5712` and connects to `host.docker.internal:5712`, so Lens keeps talking to
`http://127.0.0.1:5712`. With Docker Desktop on macOS this reaches PP on the Mac's loopback. If it
does not work, enable host networking in Docker Desktop and run the container with
`--network host`.

1. Copy [`docs/lens.env.example`](docs/lens.env.example) to `scratch/lens.env` (gitignored).
2. Put the PP token into `scratch/pp-token` and, if you use Eulerpool, the key into
   `scratch/eulerpool-key`.
3. Start PP with the file open, then check the configuration and make a run:

```bash
scripts/dev.sh check
```

```bash
scripts/dev.sh run
```

The page is written to `scratch/out/index.html`; `scripts/dev.sh page` opens it in the browser on
the Mac. In a dev container terminal it serves the page on `localhost:8765` (loopback only) and
opens it through VS Code. In the Claude desktop app, the `lens-page` entry of
`.claude/launch.json` serves it in the browser pane. The cache lives in the Docker volume
`portfolio-lens-cache` (`scripts/dev.sh purge` removes it). Options after the command go to Lens,
for example `scripts/dev.sh run --config <file>`.

In VS Code, *Run and Debug* has the same commands: "Lens check (Docker)", "Lens run (Docker)",
"Lens run and open the page (Docker)", "Open the page" and "Tests (Docker)" work in a window on
the Mac and in the dev container. "Lens run (debug)" and "Lens check (debug)" start Lens in the Java
debugger and work only in the dev container; they keep their cache in `scratch/cache`.

A fresh PP workspace has no exchange rates until its first ECB download; until then PP converts
foreign currencies 1:1, and Lens marks those holdings as missing conversion instead of using the
values.

## License

[Apache License 2.0](LICENSE)
