package io.portfoliolens.page;

import java.math.BigDecimal;
import java.text.MessageFormat;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.core.ReviewSignals;
import io.portfoliolens.core.ReviewSignals.Signal;
import io.portfoliolens.page.LookThroughViewPresenter.CompanyRow;
import io.portfoliolens.page.LookThroughViewPresenter.Model;
import io.portfoliolens.page.PerformanceSection.Cell;
import io.portfoliolens.page.PerformanceSection.Col;
import io.portfoliolens.page.PerformanceSection.Fit;
import io.portfoliolens.page.PerformanceSection.Panel;
import io.portfoliolens.page.PerformanceSection.Row;
import io.portfoliolens.page.PerformanceSection.Table;

/**
 * The Overview view, the entry point of the page. It answers first whether the portfolio is ahead of or behind the
 * benchmark and why: a lead card, then what lifts and drags against the benchmark next to the returns per period,
 * then the contributors, the first signals next to the largest exposures, and the data quality line (change
 * page-clarity, design D3). It uses only what the page already has, and every part leads to its view. The parts that
 * depend on a period are stacked variants of the periods of the Performance view and follow its selection.
 */
final class OverviewSection
{
    static final String ID = "overview";
    private static final int SIGNALS = 5;
    private static final int EXPOSURES = 5;

    private final PerformanceSection performance;
    private final ReviewSignals.Result signals;
    private final Model company;
    private final List<CompanyRow> companies;
    private final String qualityLine;

    OverviewSection(PerformanceSection performance, ReviewSignals.Result signals, Model company,
                    List<CompanyRow> companies, String qualityLine)
    {
        this.performance = performance;
        this.signals = signals;
        this.company = company;
        this.companies = companies;
        this.qualityLine = qualityLine;
    }

    private static String e(String text)
    {
        return Html.escape(text);
    }

    private static String link(String view, String text)
    {
        return "<a href=\"#" + view + "\" data-view=\"" + view + "\">" + e(text) + "</a>";
    }

    private static double d(BigDecimal value)
    {
        return value.doubleValue();
    }

    String html()
    {
        var out = new StringBuilder(16 * 1024);
        out.append("<section id=\"").append(ID).append("\" class=\"page-section\"><h2>")
                        .append(e(Texts.OverviewHeading)).append("</h2>\n");
        // the period tabs, one selection with the Performance view (change more-periods, design D4)
        if (!performance.panels().isEmpty())
            performance.periodTabs(out, "ov", "overview-periods");
        out.append("<div id=\"overview-body\">");
        figuresAndContributors(out);
        out.append("<div class=\"ov-pair\">");
        signalsHtml(out);
        exposures(out);
        out.append("</div>").append(qualityLine).append("</div>\n</section>\n");
        return out.toString();
    }

    /** The lead card of the period since the first trade, or empty when that period is not there (change strategy-check). */
    String sinceFirstTradeLead()
    {
        var out = new StringBuilder();
        performance.panels().stream().filter(p -> p.kind() == Kind.SINCE_FIRST_TRADE).findFirst()
                        .ifPresent(p -> lead(out, p));
        return out.toString();
    }

    /** One variant per period: heading with the period, the key figure row and the rankings. */
    private void figuresAndContributors(StringBuilder out)
    {
        var panels = performance.panels();
        if (panels.isEmpty())
        {
            row(out, null);
            var state = performance.input().state();
            out.append("<p class=\"empty\">").append(e(switch (state)
            {
                case NO_TRADES -> Texts.PerformanceNoTrades;
                case FAILED -> MessageFormat.format(Texts.PerformanceFailed,
                                performance.input().failure().orElse(""));
                case OK -> Texts.PerformanceNoPeriod;
            })).append("</p>");
            return;
        }
        // only the default period is markup; the others are data the script builds from (design D2)
        out.append("<div class=\"stack\" id=\"overview-periods\">");
        var data = new com.google.gson.JsonObject();
        for (var panel : panels)
        {
            var kind = panel.kind().name();
            var isDefault = panel.kind() == performance.defaultPeriod();
            out.append("<div class=\"variant").append(isDefault ? " current" : "").append("\" data-period=\"")
                            .append(kind).append(isDefault ? "\">" : "\" data-lazy=\"ov\">");
            var inner = new StringBuilder();
            variant(inner, panel);
            if (isDefault)
                out.append(inner);
            else
                data.addProperty(kind, Guide.markTerms(inner.toString()));
            out.append("</div>");
        }
        out.append("</div><script type=\"application/json\" id=\"ov-data\">").append(Html.scriptJson(data.toString()))
                        .append("</script>");
    }

