package io.portfoliolens.page;

import java.math.BigDecimal;
import java.text.MessageFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import io.portfoliolens.core.StrategyCheck;
import io.portfoliolens.page.PerformanceSection.Cell;
import io.portfoliolens.page.PerformanceSection.Col;
import io.portfoliolens.page.PerformanceSection.Fit;
import io.portfoliolens.page.PerformanceSection.Row;
import io.portfoliolens.page.PerformanceSection.Table;

/**
 * The Strategy view (change strategy-check): the verdict since the first trade after taxes, the cost of activity, the
 * evidence against luck, the hurdle, and three tables of conditions per position. Every text is a measurement, a
 * condition or an explanation; the view states once that it gives no recommendation.
 */
final class StrategySection
{
    static final String ID = "strategy";

    private final Optional<StrategyCheck.Result> result;
    private final String currency;
    private final String verdict;

    /**
     * @param verdict
     *            the lead card of the period since the first trade, from the Overview, or empty
     */
    StrategySection(Optional<StrategyCheck.Result> result, String currency, String verdict)
    {
        this.result = result;
        this.currency = currency;
        this.verdict = verdict;
    }

    private static String e(String text)
    {
        return Html.escape(text);
    }

    private static String pct(double fraction)
    {
        return PerformanceSection.percent(BigDecimal.valueOf(fraction), true);
    }

    private static Cell money(BigDecimal value, boolean signed)
    {
        return new Cell(PerformanceSection.amount(value, signed), value.toPlainString(), List.of());
    }

    private static Cell percent(BigDecimal fraction)
    {
        return new Cell(PerformanceSection.percent(fraction, true), fraction.toPlainString(), List.of());
    }

    String html()
    {
        var out = new StringBuilder(16 * 1024);
        out.append("<section id=\"").append(ID).append("\" class=\"page-section\"><h2>").append(e(Texts.StrategyHeading))
                        .append("</h2>\n<p class=\"view-notice\">").append(e(Texts.StrategyNotice)).append("</p>");
        if (result.isEmpty())
        {
            out.append("<p class=\"empty\">").append(e(Texts.StrategyNone)).append("</p></section>\n");
            return out.toString();
        }
        var r = result.get();
        if (!verdict.isEmpty())
            out.append("<h3 class=\"perf-period\">").append(e(Texts.StrategyVerdictTitle)).append("</h3>").append(verdict);
        cost(out, r.cost());
        evidence(out, r);
        replacements(out, r.switches());
        sales(out, r.sales());
        drags(out, r);
        out.append("</section>\n");
        return out.toString();
    }

    private void cost(StringBuilder out, StrategyCheck.Cost c)
    {
        var rows = new ArrayList<Row>();
        rows.add(new Row("", List.of(Cell.text(Texts.StrategyCostFees), money(c.fees(), false))));
        rows.add(new Row("", List.of(Cell.text(Texts.StrategyCostTaxes), money(c.taxes(), false))));
        rows.add(new Row("", List.of(Cell.text(Texts.StrategyCostRunning), money(c.running(), true))));
        var fixed = List.of(new Row("total", List.of(Cell.text(MessageFormat.format(Texts.StrategyCostTotal,
                        PerformanceSection.percent(c.share(), false))), money(c.total(), false))));
        var unit = MessageFormat.format(Texts.PerformanceAmountsIn, currency) + " · "
                        + MessageFormat.format(Texts.StrategyCostBasis, String.format(java.util.Locale.ROOT, "%.1f", c.years()));
        var table = new Table("cost", Texts.StrategyCostTitle, Texts.StrategyCostHint, unit, "",
                        List.of(new Col(Texts.StrategyColItem, Fit.NAME, false), new Col(Texts.StrategyColPerYear, Fit.AMOUNT, false)),
                        rows, fixed, -1, "", false);
        PerformanceSection.tableHtml(out, table, "", "");
        if (!c.unknownTer().isEmpty())
            out.append("<p class=\"view-notice\">").append(e(MessageFormat.format(Texts.StrategyUnknownTer,
                            String.join(", ", c.unknownTer())))).append("</p>");
    }

    private void evidence(StringBuilder out, StrategyCheck.Result r)
    {
        var ev = r.evidence();
        var rows = new ArrayList<Row>();
        for (var y : ev.years())
            rows.add(new Row("", List.of(Cell.text(String.valueOf(y.year())), percent(y.portfolio()),
                            percent(y.benchmark().orElseThrow()), new Cell(PerformanceSection.points(y.portfolio()
                                            .subtract(y.benchmark().get())), null, List.of()))));
        var table = new Table("evidence", Texts.StrategyEvidenceTitle, Texts.StrategyEvidenceHint, "", Texts.StrategyEvidenceNone,
                        List.of(new Col(Texts.StrategyColYear, Fit.NAME, false), new Col(Texts.StrategyColPortfolio, Fit.PERCENT, false),
                                        new Col(Texts.StrategyColBenchmark, Fit.PERCENT, false),
                                        new Col(Texts.StrategyColExcess, Fit.POINTS, false)),
                        rows, List.of(), -1, "", false);
        PerformanceSection.tableHtml(out, table, "", "");
        // the measures and what they say, then the hurdle against the cost of activity
        var lines = new ArrayList<String>();
        if (ev.tooShort())
            lines.add(Texts.StrategyEvidenceShort);
        else
        {
            var mean = ev.mean().orElseThrow();
            lines.add(MessageFormat.format(Texts.StrategyEvidenceMeasures, pct(mean),
                            pct(ev.trackingError().orElse(0.0)).replace("+", ""),
                            ev.informationRatio().map(ir -> String.format(java.util.Locale.ROOT, "%.2f", ir).replace('-', '−'))
                                            .orElse("–"),
                            ev.yearsNeeded().map(n -> n > 999 ? "more than 999" : "about " + Math.round(n)).orElse("–")));
            lines.add(ev.distinguishable() ? MessageFormat.format(Texts.StrategyDistinguishable, ev.years().size())
                            : MessageFormat.format(Texts.StrategyLuck, ev.years().size()));
            // the measured excess is after the costs already paid, so the excess before them is the sum (design D3)
            var hurdle = r.hurdle().doubleValue();
            lines.add(MessageFormat.format(Texts.StrategyHurdle, pct(hurdle).replace("+", ""), pct(mean + hurdle)));
        }
        out.append("<div class=\"perf-block\"><h3>").append(e(Texts.StrategyHurdleTitle)).append("</h3>");
        for (var line : lines)
            out.append("<p>").append(e(line)).append("</p>");
        out.append("</div>");
    }

