package io.portfoliolens.page;

import java.math.BigDecimal;
import java.text.MessageFormat;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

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
                data.addProperty(kind, inner.toString());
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
                            .append(e(panel.range())).append("</span></h3>");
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
     * Ahead of or behind the benchmark in the period, by how many percentage points, both returns and the
     * benchmark; without a benchmark the return and how to set one.
     */
    private void lead(StringBuilder out, Panel panel)
    {
        var c = panel.compare();
        // the fair comparison in money on the same capital and dates: after taxes on the liquidation basis when a
        // tax rate is known (change after-tax-comparison), else before taxes (change fair-benchmark)
        if (c.beforeTax().isPresent())
        {
            var b = c.beforeTax().get();
            var currency = performance.input().reportingCurrency();
            var rate = performance.input().taxRate();
            // actual taxes over the whole history; the period's own earnings taxed in a shorter period
            var whole = panel.kind() == Kind.SINCE_FIRST_TRADE;
            var after = rate.map(r -> b.afterTax(r.rate(), whole));
            var diff = after.map(a -> a.difference()).orElse(b.difference()).setScale(2, java.math.RoundingMode.HALF_UP);
            var sign = diff.signum();
            var money = currency + " " + PerformanceSection.amount(diff.abs(), false);
            String headline;
            if (after.isPresent())
                headline = MessageFormat.format(sign > 0 ? Texts.OverviewAheadAfterTax
                                : sign < 0 ? Texts.OverviewBehindAfterTax : Texts.OverviewEvenAfterTax, money);
            else
                headline = MessageFormat.format(sign > 0 ? Texts.OverviewAheadBeforeTax
                                : sign < 0 ? Texts.OverviewBehindBeforeTax : Texts.OverviewEvenBeforeTax, money);
            out.append("<div class=\"lead").append(sign > 0 ? " pos" : sign < 0 ? " neg" : "")
                            .append("\"><div class=\"verdict\">").append(e(headline))
                            .append(PageWriter.hint(after.isPresent() ? Texts.OverviewAfterTaxHint : Texts.OverviewBeforeTaxHint))
                            .append("</div><p class=\"vs\">");
            if (after.isPresent())
            {
                var r = rate.get();
                out.append(e(MessageFormat.format(Texts.OverviewAfterTaxLine,
                                PerformanceSection.percent(after.get().portfolioReturn(), true),
                                PerformanceSection.percent(after.get().benchmarkReturn(), true),
                                PerformanceSection.percent(r.rate(), false),
                                r.set() ? Texts.OverviewRateSet
                                                : r.name().map(n -> MessageFormat.format(Texts.OverviewRateMatched, n))
                                                                .orElse(Texts.OverviewRateInferred))));
                if (!whole)
                    out.append(" \u00b7 ").append(e(Texts.OverviewPeriodTax));
            }
            else
                out.append(e(MessageFormat.format(Texts.OverviewSameMoney,
                                PerformanceSection.percent(b.portfolioReturn(), true),
                                PerformanceSection.percent(b.benchmarkReturn(), true))));
            if (b.coverage().compareTo(new BigDecimal("0.995")) < 0)
                out.append(" \u00b7 ").append(e(MessageFormat.format(Texts.OverviewCoverage,
                                PerformanceSection.percent(b.coverage(), false).replaceAll("\\.\\d+%", "%"))));
            out.append(e(performance.cashNote())).append("</p>");
            // the other basis as a second line: before taxes with a rate, how to get one without
            if (after.isPresent())
            {
                var before = b.difference().setScale(2, java.math.RoundingMode.HALF_UP);
                out.append("<p class=\"vs alt\">").append(e(MessageFormat.format(Texts.OverviewBeforeTaxLine,
                                before.signum() >= 0 ? Texts.OverviewAheadBy : Texts.OverviewBehindBy,
                                currency + " " + PerformanceSection.amount(before.abs(), false),
                                PerformanceSection.percent(b.portfolioReturn(), true),
                                PerformanceSection.percent(b.benchmarkReturn(), true)))).append("</p>");
            }
            else
                out.append("<p class=\"vs alt\">").append(e(Texts.OverviewNoTaxRate)).append("</p>");
            details(out, c);
            out.append("</div>");
            return;
        }
        var excess = c.excess();
        var sign = excess.map(BigDecimal::signum).orElse(0);
        out.append("<div class=\"lead").append(sign > 0 ? " pos" : sign < 0 ? " neg" : "").append("\"><p class=\"verdict\">");
        if (excess.isPresent() && c.portfolio().isPresent() && c.benchmark().isPresent())
        {
            var by = PerformanceSection.points(excess.get().abs()).substring(1);
            var text = MessageFormat.format(sign > 0 ? Texts.OverviewAhead : sign < 0 ? Texts.OverviewBehind
                            : Texts.OverviewEven, "@@");
            out.append(e(text).replace("@@", PerformanceSection.figure(by))).append("</p><p class=\"vs\">")
                            .append(e(MessageFormat.format(Texts.OverviewLeadVs,
                                            PerformanceSection.percent(c.portfolio().get(), true),
                                            PerformanceSection.percent(c.benchmark().get(), true))))
                            .append(" \u00b7 ").append(e(Texts.OverviewAfterTaxBasis));
            out.append(e(performance.cashNote())).append("</p>");
            details(out, c);
        }
        else
        {
            out.append(e(MessageFormat.format(Texts.OverviewReturnOnly,
                            c.portfolio().map(v -> PerformanceSection.percent(v, true))
                                            .orElse(Texts.PerformanceNotAvailable))))
                            .append("</p>");
            if (!panel.notice().isEmpty())
                out.append("<p class=\"vs\">").append(e(panel.notice())).append("</p>");
            drivers(out, c.drivers());
        }
        out.append("</div>");
    }

    /**
     * The lines below the comparison (change overview-lead-focus, D1): the figures as Portfolio Performance shows
     * them, the largest drags and lifts, and the benchmark by name.
     */
    private void details(StringBuilder out, PerformanceSection.Compare c)
    {
        c.ttwror().ifPresent(t -> out.append("<p class=\"vs\">").append(e(c.irr()
                        .map(i -> MessageFormat.format(Texts.OverviewPpLine, PerformanceSection.percent(t, true),
                                        PerformanceSection.percent(i, true)))
                        .orElseGet(() -> MessageFormat.format(Texts.OverviewPpLineNoIrr, PerformanceSection.percent(t, true)))))
                        .append("</p>"));
        drivers(out, c.drivers());
        performance.input().benchmarkId().ifPresent(id -> out.append("<p class=\"vs\"><span class=\"label\">")
                        .append(e(Texts.OverviewBenchmarkLabel)).append("</span> <span class=\"bench\">")
                        .append(e(performance.input().benchmarkLabel().orElse(id))).append("</span>")
                        .append(e(Texts.OverviewBenchmarkKind)).append("</p>"));
    }

    /** Up to three drags and three lifts, each side left out when empty; the amounts in the state colours. */
    private void drivers(StringBuilder out, PerformanceSection.Drivers d)
    {
        if (d.drags().isEmpty() && d.lifts().isEmpty())
            return;
        var currency = performance.input().reportingCurrency();
        out.append("<p class=\"vs drivers\">");
        var first = true;
        if (!d.drags().isEmpty())
        {
            side(out, MessageFormat.format(d.againstBenchmark() ? Texts.OverviewDrags : Texts.OverviewLosses, currency),
                            d.drags(), "bad");
            first = false;
        }
        if (!d.lifts().isEmpty())
        {
            var label = d.againstBenchmark() ? Texts.OverviewLifts : Texts.OverviewGains;
            if (first)
                label = MessageFormat.format(d.againstBenchmark() ? Texts.OverviewLiftsOnly : Texts.OverviewGainsOnly,
                                currency);
            else
                out.append(" \u00b7 ");
            side(out, label, d.lifts(), "good");
        }
        out.append("</p>");
    }

    private static void side(StringBuilder out, String label, List<PerformanceSection.Driver> items, String state)
    {
        out.append("<span class=\"label\">").append(e(label)).append("</span> ");
        for (int i = 0; i < items.size(); i++)
        {
            var item = items.get(i);
            out.append(i == 0 ? "" : ", ").append("<b>").append(e(item.name())).append("</b> <span class=\"")
                            .append(state).append("\">").append(PerformanceSection.figure(
                                            PerformanceSection.amount(item.amount(), true)))
                            .append("</span>");
        }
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
                    figure(out, PerformanceSection.ID, item.label(), item.value());
        figure(out, ReviewSection.ID, Texts.OverviewSignalsTitle, String.valueOf(signals.signals().size()));
        out.append("</dl></div>");
    }

    private static void figure(StringBuilder out, String view, String label, String value)
    {
        out.append("<div><dt>").append(link(view, label)).append("</dt><dd><span>").append(PerformanceSection.figure(value))
                        .append("</span></dd></div>");
    }

    /** The first signals in the order of the Signals view, each leading to its signal. */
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
                                .append(e(signal.anchor())).append("\"><b>").append(e(ReviewSection.subject(signal)))
                                .append("</b></a> <small>").append(e(ReviewSection.label(signal.kind())))
                                .append("</small></li>");
            out.append("</ul><p class=\"table-unit\">")
                            .append(e(MessageFormat.format(Texts.OverviewSignalsShown, shown.size(), all.size())))
                            .append("</p>");
        }
        out.append("</div>");
    }

    /** The largest companies of the look-through, from the rows of the Company table. */
    private void exposures(StringBuilder out)
    {
        var rows = new ArrayList<Row>();
        for (var row : companies)
        {
            if (rows.size() == EXPOSURES)
                break;
            if (row.total().signum() > 0)
                rows.add(new Row("", List.of(Cell.text(row.label()),
                                new Cell(PerformanceSection.amount(row.total(), false), row.total().toPlainString(),
                                                List.of()),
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