    /** One period of the Overview: heading, lead card, key figures, rankings and the returns per period. */
    private void variant(StringBuilder out, Panel panel)
    {
        var kind = panel.kind().name();
        {
            out.append("<h3 class=\"perf-period\">").append(e(panel.label())).append("<span class=\"perf-range\">")
                            .append(e(panel.compareRange().orElse(panel.range()))).append("</span></h3>");
            if (panel.compareRange().isPresent())
                out.append("<p class=\"view-notice\">").append(e(panel.compare().gold().isPresent()
                                ? Texts.OverviewRangeFromGold : Texts.OverviewRangeFromBenchmark)).append("</p>");
            lead(out, panel);
            row(out, panel);
            // the first ranking (lift and drag with a benchmark, else the contributors) next to the returns per period
            var rankings = panel.rankings();
            out.append("<div class=\"ov-pair\">");
            if (!rankings.isEmpty())
                PerformanceSection.tableHtml(out, rankings.get(0), "ov-" + kind + "-", PerformanceSection.ID);
            periods(out, panel.kind());
            out.append("</div>");
            for (var table : rankings.subList(Math.min(1, rankings.size()), rankings.size()))
                PerformanceSection.tableHtml(out, table, "ov-" + kind + "-", PerformanceSection.ID);
        }
    }

    /**
     * The lead card in four parts (change lead-card-layout, D1): the verdict with the difference in money and points
     * and what it compares, a table of both returns after and before taxes, the largest drags and lifts, and the
     * sources. Without a money comparison the time-weighted returns; without a benchmark the return alone.
     */
    private void lead(StringBuilder out, Panel panel)
    {
        var c = panel.compare();
        if (c.beforeTax().isPresent())
        {
            moneyLead(out, panel, c);
            return;
        }
        var excess = c.excess();
        var sign = excess.map(BigDecimal::signum).orElse(0);
        var reading = c.reading();
        out.append("<div class=\"lead").append(state(reading)).append("\" data-guide=\"lead\"><p class=\"verdict")
                        .append(verdictTone(reading)).append("\">");
        if (excess.isPresent() && c.portfolio().isPresent() && c.benchmark().isPresent())
        {
            if (reading.isPresent())
                out.append(LevelWords.verdict(reading.get(), byPoints(excess.get()), ""));
            else
            {
                var text = MessageFormat.format(sign > 0 ? Texts.OverviewAhead : sign < 0 ? Texts.OverviewBehind
                                : Texts.OverviewEven, "@@");
                out.append(e(text).replace("@@", byPoints(excess.get())));
            }
            out.append("</p>");
            reading.ifPresent(r -> out.append(LevelWords.scale(r)));
            levelNote(out, reading);
            out.append("<p class=\"vs\">").append(e(Texts.OverviewAfterTaxBasis)).append(e(performance.cashNote()))
                            .append("</p>");
            compareHead(out);
            compareRow(out, "", e(Texts.OverviewRowTimeWeighted), c.portfolio().get(), c.benchmark().get(),
                            Optional.empty(), excess.get(), reading);
            out.append("</tbody></table>");
            why(out, c.drivers());
            sources(out, c, Optional.empty(), false);
        }
        else
        {
            out.append(e(MessageFormat.format(Texts.OverviewReturnOnly,
                            c.portfolio().map(v -> PerformanceSection.percent(v, true))
                                            .orElse(Texts.PerformanceNotAvailable))))
                            .append("</p>");
            if (!panel.notice().isEmpty())
                out.append("<p class=\"vs\">").append(e(panel.notice())).append("</p>");
            why(out, c.drivers());
            sources(out, c, Optional.empty(), false);
        }
        out.append("</div>");
    }