    private void replacements(StringBuilder out, List<StrategyCheck.Switch> list)
    {
        var rows = new ArrayList<Row>();
        for (var s : list)
        {
            var cells = new ArrayList<Cell>();
            cells.add(new Cell(s.name(), s.name(), List.of()));
            cells.add(money(s.value(), false));
            cells.add(money(s.taxNow(), false));
            cells.add(s.costDifference().map(StrategySection::percent).orElseGet(() -> Cell.text(Texts.PerformanceNotAvailable)));
            for (var h : StrategyCheck.HORIZONS)
                cells.add(percent(s.breakEven().get(h)));
            rows.add(new Row("", cells));
        }
        var table = new Table("replace", Texts.StrategyReplaceTitle, Texts.StrategyReplaceHint,
                        MessageFormat.format(Texts.PerformanceAmountsIn, currency), Texts.StrategyReplaceNone,
                        List.of(new Col(Texts.StrategyColFund, Fit.NAME, false), new Col(Texts.StrategyColValue, Fit.AMOUNT, false),
                                        new Col(Texts.StrategyColTaxNow, Fit.AMOUNT, false),
                                        new Col(Texts.StrategyColTerDifference, Fit.PERCENT, false),
                                        new Col(Texts.StrategyColBreakEven5, Fit.PERCENT, false),
                                        new Col(Texts.StrategyColBreakEven10, Fit.PERCENT, false)),
                        rows, List.of(), -1, "", false);
        PerformanceSection.tableHtml(out, table, "", "");
    }

    private void sales(StringBuilder out, List<StrategyCheck.Sale> list)
    {
        var rows = new ArrayList<Row>();
        for (var s : list)
        {
            var offsets = s.offsets().stream().map(StrategyCheck.Lot::gain).reduce(BigDecimal.ZERO, BigDecimal::add);
            var detail = new ArrayList<String>();
            for (var lot : s.lots())
                detail.add(MessageFormat.format(Texts.StrategySaleLot, Values.Date.format(lot.start()),
                                PerformanceSection.amount(lot.gain(), true)));
            for (var lot : s.offsets())
                detail.add(MessageFormat.format(Texts.StrategySaleOffset, lot.name(), Values.Date.format(lot.start()),
                                PerformanceSection.amount(lot.gain(), true)));
            rows.add(new Row("", List.of(new Cell(s.name(), s.name(), List.of()),
                            new Cell(String.valueOf(s.lots().size()), String.valueOf(s.lots().size()), List.of()),
                            money(s.gain(), true), money(s.tax(), false),
                            offsets.signum() == 0 ? Cell.none() : money(offsets, true)), String.join("\n", detail)));
        }
        var table = new Table("sale", Texts.StrategySaleTitle, Texts.StrategySaleHint,
                        MessageFormat.format(Texts.PerformanceAmountsIn, currency), Texts.StrategySaleNone,
                        List.of(new Col(Texts.StrategyColPosition, Fit.NAME, false), new Col(Texts.StrategyColLots, Fit.COUNT, false),
                                        new Col(Texts.StrategyColGain, Fit.AMOUNT, false), new Col(Texts.StrategyColTax, Fit.AMOUNT, false),
                                        new Col(Texts.StrategyColOffsets, Fit.AMOUNT, false)),
                        rows, List.of(), -1, "", false);
        PerformanceSection.tableHtml(out, table, "", "");
    }

    private void drags(StringBuilder out, StrategyCheck.Result r)
    {
        var rows = new ArrayList<Row>();
        for (var d : r.drags())
        {
            var cells = new ArrayList<Cell>();
            cells.add(new Cell(d.name(), d.name(), List.of()));
            cells.add(money(d.yearly(), false));
            for (var h : StrategyCheck.HORIZONS)
            {
                var v = d.byHorizon().get(h);
                cells.add(Cell.text(PerformanceSection.amount(v.get(0), false) + " – " + PerformanceSection.amount(v.get(2), false)));
            }
            rows.add(new Row("", cells));
        }
        var unit = MessageFormat.format(Texts.PerformanceAmountsIn, currency) + r.range().map(g -> " · "
                        + MessageFormat.format(Texts.StrategyRange, pct(g.low()), pct(g.middle()), pct(g.high()),
                                        g.historyYears(), g.window())).orElse("");
        var table = new Table("drag", Texts.StrategyDragTitle, Texts.StrategyDragHint, unit, Texts.StrategyDragNone,
                        List.of(new Col(Texts.StrategyColPosition, Fit.NAME, false), new Col(Texts.StrategyColPerYear, Fit.AMOUNT, false),
                                        new Col(Texts.StrategyCol5Years, Fit.AMOUNT_MARKED, false),
                                        new Col(Texts.StrategyCol10Years, Fit.AMOUNT_MARKED, false)),
                        rows, List.of(), -1, "", false);
        PerformanceSection.tableHtml(out, table, "", "");
    }
}
