package io.portfoliolens.page;

import java.text.MessageFormat;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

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
 * The Overview view, the entry point of the page (design D8): a key figure row, the largest contributors, the first
 * signals, the largest exposures and the data quality line. It uses only what the page already has, and every part
 * leads to its view. The parts that depend on a period are stacked variants of the periods of the Performance view
 * and follow its selection; the row and the contributors are one variant per period, so there is no markup per period
 * that does not change. The tables are the fixed-layout tables of the Performance view.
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

    String html()
    {
        var out = new StringBuilder(16 * 1024);
        out.append("<section id=\"").append(ID).append("\" class=\"page-section\"><h2>")
                        .append(e(Texts.OverviewHeading)).append("</h2>\n<div id=\"overview-body\">");
        figuresAndContributors(out);
        signalsHtml(out);
        exposures(out);
        out.append(qualityLine).append("</div>\n</section>\n");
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
        out.append("<div class=\"stack\" id=\"overview-periods\">");
        for (var panel : panels)
        {
            var kind = panel.kind().name();
            out.append("<div class=\"variant").append(panel.kind() == performance.defaultPeriod() ? " current" : "")
                            .append("\" data-period=\"").append(kind).append("\"><h3 class=\"perf-period\">")
                            .append(e(panel.label())).append("<span class=\"perf-range\">").append(e(panel.range()))
                            .append("</span></h3>");
            row(out, panel);
            if (!panel.notice().isEmpty())
                out.append("<p class=\"view-notice\">").append(e(panel.notice())).append("</p>");
            for (var table : panel.rankings())
                PerformanceSection.tableHtml(out, table, "ov-" + kind + "-", PerformanceSection.ID);
            out.append("</div>");
        }
        out.append("</div>");
    }

    /** Securities value, return and excess of the period, and the number of signals. */
    private void row(StringBuilder out, Panel panel)
    {
        out.append("<div class=\"summary perf-summary\"><dl>");
        figure(out, Views.EXPOSURE, Texts.LookThroughSummaryValue, company.summary().valueText());
        if (panel != null)
            for (var item : panel.items())
                if (item.label().equals(Texts.PerformanceTtwror) || item.label().equals(Texts.PerformanceExcessReturn))
                    figure(out, PerformanceSection.ID, item.label(), item.value());
        figure(out, ReviewSection.ID, Texts.OverviewSignalsTitle, String.valueOf(signals.signals().size()));
        out.append("</dl></div>");
    }

    private static void figure(StringBuilder out, String view, String label, String value)
    {
        out.append("<div><dt>").append(link(view, label)).append("</dt><dd><span>").append(e(value))
                        .append("</span></dd></div>");
    }

    /** The first signals in the order of the Review view, each leading to its signal. */
    private void signalsHtml(StringBuilder out)
    {
        var all = new ArrayList<Signal>();
        for (var kind : signals.kinds())
            kind.signals().stream().sorted(Comparator.comparing(Signal::ordering).reversed()).forEach(all::add);
        out.append("<div class=\"perf-block\" id=\"overview-signals\"><h3>")
                        .append(link(ReviewSection.ID, Texts.OverviewSignalsTitle)).append("</h3>");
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