    /**
     * The fair comparison in money: the instruments' cash flows mirrored in the benchmark, led by the figure before
     * taxes, with the figure after taxes on the liquidation basis in the second row when a tax rate is known (change
     * trade-mirror, design D7).
     */
    private void moneyLead(StringBuilder out, Panel panel, PerformanceSection.Compare c)
    {
        var b = c.beforeTax().get();
        var currency = performance.input().reportingCurrency();
        var rate = performance.input().taxRate();
        // actual taxes over the whole history; the period's own earnings taxed in a shorter period, also since the first
        // trade when the comparison opens on a later comparison start (change comparison-start, D4)
        var since = panel.kind() == Kind.SINCE_FIRST_TRADE;
        var whole = since && performance.input().comparisonStart().isEmpty();
        var after = rate.map(r -> b.afterTax(r.rate(), whole));
        var diff = b.difference().setScale(2, java.math.RoundingMode.HALF_UP);
        var points = b.portfolioReturn().subtract(b.benchmarkReturn());
        var sign = diff.signum();
        // money and points at the same weight in the verdict (change lead-card-layout, D1.1)
        var by = e(currency + " " + PerformanceSection.amount(diff.abs(), false)) + " " + e(Texts.OverviewAnd) + " "
                        + byPoints(points);
        var reading = c.reading();
        var template = sign > 0 ? Texts.OverviewAheadBeforeTax
                        : sign < 0 ? Texts.OverviewBehindBeforeTax : Texts.OverviewEvenBeforeTax;
        // the verdict is worded by the level of the gap; the card carries a state only at the clear level (change
        // add-excess-levels)
        var verdict = reading.isPresent() ? LevelWords.verdict(reading.get(), by, Texts.LevelBasisBeforeTax)
                        : e(MessageFormat.format(template, "@@")).replace("@@", by);
        out.append("<div class=\"lead").append(state(reading)).append("\" data-guide=\"lead\"><div class=\"verdict")
                        .append(verdictTone(reading)).append("\">").append(verdict)
                        .append(PageWriter.hint(Texts.OverviewBeforeTaxHint)).append("</div>");
        reading.ifPresent(r -> out.append(LevelWords.scale(r)));
        levelNote(out, reading);
        out.append("<p class=\"vs\">").append(e(Texts.OverviewScope));
        var compared = compared(b);
        if (!compared.isEmpty())
            out.append(" \u00b7 ").append(e(compared));
        out.append(e(performance.cashNote())).append("</p>");
        // the chart next to the table on wide screens, below it on narrow ones (change lead-chart-and-gold, D4)
        var gold = performance.input().gold();
        var chart = GrowthChart.html(c.growth(), gold.map(PerformanceInput.Gold::label).orElse(Texts.OverviewSourceGold));
        out.append("<div class=\"lead-body").append(chart.isEmpty() ? "" : " with-chart").append("\"><div class=\"lead-main\">");
        compareHead(out);
        compareRow(out, "", e(Texts.OverviewRowBeforeTax), b.portfolioReturn(), b.benchmarkReturn(),
                        Optional.of(b.difference()), b.portfolioReturn().subtract(b.benchmarkReturn()), reading);
        if (after.isPresent())
        {
            var a = after.get();
            compareRow(out, "alt", e(Texts.OverviewRowAfterTax) + " <span class=\"rate\">"
                            + e(PerformanceSection.percent(rate.get().rate(), false)) + "</span>"
                            + PageWriter.hint(Texts.OverviewAfterTaxHint), a.portfolioReturn(), a.benchmarkReturn(),
                            Optional.of(a.difference()), a.portfolioReturn().subtract(a.benchmarkReturn()), reading);
        }
        out.append("</tbody></table>");
        // gold before taxes like the verdict (change trade-mirror, design D7)
        c.gold().ifPresent(g -> goldLine(out, g, Optional.empty(), currency, b.coverage()));
        if (after.isEmpty())
            out.append("<p class=\"vs alt\">").append(e(Texts.OverviewNoTaxRate)).append("</p>");
        why(out, c.drivers());
        sources(out, c, after.isPresent() ? Optional.of(whole) : Optional.empty(), since);
        out.append("</div>").append(chart).append("</div></div>");
    }

