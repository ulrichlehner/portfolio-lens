# Design

## Context

`OverviewSection.lead` writes the lead card: the verdict, one context line that holds the returns, the tax rate and
its source, the period tax note, the coverage, the benchmark label and the cash note, and a faint line with the
comparison before taxes. The card has the panel background; only the verdict takes `--c-pos` (blue) or `--c-neg`
(orange). `Panel.compare()` already holds PP's TTWROR of the portfolio and the benchmark return of the period, and
`Panel.rankings()` holds the money excess per instrument (lift and drag) or the contributions.

The benchmark name comes from the provider profile and is cached in `benchmark/benchmark.json`. An empty name
records that the profile had none; it is asked again only at the next full refetch (every 30 days).

## Goals / Non-Goals

Goals: the lead card explains the result (who cost the most), matches PP, names the benchmark clearly, and draws the
eye by colour and background. Non-goals: new calculations, new PP or provider requests beyond the name retry, a
redesign of the other views.

## Decisions

### D1 Lead card lines

In this order, each a block on the card's alignment line:

1. Verdict, `--fs-xl`, in the state colour (D3). Unchanged wording.
2. Returns on the same money and the tax basis: "+8.00% vs +9.00% on the same money and dates, after taxes at 27.50%
   (source)". The period tax note follows in the same line as today.
3. Before taxes: "Before taxes: behind by EUR x, +a% vs +b%" (unchanged).
4. PP line: "In Portfolio Performance: TTWROR +p%, IRR +i%, after taxes and fees", from the period's
   `PerformanceRecord` (the figures PP's own view shows). `compare.portfolio()` is the return before taxes when
   there is a benchmark, so it cannot be used here. The line has no benchmark figure: PP's returns are after taxes
   and the benchmark's before, and the comparison lines above already pair them on one basis.
5. Drags and lifts: "Largest drags: A −EUR x, B −EUR y, C −EUR z · Largest lifts: D +EUR u, …", up to three each,
   from the same values as the first ranking (money excess against the benchmark, before taxes), largest first. The
   amounts take the state colours, the names stay `--fg`. The full ranking is the card right below. Without a
   benchmark the source is the contributions and the labels are "Largest losses" / "Largest gains". A side with no
   entries is left out; with none on both sides the line is left out.
6. Benchmark line: "Benchmark: Vanguard FTSE All-World UCITS ETF (USD) Accumulating · IE00BK5BQT80, price return",
   label in `--muted`, name in `--fg`. Without a name the ISIN alone.
Coverage below 99.5% and the cash note stay in line 2, because they qualify that comparison.

Names in lines 5 and 6 are text, never cut (requirement "Text is not cut"); the lines wrap.

### D2 Tokens

New tokens on `:root`, light / dark, all checked for 4.5:1 against their surfaces:

| Token | Light | Dark | Use |
| :--- | :--- | :--- | :--- |
| `--good` | `#1a7f37` | `#5cc884` | text: ahead, gains |
| `--bad` | `#c2361f` | `#f2836a` | text: behind, losses |
| `--good-bg` | `#f1f9f3` | `#17281d` | background of a card in the good state |
| `--bad-bg` | `#fef5f2` | `#2f1c18` | background of a card in the bad state |

Measured contrast: `--good` 4.74 and `--bad` 5.09 on their light tints, 7.4 and 6.33 in dark. `--muted` stays above
5.5 on both tints. `--faint` light `#6d747a` reaches only 4.42 on the tints, so it becomes `#666d73` (4.74 or more on
every light surface, including `--warn-bg` and `--info-bg`).

Data colours: `--c-pos` becomes the green and `--c-neg` the red of the bars (`#2e9a50` / `#d2462e` light,
`#4cbf78` / `#ec7356` dark; bars need no text contrast but must stand apart from the panel). `--c-share` and
`--c-share-2` take the former blue values (`#2a78d6` / `#9cc3ef` light, `#5b9be6` / `#2d4f78` dark), so green means
gain only. Red-green is the pair most people read as good and bad, and the user asked for it; it is the pair hardest
to tell apart with a red-green colour deficiency. The guide's rule "Signs, direction and marks besides colour" already
requires sign and side of the zero line, so no value depends on colour alone. The verdict says "Ahead" or "Behind" in
words.

### D3 State background

`.lead.pos` takes `--good-bg` and a 4 px left border in `--good`, `.lead.neg` `--bad-bg` and `--bad`; even keeps the
panel. Only the lead card carries a state background. Warnings keep `--warn-bg`, information `--info-bg`. More tinted
cards would dilute the focus, so the guide limits a state background to one card per view, plus warnings.

### D4 Benchmark name retry

The refresher requests the provider at most once a day already (it returns the cache when `lastFetch` is today).
The daily update now asks the profile when the stored name is missing or empty, not only when it is missing. No
cache field is added. Provider requests rise by at most one a day, only while the name is missing.

## Risks / Trade-offs

- Red and green are harder to separate for some readers; mitigated by words, signs and bar direction (D2).
- The lead card gets taller (up to seven lines). The lines are short and the meta line is optional; the card stays
  above the key figures.
- Names of drags can be long; they wrap.

## Verification

- Unit tests: the lead card lines and the drags and lifts against the ranking (`PerformancePageTest`), the retry
  (`BenchmarkRefresherTest`), the contrast of every text level on the tints (`StyleTest`).
- Real run, then the page in the browser in light and dark: lead card order, colours, contrast of the tints.
