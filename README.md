# Portfolio Lens

Portfolio Lens shows what you really own when you invest through funds, and whether your way of
investing pays off.

It works next to [Portfolio Performance](https://github.com/portfolio-performance/portfolio) (PP).
It reads your portfolio from PP, looks inside each of your funds and ETFs, and writes one web page
that answers three questions:

- **Am I doing better than a simple world ETF?** Your portfolio against a benchmark fund, with the
  same money on the same dates, before and after taxes.
- **What do I own in total?** Your holdings added up by company, country, region, sector, industry
  and currency, through all your funds. Ask for one company by name, stock symbol, ISIN or WKN.
- **What deserves a second look?** Signals measure your holdings against fixed rules. They are
  never advice.
- **What should I do?** You set your own plan: a target mix with bands, limits and exit rules for
  your bets. Lens works out the trades that bring you back to it, the stop and limit orders to keep at
  your broker, and an order list to type in. It never places an order.

Lens only reads. It never changes your portfolio.

**Status:** early development, tested against Portfolio Performance 0.90.0. The plans are in
[`openspec/`](openspec/).

## Notice

Portfolio Lens is an independent project. It is not part of Portfolio Performance and is not
supported by the Portfolio Performance maintainers. It is not affiliated with any data provider.
Fund and company data comes from providers using your own account. Provider permissions and data
completeness are not verified: make sure your plan allows your use, including local caching. Portfolio
Lens is not investment advice: its steps follow rules you set. Use at your own risk.

## Start

You need Portfolio Performance 0.89.0 or newer. Lens is one executable: no Java or other runtime is
needed. It runs on Linux, macOS and Windows. The look-through and the benchmark need an Eulerpool API key. Without it, Lens shows your holdings and returns only.

1. In PP, open your file. Under Preferences > **MCP Server & REST API**, enable the REST API and
   your file. Click **Add client** and copy the token. PP shows it only once.
2. Download the archive for your platform, `portfolio-lens-<version>-<target>.tar.gz`, and its `.sha256`
   file from the [releases page](https://github.com/ulrichlehner/portfolio-lens/releases). Verify and
   unpack it as described in [Releases](docs/releases.md). The download is not signed: on macOS, remove
   the quarantine flag with `xattr -d com.apple.quarantine <file>` (or download with `curl`, which does
   not set it).
3. Put the settings into a file, for example `lens.env`. Keep secrets in files of their own:

   ```bash
   LENS_PP_TOKEN_FILE=/path/to/pp-token
   LENS_EULERPOOL_API_KEY_FILE=/path/to/eulerpool-key
   LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true
   LENS_OUTPUT_DIR=/path/to/output
   ```

   Set the confirmation only if your Eulerpool plan allows storing its data locally.
4. Check the configuration, then make a run:

   ```bash
   set -a; . ./lens.env; set +a
   ./portfolio-lens-<version>-<target>/portfolio-lens check
   ./portfolio-lens-<version>-<target>/portfolio-lens run
   ```

5. Open `index.html` in the output directory. The first runs fill the cache, largest funds first.
   Then run Lens every 5 to 15 minutes from a scheduler.
6. The page opens with "Today": what your funds and shares are worth, how much they changed today and
   overall, your return a year, and every holding with its current price. Six more views answer
   questions in plain words: "How am I doing?", "What drove it?" (each holding
   against the benchmark, and the gap per quarter or year), "What do I own?", with a treemap of
   everything you own and a search that says whether you hold a company, directly or inside your funds, "Is my approach worth it?" (your mix against the benchmark fund alone), "Try
   it", which shows what selling or buying part of a holding would change before you trade, and "What
   should I do?", which turns the plan you set into trades, stop orders for your bets and an order list
   for your broker. "How am I doing?" and "What drove it?" open with "All", the time since your first trade; pick a shorter period above
   the figures.
7. Want every detail? `lens-classic.html` beside it is the classic page, with all signals, data
   quality, every fund and grouping, and a short guided tour. Each view of the page links to it at the
   bottom.

The page contains your holdings and values. Keep it private.

## Configuration

All settings, commands, exit statuses, scheduling and the files Lens writes are in
[docs/configuration.md](docs/configuration.md).

## Releases

How to verify a release, and what a program that runs a release can rely on, is in
[docs/releases.md](docs/releases.md).

## More

- [How Lens works](docs/how-it-works.md): the data flow and the seven views of the page.
- [How the numbers are calculated](docs/calculations.md): benchmark, gold, risk budget,
  look-through, signals and the steps of your plan.
- [Development](docs/development.md): build, test and run against a local PP.
- [AGENTS.md](AGENTS.md): rules for contributors and AI agents.

## License

[Apache License 2.0](LICENSE)