    /**
     * The portfolio against gold in one line below the table, after taxes when the table is (change
     * lead-chart-and-gold, D3); its state shows in its colour and mark, the card's state follows the benchmark.
     */
    static void goldLine(StringBuilder out, io.portfoliolens.core.BenchmarkComparison.BeforeTax g,
                    Optional<io.portfoliolens.core.BenchmarkComparison.AfterTax> after, String currency,
                    BigDecimal benchmarkCoverage)
    {
        var diff = after.map(a -> a.difference()).orElse(g.difference()).setScale(2, java.math.RoundingMode.HALF_UP);
        var points = after.map(a -> a.portfolioReturn().subtract(a.benchmarkReturn()))
                        .orElse(g.portfolioReturn().subtract(g.benchmarkReturn()));
        var sign = diff.signum();
        String template;
        if (after.isPresent())
            template = sign > 0 ? Texts.OverviewGoldAheadAfterTax : sign < 0 ? Texts.OverviewGoldBehindAfterTax : Texts.OverviewGoldEvenAfterTax;
        else
            template = sign > 0 ? Texts.OverviewGoldAheadBeforeTax : sign < 0 ? Texts.OverviewGoldBehindBeforeTax : Texts.OverviewGoldEvenBeforeTax;
        var by = e(currency + " " + PerformanceSection.amount(diff.abs(), false)) + " " + e(Texts.OverviewAnd) + " "
                        + byPoints(points);
        // the share of the capital gold compares, when it differs from the benchmark's named above (gold prices may
        // start later)
        var coverage = g.coverage().subtract(benchmarkCoverage).abs().compareTo(new BigDecimal("0.005")) >= 0
                        && g.coverage().compareTo(new BigDecimal("0.995")) < 0
                        ? "<span class=\"lead-cov\">" + e(MessageFormat.format(Texts.OverviewCoverage,
                                        PerformanceSection.percent(g.coverage(), false).replaceAll("\\.\\d+%", "%")))
                                        + "</span>"
                        : "";
        out.append("<div class=\"lead-gold\"><span class=\"").append(tone(sign)).append("\">")
                        .append(e(MessageFormat.format(template, "@@")).replace("@@", by))
                        .append("</span>").append(coverage).append(PageWriter.hint(Texts.OverviewGoldHint)).append("</div>");
    }

    /**
     * The compared share below 100% and how many instruments were left out for each reason (change trade-mirror,
     * design D5); empty when every instrument is compared.
     */
    static String compared(io.portfoliolens.core.BenchmarkComparison.BeforeTax b)
    {
        return compared(b.coverage(), b.leftOut());
    }

    /** The same from the compared share and the left-out counts, also for the bet scoreboard (change add-bet-scoreboard). */
    static String compared(BigDecimal coverage, java.util.Map<io.portfoliolens.core.TradeMirror.Exclusion, Integer> leftOut)
    {
        var parts = new java.util.ArrayList<String>();
        if (coverage.compareTo(new BigDecimal("0.995")) < 0)
            parts.add(MessageFormat.format(Texts.OverviewCoverage,
                            PerformanceSection.percent(coverage, false).replaceAll("\\.\\d+%", "%")));
        var reasons = new java.util.ArrayList<String>();
        for (var reason : io.portfoliolens.core.TradeMirror.Exclusion.values())
        {
            var count = leftOut.getOrDefault(reason, 0);
            if (count > 0)
                reasons.add(MessageFormat.format(count == 1 ? Texts.OverviewLeftOutOne : Texts.OverviewLeftOutMany,
                                count, Texts.leftOutReason(reason)));
        }
        if (!reasons.isEmpty())
            parts.add(MessageFormat.format(Texts.OverviewLeftOut, String.join(", ", reasons)));
        return String.join(" \u00b7 ", parts);
    }

