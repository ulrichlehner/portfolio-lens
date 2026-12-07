package io.portfoliolens.page;

import java.math.BigDecimal;
import java.text.MessageFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import io.portfoliolens.core.BetScoreboard;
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
    private final Optional<java.time.LocalDate> comparisonStart;
    private final Optional<io.portfoliolens.core.RiskBudget.Budget> risk;

    /**
     * @param verdict
     *            the lead card of the period since the first trade, from the Overview, or empty
     * @param comparisonStart
     *            the later opening of the comparison since the first trade (change comparison-start, D4)
     */
    StrategySection(Optional<StrategyCheck.Result> result, String currency, String verdict,
                    Optional<java.time.LocalDate> comparisonStart)
    {
        this(result, currency, verdict, comparisonStart, Optional.empty());
    }

    /**
     * @param risk
     *            the risk budget, only with benchmark prices (change risk-budget)
     */
    StrategySection(Optional<StrategyCheck.Result> result, String currency, String verdict,
                    Optional<java.time.LocalDate> comparisonStart, Optional<io.portfoliolens.core.RiskBudget.Budget> risk)
    {
        this.result = result;
        this.currency = currency;
        this.verdict = verdict;
        this.comparisonStart = comparisonStart;
        this.risk = risk;
    }

    StrategySection(Optional<StrategyCheck.Result> result, String currency, String verdict)
    {
        this(result, currency, verdict, Optional.empty());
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
        // the card that explains the lead figure by the core and the bets (change add-bet-scoreboard)
        r.bets().ifPresent(b -> bets(out, b));
        cost(out, r.cost());
        r.taxStep().ifPresent(t -> taxStep(out, t));
        evidence(out, r);
        risk.ifPresent(b -> riskBudget(out, b));
        r.chain().ifPresent(c -> chain(out, c));
        replacements(out, r.switches(), r.range());
        sales(out, r.sales());
        drags(out, r);
        out.append("</section>\n");
        return out.toString();
    }

    /**
     * The core and the bets against the benchmark (change add-bet-scoreboard): a lead sentence, one row for the core, one
     * per bet and a total, then what "core" and "bet" mean and what the card could not compare. Measurements only.
     */
    private void bets(StringBuilder out, BetScoreboard.Result b)
    {
        var rows = new ArrayList<Row>();
        for (var row : b.rows())
            rows.add(betRow(row));
        var fixed = List.of(betRow(b.total()));
        var unit = MessageFormat.format(Texts.StrategyBetsUnit, currency, Values.Date.format(b.period().opening()),
                        Values.Date.format(b.period().closing()));
        var table = new Table("bets", Texts.StrategyBetsTitle, Texts.StrategyBetsHint, unit, "",
                        List.of(new Col(Texts.StrategyBetsColRow, Fit.NAME, false),
                                        new Col(Texts.StrategyBetsColShare, Fit.PERCENT, false),
                                        new Col(Texts.StrategyBetsColFirst, Fit.DATE, false),
                                        Col.signed(Texts.StrategyBetsColExcess, Fit.AMOUNT, false),
                                        Col.signed(Texts.StrategyBetsColPerYear, Fit.POINTS, false),
                                        new Col(Texts.StrategyBetsColMonths, Fit.COUNT, false),
                                        new Col(Texts.StrategyBetsColVerdict, Fit.AMOUNT_MARKED, false),
                                        new Col(Texts.StrategyBetsColNeeded, Fit.PERCENT, false)),
                        rows, fixed, -1, "", false, List.of(), betLead(b));
        PerformanceSection.tableHtml(out, table, "", "");
        var notes = new ArrayList<String>();
        notes.add(b.coreNamed() ? Texts.StrategyBetsCoreNamed : Texts.StrategyBetsCoreExplained);
        notes.add(Texts.StrategyBetsBetExplained);
        if (b.benchmarkMissing())
            notes.add(Texts.StrategyBetsMissing);
        else if (b.uncompared().size() == 1)
            notes.add(MessageFormat.format(Texts.StrategyBetsUncomparedOne, b.uncompared().get(0)));
        else if (!b.uncompared().isEmpty())
            notes.add(MessageFormat.format(Texts.StrategyBetsUncomparedMany, b.uncompared().size(),
                            String.join(", ", b.uncompared())));
        // the compared share and what was left out, as the lead card says it
        var compared = OverviewSection.compared(b.coverage(), b.leftOut());
        if (!compared.isEmpty())
            notes.add(compared.substring(0, 1).toUpperCase(java.util.Locale.ROOT) + compared.substring(1) + ".");
        out.append("<div class=\"perf-block\">");
        for (var note : notes)
            out.append("<p>").append(e(note)).append("</p>");
        out.append("</div>");
    }

    /** The share of the bets and what the bets and the core earned against the benchmark, before taxes. */
    private List<String> betLead(BetScoreboard.Result b)
    {
        if (!b.hasBets())
            return List.of(MessageFormat.format(Texts.StrategyBetsNone, against(b.coreExcess(), false)));
        var share = PerformanceSection.percent(b.betShare(), false).replaceAll("\\.\\d+%", "%");
        return List.of(MessageFormat.format(Texts.StrategyBetsLead, share, against(b.betExcess(), false),
                        against(b.coreExcess(), true)));
    }

    /** "EUR 2,100.00 less than the same money in the benchmark", or the short form for the second clause. */
    private String against(BigDecimal excess, boolean shortForm)
    {
        var amount = currency + " " + PerformanceSection.amount(excess.abs(), false);
        if (excess.signum() == 0)
            return shortForm ? Texts.StrategyBetsCoreSame : Texts.StrategyBetsSame;
        if (shortForm)
            return MessageFormat.format(excess.signum() < 0 ? Texts.StrategyBetsCoreLess : Texts.StrategyBetsCoreMore,
                            amount);
        return MessageFormat.format(excess.signum() < 0 ? Texts.StrategyBetsLess : Texts.StrategyBetsMore, amount);
    }

    private static Row betRow(BetScoreboard.Row row)
    {
        var total = row.verdict().isEmpty();
        var label = total ? Texts.StrategyBetsRowTotal : row.core() ? Texts.StrategyBetsRowCore : row.label();
        var marks = row.sold() && !total ? List.of(Texts.PerformanceMarkSold) : List.<String>of();
        var cells = new ArrayList<Cell>();
        cells.add(new Cell(label, label, marks));
        cells.add(new Cell(PerformanceSection.percent(row.share(), false), row.share().toPlainString(), List.of()));
        cells.add(row.firstHeld().map(d -> Cell.text(Values.Date.format(d))).orElseGet(Cell::none));
        cells.add(money(row.moneyExcess(), true));
        cells.add(row.perYear().map(v -> new Cell(PerformanceSection.points(v), null, List.of())).orElseGet(Cell::none));
        var verdict = row.verdict();
        cells.add(verdict.map(v -> Cell.text(String.valueOf(v.months()))).orElseGet(Cell::none));
        cells.add(verdict.map(v -> Cell.text(switch (v.kind())
        {
            case TOO_SHORT -> Texts.StrategyBetsShort;
            case LUCK -> Texts.StrategyBetsLuck;
            case DISTINGUISHABLE -> Texts.StrategyBetsDistinguishable;
        })).orElseGet(Cell::none));
        cells.add(verdict.flatMap(v -> v.yearsNeeded()).map(n -> Cell.text(n > 999 ? Texts.StrategyBetsNeededMany
                        : MessageFormat.format(Texts.StrategyBetsNeeded, String.valueOf(Math.round(n)))))
                        .orElseGet(Cell::none));
        var lines = new ArrayList<String>();
        // the overlap is named for core funds only: it is what makes them core. For a bet the measure rests on
        // the few companies both sides identify alike, and a rounded 0% would read as a finding
        for (var m : row.members())
            lines.add(m.overlap().filter(o -> row.core()).map(o -> MessageFormat.format(Texts.StrategyBetsDetailShared, m.name(),
                            PerformanceSection.percent(o, false).replaceAll("\\.\\d+%", "%"))).orElse(m.name()));
        var open = !total && (row.core() || row.members().size() > 1);
        return new Row(total ? "total" : "", cells, open ? String.join("\n", lines) : null);
    }

    private void cost(StringBuilder out, StrategyCheck.Cost c)
    {
        var rows = new ArrayList<Row>();
        rows.add(new Row("", List.of(Cell.text(Texts.StrategyCostFees), money(c.fees(), false))));
        rows.add(new Row("", List.of(Cell.text(Texts.StrategyCostTaxes), money(c.taxes(), true))));
        rows.add(new Row("", List.of(Cell.text(Texts.StrategyCostRunning), money(c.running(), true))));
        var fixed = List.of(new Row("total", List.of(Cell.text(MessageFormat.format(Texts.StrategyCostTotal,
                        PerformanceSection.percent(c.share(), false))), money(c.total(), false))));
        var unit = MessageFormat.format(Texts.PerformanceAmountsIn, currency) + " · "
                        + MessageFormat.format(Texts.StrategyCostBasis, String.format(java.util.Locale.ROOT, "%.1f", c.years()));
        var table = new Table("cost", Texts.StrategyCostTitle, Texts.StrategyCostHint, unit, "",
                        List.of(new Col(Texts.StrategyColItem, Fit.NAME, false), new Col(Texts.StrategyColPerYear, Fit.AMOUNT, false)),
                        rows, fixed, -1, "", false);
        PerformanceSection.tableHtml(out, table, "", "");
        // the taxes actually paid since the first trade partly belong to years before the comparison start, so the extra
        // taxes are estimated from it and the step before and after taxes is left out (change comparison-start, D4)
        comparisonStart.ifPresent(d -> out.append("<p class=\"view-notice\">")
                        .append(e(MessageFormat.format(Texts.StrategyTaxesFrom, Values.Date.format(d)))).append("</p>"));
        if (!c.unknownTer().isEmpty())
            out.append("<p class=\"view-notice\">").append(e(MessageFormat.format(Texts.StrategyUnknownTer,
                            String.join(", ", c.unknownTer())))).append("</p>");
    }

    private static String unsigned(double fraction)
    {
        return pct(fraction).replace("+", "");
    }

    private static String decimal(double value)
    {
        return String.format(java.util.Locale.ROOT, "%.2f", value).replace('-', '\u2212');
    }

    private void evidence(StringBuilder out, StrategyCheck.Result r)
    {
        var ev = r.evidence();
        var rows = new ArrayList<Row>();
        for (var y : ev.years())
            rows.add(new Row("", List.of(Cell.text(String.valueOf(y.year())), percent(y.portfolio()), percent(y.benchmark()),
                            new Cell(PerformanceSection.points(y.excess()), null, List.of()))));
        var table = new Table("evidence", Texts.StrategyEvidenceTitle, Texts.StrategyEvidenceHint, "", Texts.StrategyEvidenceNone,
                        List.of(new Col(Texts.StrategyColYear, Fit.NAME, false), new Col(Texts.StrategyColPortfolio, Fit.PERCENT, false),
                                        new Col(Texts.StrategyColBenchmark, Fit.PERCENT, false),
                                        Col.signed(Texts.StrategyColExcess, Fit.POINTS, false)),
                        rows, List.of(), -1, "", false);
        PerformanceSection.tableHtml(out, table, "", "");
        // the measures from the monthly returns, what they say about luck, and the split by market exposure (D5)
        var lines = new ArrayList<String>();
        if (ev.risk().isEmpty())
            lines.add(MessageFormat.format(Texts.StrategyEvidenceShort, String.valueOf(ev.months())));
        else
        {
            var k = ev.risk().get();
            lines.add(MessageFormat.format(Texts.StrategyEvidenceMeasures, String.valueOf(k.months()), pct(k.meanExcess()),
                            unsigned(k.trackingError()), k.informationRatio().map(StrategySection::decimal).orElse("\u2013"),
                            k.yearsNeeded().map(n -> n > 999 ? "more than 999" : "about " + Math.round(n)).orElse("\u2013")));
            var years = String.format(java.util.Locale.ROOT, "%.1f", k.months() / 12.0);
            lines.add(MessageFormat.format(k.distinguishable() ? Texts.StrategyDistinguishable : Texts.StrategyLuck, years));
            lines.add(MessageFormat.format(Texts.StrategyHurdle, decimal(k.beta()), pct(k.exposure()), pct(k.alpha())));
            // the verdict on alpha against the residual risk, left out without residual risk (change alpha-luck-test)
            k.alphaYearsNeeded().ifPresent(n -> lines.add(k.alphaDistinguishable()
                            ? MessageFormat.format(Texts.StrategyAlphaDistinguishable, unsigned(k.residualRisk()))
                            : MessageFormat.format(Texts.StrategyAlphaLuck, unsigned(k.residualRisk()),
                                            n > 999 ? "more than 999" : "about " + Math.round(n))));
        }
        out.append("<div class=\"perf-block\"><h3>").append(e(Texts.StrategyHurdleTitle)).append("</h3>");
        for (var line : lines)
            out.append("<p>").append(e(line)).append("</p>");
        out.append("</div>");
    }

    /**
     * The risk budget (change risk-budget, design D6): each measure for the portfolio and the benchmark against the
     * user's limit, a value above its limit in the bad colour with a mark.
     */
    private void riskBudget(StringBuilder out, io.portfoliolens.core.RiskBudget.Budget b)
    {
        var company = b.portfolioCompany().map(c -> MessageFormat.format(Texts.StrategyRiskCompanyNamed, c.name()))
                        .orElse(Texts.StrategyRiskCompany);
        var rows = List.of(riskRow(Texts.StrategyRiskDrawdown, b.drawdown(), false),
                        riskRow(Texts.StrategyRiskTracking, b.trackingError(), false), riskRow(company, b.company(), true));
        var table = new Table("risk", Texts.StrategyRiskTitle, Texts.StrategyRiskHint, "", "",
                        List.of(new Col(Texts.StrategyColMeasure, Fit.NAME, false),
                                        new Col(Texts.StrategyColPortfolio, Fit.PERCENT, false),
                                        new Col(Texts.StrategyColBenchmark, Fit.PERCENT, false),
                                        new Col(Texts.StrategyColLimit, Fit.PERCENT, false)),
                        rows, List.of(), -1, "", false);
        PerformanceSection.tableHtml(out, table, "", "");
        var notes = new ArrayList<String>();
        if (b.trackingError().portfolio().isEmpty())
            notes.add(Texts.StrategyRiskTrackingShort);
        notes.add(b.benchmarkCompany().map(c -> MessageFormat.format(Texts.StrategyRiskBenchmarkCompany, c.name()))
                        .orElse(Texts.StrategyRiskNoComposition));
        out.append("<div class=\"perf-block\">");
        for (var note : notes)
            out.append("<p>").append(e(note)).append("</p>");
        out.append("</div>");
    }

    private static Row riskRow(String label, io.portfoliolens.core.RiskBudget.Measure m, boolean approximate)
    {
        var marks = m.above() ? List.of(Texts.StrategyRiskAbove) : List.<String>of();
        // the approximate label beside the name, where marks float and the name truncates before them
        var name = new Cell(label, null, approximate && m.portfolio().isPresent() ? List.of(Texts.StrategyRiskApproximate)
                        : List.of());
        var portfolio = m.portfolio().map(v -> new Cell(PerformanceSection.percent(v, false), v.toPlainString(), marks))
                        .orElseGet(() -> new Cell("\u2013", null, List.of()));
        var benchmark = m.benchmark().map(v -> new Cell(PerformanceSection.percent(v, false), v.toPlainString(), List.of()))
                        .orElseGet(() -> new Cell("\u2013", null, List.of()));
        var limit = m.limit().map(v -> new Cell(PerformanceSection.percent(v, false), v.toPlainString(), List.of()))
                        .orElseGet(() -> new Cell(Texts.StrategyRiskNotSet, null, List.of()));
        return new Row(m.above() ? "over" : m.limit().isEmpty() ? "nolimit" : "", List.of(name, portfolio, benchmark,
                        limit));
    }

    private static Cell share(double fraction)
    {
        return new Cell(pct(fraction), String.valueOf(fraction), List.of());
    }

    /** The chain per year from the excess before costs to the excess after taxes (design D7). */
    private void chain(StringBuilder out, StrategyCheck.Chain c)
    {
        var rows = List.of(new Row("", List.of(Cell.text(Texts.StrategyChainBeforeCosts), share(c.beforeCosts()))),
                        // costs and taxes stay plain in the signed column (guide "Meaning markers")
                        new Row("cost", List.of(Cell.text(Texts.StrategyChainFees), share(-c.fees()))),
                        new Row("cost", List.of(Cell.text(Texts.StrategyChainRunning), share(-c.running()))),
                        new Row("total", List.of(Cell.text(Texts.StrategyChainBeforeTax), share(c.beforeTax()))),
                        new Row("cost", List.of(Cell.text(Texts.StrategyChainTaxes), share(-c.taxes()))));
        var fixed = List.of(new Row("total", List.of(Cell.text(Texts.StrategyChainAfterTax), share(c.afterTax()))));
        var table = new Table("chain", Texts.StrategyChainTitle, Texts.StrategyChainHint, "", "",
                        List.of(new Col(Texts.StrategyColStep, Fit.NAME, false), Col.signed(Texts.StrategyColPerYear, Fit.PERCENT, false)),
                        rows, fixed, -1, "", false);
        PerformanceSection.tableHtml(out, table, "", "");
    }

    /** From the money excess before taxes to the one after taxes since the first trade (design D6). */
    private void taxStep(StringBuilder out, io.portfoliolens.core.BenchmarkComparison.TaxStep t)
    {
        var rows = List.of(new Row("", List.of(Cell.text(Texts.StrategyTaxBefore), money(t.before(), true))),
                        // the taxes stay plain in the signed column (guide "Meaning markers")
                        new Row("cost", List.of(Cell.text(Texts.StrategyTaxPaid), money(t.paid().negate(), true))),
                        new Row("cost", List.of(Cell.text(Texts.StrategyTaxSale), money(t.sale().negate(), true))),
                        new Row("cost", List.of(Cell.text(Texts.StrategyTaxBenchmark), money(t.benchmark(), true))),
                        new Row("total cost", List.of(Cell.text(Texts.StrategyTaxExtra), money(t.extra().negate(), true))));
        var fixed = List.of(new Row("total", List.of(Cell.text(Texts.StrategyTaxAfter), money(t.after(), true))));
        var table = new Table("taxes", Texts.StrategyTaxTitle, Texts.StrategyTaxHint,
                        MessageFormat.format(Texts.PerformanceAmountsIn, currency), "",
                        List.of(new Col(Texts.StrategyColStep, Fit.NAME, false), Col.signed(Texts.StrategyColAmount, Fit.AMOUNT, false)),
                        rows, fixed, -1, "", false);
        PerformanceSection.tableHtml(out, table, "", "");
    }

    private void replacements(StringBuilder out, List<StrategyCheck.Switch> list, Optional<StrategyCheck.Range> range)
    {
        // the benchmark return the break-even assumes (change switch-break-even, D3, D5)
        var assumed = range.map(g -> MessageFormat.format(Texts.StrategyReplaceReturn, pct(StrategyCheck.assumedReturn(range))))
                        .orElse(Texts.StrategyReplaceNoReturn);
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
                        MessageFormat.format(Texts.PerformanceAmountsIn, currency) + " · " + assumed, Texts.StrategyReplaceNone,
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
                                        Col.signed(Texts.StrategyColGain, Fit.AMOUNT, false), new Col(Texts.StrategyColTax, Fit.AMOUNT, false),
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
