# Configuration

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
| `LENS_CORE` | not set | ISINs of your core, separated by commas; only these instruments, and the benchmark fund, count as core in the bets card of the Strategy view. Without it, a fund with at least half of its weight in common with the benchmark's holdings is core |
| `LENS_BETS` | not set | named groups of bets, such as `Tech=ISIN1+ISIN2;Energy=ISIN3`; each group is one row of the bets card, and an ISIN belongs to one group only |
| `LENS_REGISTER_LOOKUP` | `true` | look up company headquarters and legal entities at GLEIF; with `false`, listings of one company are not merged (see [Look-through](calculations.md#look-through)) |
| `LENS_REQUEST_BUDGET` | `20000` | Eulerpool request units per rolling 24 hours |
| `LENS_RUN_TIMEOUT` | `PT2M` | time limit for provider work in one run; the rest waits for the next run |
| `LENS_CACHE_DIR` | `$XDG_CACHE_HOME/portfolio-lens`, else `~/.cache/portfolio-lens` | cache and run state |
| `LENS_OUTPUT_DIR` | required for `run` | where `index.html`, `lens-classic.html`, `lens-data.json` and `status.json` are written |
| `LENS_LOG_LEVEL` | `INFO` | `FINE` adds one line per provider and register request (type, outcome, HTTP status, ISIN) and one per company lookup put on hold; JDK loggers stay at `INFO` |

`true` and `false` are the only accepted values of the switches; anything else is an error. The
three limits accept a percentage above 0 and at most 100, written with a decimal point rather than
a comma; anything else is an error. They have no defaults, and `check` shows each limit or that it
is not set.

## Local storage confirmation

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
portfolio-lens check   # configuration, PP version and file; no provider request, no page
```

```bash
portfolio-lens run     # one complete run
```

| Status | Meaning |
| :--- | :--- |
| 0 | success, nothing changed, or another run holds the lock |
| 64 | configuration error, or `check` found a key without the confirmation |
| 69 | Portfolio Performance not reachable, token rejected, or incompatible API |
| 70 | unexpected error |
| 73 | output or cache directory cannot be written |
| 75 | Portfolio Performance answers, but the file is not open or not enabled for the REST API |

Status 75 is temporary: it usually means PP was restarted and the file is not open yet. A host can
wait and try again without a time limit, and still treat 69 as an error.

A failed run leaves the previous page in place and records the failure in `status.json`.

Each run logs one line with its provider and register requests by type (fund composition, company
profile, classification search, revenue split, GLEIF register) and outcome (found, not found,
failed). A lookup that fails waits before its retry, from one hour up to a week, so a company the
provider cannot answer does not cost a request on every run.

When the provider answers that you made too many requests, Lens sends it nothing until the time it
names, which can be the start of the next month; `nextAttemptAt` in `status.json` shows it. The page
keeps the comparison up to the last day with prices. A new key ends the wait with the next run.

## Scheduling

The job does not schedule itself. Examples, with the configuration in `/etc/portfolio-lens.env`:

```bash
# cron, every 10 minutes
*/10 * * * * set -a; . /etc/portfolio-lens.env; /opt/portfolio-lens/portfolio-lens run
```

```bash
# a shell loop, for example in a container
while true; do portfolio-lens run; sleep 600; done
```

A systemd timer with `OnUnitActiveSec=10min` and `EnvironmentFile=` works the same way.
Overlapping runs are safe: a run that finds another one active exits without changes.

PP answers only requests to `127.0.0.1`, `[::1]` or `localhost`, so Lens must run on the same
machine as PP or in the same network namespace (a container started with
`--network container:<pp>`).

## Data on disk

- `LENS_CACHE_DIR`: compositions, company profiles, revenue splits, fund running costs and the
  benchmark's largest constituent (`benchmark-leader.json`) (only with the confirmation), GLEIF register data, and `state.json` (request budget, backoff, attempt
  times, lookups on hold by identifier, input fingerprint; no amounts, no provider payloads, no
  secrets). The directory is created readable only by its owner.
- `LENS_OUTPUT_DIR`: `index.html`, `lens-classic.html`, `lens-data.json` and `status.json`. The pages contain your
  holdings and values; serve them only behind authentication.
- `index.html` is the page, with the page data inside; `lens-classic.html` is the classic page with every detail.
  Each is one file that loads nothing from the internet, and both are replaced together. Earlier releases wrote the
  page as a preview, `lens-next.html`; a run removes that file, so link `index.html` instead. A build without the
  page in `web/` writes the classic page as `index.html`.
- `lens-data.json` holds the figures of the page as data: holdings, values, returns and the look-through, with
  `schemaVersion` and `generatedAt`. With the benchmark fund's composition (a provider key with the confirmation,
  and no `LENS_CORE`) it also holds each of your companies' weight in the benchmark and the benchmark's split by
  line of business and country, never the benchmark's own list of holdings. With benchmark prices it also holds
  the gap to the benchmark per quarter or calendar year of each period, which takes one more read from PP for
  each of those stretches, and the fund fees a year of your funds and of the benchmark, with each fund's running cost (TER). Each company also has the ISINs, stock symbols and WKNs Lens knows. It is as private as the page and is written with the same permissions. Lens
  replaces it together with the page; a failed run leaves both in place. The format is not yet part of the public
  interface, only its schema version is.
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