    /**
     * The state class of the lead card: only a gap beyond the usual swings carries a state background; at the other
     * levels and without a level the card is plain (change add-excess-levels).
     */
    private static String state(Optional<io.portfoliolens.core.ExcessLevel.Reading> reading)
    {
        return reading.filter(r -> r.level().clear()).map(r -> r.level().direction() > 0 ? " pos" : " neg").orElse("");
    }

    /** The colour of the verdict: the direction of a gap within or beyond the usual swings, plain about level or without a level. */
    private static String verdictTone(Optional<io.portfoliolens.core.ExcessLevel.Reading> reading)
    {
        return reading.map(r -> r.level().direction()).map(d -> d > 0 ? " up" : d < 0 ? " down" : "").orElse("");
    }

    /**
     * What stands under the verdict: the scale was drawn by the caller; here the explanation of the usual swing, or
     * with a history under 36 months the line that it is too short to judge the size of the gap.
     */
    private void levelNote(StringBuilder out, Optional<io.portfoliolens.core.ExcessLevel.Reading> reading)
    {
        if (reading.isPresent())
            out.append("<p class=\"vs level-note\">").append(e(LevelWords.explanation(reading.get()))).append("</p>");
        else if (performance.input().trackingError().isEmpty())
            out.append("<p class=\"vs level-note\">").append(e(LevelWords.shortHistory())).append("</p>");
    }

    /** A difference of two returns without its sign, as the verdict states it, with the unit's full name. */
    private static String byPoints(BigDecimal difference)
    {
        return PerformanceSection.figure(PerformanceSection.points(difference.abs()).substring(1));
    }

    private static void compareHead(StringBuilder out)
    {
        out.append("<table class=\"lead-compare\"><colgroup><col><col class=\"pct\"><col class=\"pct\"><col class=\"amt\"><col class=\"pp\"></colgroup><thead><tr><th></th><th>").append(e(Texts.OverviewColPortfolio))
                        .append("</th><th>").append(e(Texts.OverviewColBenchmark)).append("</th><th colspan=\"2\">")
                        .append(e(Texts.OverviewColDifference)).append("</th></tr></thead><tbody>");
    }

    /**
     * One row of the comparison table; the differences in the colour of their own sign, money and percentage points
     * in columns of their own so both align across the rows.
     */
    private void compareRow(StringBuilder out, String cls, String label, BigDecimal portfolio, BigDecimal benchmark,
                    Optional<BigDecimal> money, BigDecimal points,
                    Optional<io.portfoliolens.core.ExcessLevel.Reading> reading)
    {
        // a gap about level keeps its sign and stays plain (guide "Meaning markers")
        var plain = reading.filter(r -> r.level() == io.portfoliolens.core.ExcessLevel.Level.ABOUT_LEVEL).isPresent();
        out.append("<tr").append(cls.isEmpty() ? "" : " class=\"" + cls + "\"").append("><th scope=\"row\">")
                        .append(label).append("</th><td>").append(e(PerformanceSection.percent(portfolio, true)))
                        .append("</td><td>").append(e(PerformanceSection.percent(benchmark, true))).append("</td><td class=\"money\">");
        money.ifPresent(m -> {
            var v = m.setScale(2, java.math.RoundingMode.HALF_UP);
            out.append("<span class=\"").append(plain ? "even" : tone(v.signum())).append("\">")
                            .append(e(performance.input().reportingCurrency() + " " + PerformanceSection.amount(v, true)))
                            .append("</span>");
        });
        out.append("</td><td class=\"pp\"><span class=\"").append(plain ? "even" : tone(points.signum())).append("\">")
                        .append(PerformanceSection.figure(PerformanceSection.points(points))).append("</span></td></tr>");
    }

    private static String tone(int sign)
    {
        return sign > 0 ? "good up" : sign < 0 ? "bad down" : "even";
    }

    /**
     * The largest drags and lifts as two lists side by side (change lead-card-layout, D1.4); a side without entries
     * is left out and the other takes the width.
     */
    private void why(StringBuilder out, PerformanceSection.Drivers d)
    {
        if (d.drags().isEmpty() && d.lifts().isEmpty())
            return;
        var bench = d.againstBenchmark();
        out.append("<div class=\"lead-why\">");
        if (!d.drags().isEmpty())
            list(out, bench ? Texts.OverviewCostMost : Texts.OverviewLargestLosses, d.drags(), "bad");
        if (!d.lifts().isEmpty())
            list(out, bench ? Texts.OverviewHelpedMost : Texts.OverviewLargestGains, d.lifts(), "good");
        out.append("</div><p class=\"table-unit\">").append(e(MessageFormat.format(
                        bench ? Texts.OverviewWhyUnitExcess : Texts.OverviewWhyUnitContribution,
                        performance.input().reportingCurrency()))).append("</p>");
    }

    private static void list(StringBuilder out, String heading, List<PerformanceSection.Driver> items, String state)
    {
        out.append("<div><p class=\"lead-h\">").append(e(heading)).append("</p><ul>");
        for (var item : items)
            out.append("<li><span>").append(e(item.name())).append("</span><span class=\"").append(state).append(PerformanceSection.dir(item.amount().signum())).append("\">")
                            .append(PerformanceSection.figure(PerformanceSection.amount(item.amount(), true)))
                            .append("</span></li>");
        out.append("</ul></div>");
    }

    /**
     * The sources (change lead-card-layout, D1.5): the benchmark by name, the figures as Portfolio Performance shows
     * them, and the tax rate with its source; {@code whole} is present with a tax rate and says whether the period is
     * the whole history.
     */
    private void sources(StringBuilder out, PerformanceSection.Compare c, Optional<Boolean> whole, boolean since)
    {
        var rows = new StringBuilder();
        performance.input().benchmarkId().ifPresent(id -> source(rows, Texts.OverviewSourceBenchmark,
                        "<span class=\"bench\">" + e(performance.input().benchmarkLabel().orElse(id)) + "</span>"
                                        + e(Texts.OverviewBenchmarkKind)));
        // gold named like the benchmark, when it is compared (change lead-chart-and-gold)
        if (c.gold().isPresent())
            performance.input().gold().ifPresent(g -> source(rows, Texts.OverviewSourceGold,
                            "<span class=\"bench\">" + e(g.name().map(n -> n + " \u00b7 " + g.id()).orElse(g.id()))
                                            + "</span>" + e(Texts.OverviewBenchmarkKind)));
        c.ttwror().ifPresent(t -> source(rows, Texts.OverviewSourcePp, e(c.irr()
                        .map(i -> MessageFormat.format(Texts.OverviewPpValue, PerformanceSection.percent(t, true),
                                        PerformanceSection.percent(i, true)))
                        .orElseGet(() -> MessageFormat.format(Texts.OverviewPpValueNoIrr, PerformanceSection.percent(t, true))))));
        whole.ifPresent(w -> {
            var r = performance.input().taxRate().get();
            var text = PerformanceSection.percent(r.rate(), false) + ", " + (r.set() ? Texts.OverviewRateSet
                            : r.name().map(n -> MessageFormat.format(Texts.OverviewRateMatched, n))
                                            .orElse(Texts.OverviewRateInferred));
            if (!w)
                text += " \u00b7 " + (since ? Texts.OverviewComparedFromTax : Texts.OverviewPeriodTax);
            source(rows, Texts.OverviewSourceTax, e(text));
        });
        // since the first trade the comparison opens on the first common price day of the yardsticks when it is later
        // (change comparison-start, D3)
        if (since)
            performance.input().comparisonStart().ifPresent(d -> source(rows, Texts.OverviewSourceComparedFrom,
                            e(MessageFormat.format(c.gold().isPresent() ? Texts.OverviewComparedFromValueGold
                                            : Texts.OverviewComparedFromValue, Values.Date.format(d)))));
        // the comparison ends before the holdings date on the newest price day of the yardsticks (change comparison-date)
        performance.input().comparedUpTo().ifPresent(d -> source(rows, Texts.OverviewSourceCompared,
                        e(MessageFormat.format(Texts.OverviewComparedValue, Values.Date.format(d)))));
        if (!rows.isEmpty())
            out.append("<dl class=\"lead-sources\">").append(rows).append("</dl>");
    }

    private static void source(StringBuilder out, String label, String html)
    {
        out.append("<div><dt>").append(e(label)).append("</dt><dd>").append(html).append("</dd></div>");
    }

    /**
     * The portfolio and the benchmark return of every period on one scale, each period one row whose bars are
     * background layers of one element (design D4); a period that is not available is a muted row.
     */
    private void periods(StringBuilder out, Kind current)
    {
        var values = new ArrayList<Double>();
        for (var p : performance.panels())
        {
            p.compare().portfolio().ifPresent(v -> values.add(d(v)));
            p.compare().benchmark().ifPresent(v -> values.add(d(v)));
        }
        var domain = Charts.Domain.of(values);
        var withBenchmark = performance.panels().stream().anyMatch(p -> p.compare().benchmark().isPresent());
        out.append("<div class=\"perf-block periods\"><h3>").append(e(Texts.OverviewPeriodsTitle))
                        .append(PageWriter.hint(Texts.OverviewPeriodsHint)).append("</h3><p class=\"legend\">")
                        .append("<span style=\"--lc:var(").append(Charts.POS).append(")\">")
                        .append(e(Texts.OverviewLegendGain)).append("</span><span style=\"--lc:var(").append(Charts.NEG)
                        .append(")\">").append(e(Texts.OverviewLegendLoss)).append("</span>");
        if (withBenchmark)
            out.append("<span style=\"--lc:var(").append(Charts.BENCH).append(")\">")
                            .append(e(Texts.OverviewLegendBenchmark)).append("</span>");
        out.append("</p>");
        for (var period : performance.input().periods())
        {
            var label = PerformanceSection.periodLabel(period.kind());
            var panel = performance.panels().stream().filter(p -> p.kind() == period.kind()).findFirst();
            var cur = period.kind() == current ? " cur" : "";
            if (panel.isEmpty() || panel.get().compare().portfolio().isEmpty())
            {
                out.append("<div class=\"pr off").append(cur).append("\" title=\"")
                                .append(e(MessageFormat.format(Texts.PerformancePeriodUnavailable, label)))
                                .append("\"><span class=\"pl\">").append(e(label)).append("</span><span class=\"pv\">")
                                .append(e(Texts.OverviewNotAvailable)).append("</span></div>");
                continue;
            }
            var c = panel.get().compare();
            var layers = new Charts.Layers(domain).zero().bar(0, d(c.portfolio().get()));
            c.benchmark().ifPresent(b -> layers.bar(1, 0, d(b), Charts.BENCH));
            var portfolio = PerformanceSection.percent(c.portfolio().get(), true);
            var text = c.benchmark().map(b -> MessageFormat.format(Texts.PerformanceVs, portfolio,
                            PerformanceSection.percent(b, true))).orElse(portfolio);
            var aria = c.benchmark().map(b -> MessageFormat.format(Texts.OverviewPeriodAria, label, portfolio,
                            PerformanceSection.percent(b, true))).orElse(label + ": " + portfolio);
            out.append("<div class=\"pr").append(cur).append("\"><span class=\"pl\">").append(e(label))
                            .append("</span><span class=\"pb\" role=\"img\" aria-label=\"").append(e(aria))
                            .append("\" style=\"").append(layers.style()).append("\"></span><span class=\"pv\">")
                            .append(e(text)).append("</span></div>");
        }
        out.append("</div>");
    }

    /** Securities value, the performance-driven change of the period and the number of signals. */
    private void row(StringBuilder out, Panel panel)
    {
        out.append("<div class=\"summary perf-summary\"><dl>");
        figure(out, Views.EXPOSURE, Texts.LookThroughSummaryValue, company.summary().valueText());
        if (panel != null)
            for (var item : panel.items())
                if (item.label().equals(Texts.PerformanceChange))
                    figure(out, PerformanceSection.ID, item.label(), item.value(), true);
        figure(out, ReviewSection.ID, Texts.OverviewSignalsTitle, String.valueOf(signals.signals().size()));
        out.append("</dl></div>");
    }

    private static void figure(StringBuilder out, String view, String label, String value)
    {
        figure(out, view, label, value, false);
    }

    /** A key figure; {@code signed} shows it in the colour of its sign (guide "Meaning markers"). */
    private static void figure(StringBuilder out, String view, String label, String value, boolean signed)
    {
        out.append("<div><dt>").append(link(view, label)).append("</dt><dd><span>")
                        .append(signed ? PerformanceSection.signedFigure(value) : PerformanceSection.figure(value))
                        .append("</span></dd></div>");
    }

    /**
     * The first signals in the order of the Signals view, each leading to its signal: the name in regular weight, its
     * kind as a label on the right (change lead-card-look, D6).
     */
    private void signalsHtml(StringBuilder out)
    {
        var all = new ArrayList<Signal>();
        for (var kind : signals.kinds())
            kind.signals().stream().sorted(Comparator.comparing(Signal::ordering).reversed()).forEach(all::add);
        out.append("<div class=\"perf-block\" id=\"overview-signals\"><h3>").append(e(Texts.OverviewSignalsTitle))
                        .append(PerformanceSection.viewLink(ReviewSection.ID)).append("</h3>");
        if (all.isEmpty())
            out.append("<p class=\"empty\">").append(e(Texts.ReviewNoSignalAtAll)).append("</p>");
        else
        {
            var shown = all.subList(0, Math.min(SIGNALS, all.size()));
            out.append("<ul class=\"signals\">");
            for (var signal : shown)
                out.append("<li><a href=\"#").append(e(signal.anchor())).append("\" data-signal=\"")
                                .append(e(signal.anchor())).append("\">").append(e(ReviewSection.subject(signal)))
                                .append("</a><small>").append(e(ReviewSection.label(signal.kind())))
                                .append("</small></li>");
            out.append("</ul><p class=\"table-unit\">")
                            .append(e(MessageFormat.format(Texts.OverviewSignalsShown, shown.size(), all.size())))
                            .append("</p>");
        }
        out.append("</div>");
    }

    private static BigDecimal major(BigDecimal minor, String currencyCode)
    {
        int digits;
        try
        {
            digits = Math.max(0, java.util.Currency.getInstance(currencyCode).getDefaultFractionDigits());
        }
        catch (IllegalArgumentException e)
        {
            digits = 2;
        }
        return minor.movePointLeft(digits);
    }

    /** The largest companies of the look-through, from the rows of the Company table. */
    private void exposures(StringBuilder out)
    {
        var rows = new ArrayList<Row>();
        for (var row : companies)
        {
            if (rows.size() == EXPOSURES)
                break;
            // the look-through counts in minor units of the currency, the table shows major units
            var total = major(row.total(), company.currencyCode());
            if (total.signum() > 0)
                rows.add(new Row("", List.of(Cell.text(row.label()),
                                new Cell(PerformanceSection.amount(total, false), total.toPlainString(), List.of()),
                                row.shareText().map(Cell::text).orElseGet(Cell::none))));
        }
        var table = new Table("exposures", Texts.OverviewExposuresTitle, "",
                        MessageFormat.format(Texts.PerformanceAmountsIn, company.currencyCode()),
                        Texts.LookThroughLabelEmptyPortfolio,
                        List.of(new Col(Texts.OverviewCompanyColumn, Fit.NAME, false),
                                        new Col(Texts.PerformanceColAmount, Fit.BAR_AMOUNT, false),
                                        new Col(Texts.OverviewShareColumn, Fit.PERCENT, false)),
                        PerformanceSection.withBars(rows, 1, "--tm-bg"), List.of(), -1, "", false);
        PerformanceSection.tableHtml(out, table, "ov-", Views.EXPOSURE);
    }
}
