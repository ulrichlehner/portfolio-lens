package io.portfoliolens.page;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.text.MessageFormat;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

import io.portfoliolens.core.BenchmarkComparison.InstrumentBenchmark;
import io.portfoliolens.core.BenchmarkComparison.OpenLotBenchmark;
import io.portfoliolens.core.BenchmarkComparison.PeriodBenchmark;
import io.portfoliolens.core.BenchmarkState;
import io.portfoliolens.core.InstrumentKind;
import io.portfoliolens.core.PerformanceAnalysis.InstrumentResult;
import io.portfoliolens.core.PerformanceAnalysis.LotWindow;
import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;
import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.core.ReviewSignals;
import io.portfoliolens.page.PerformanceInput.State;

/**
 * The Performance section (design D7). All formatting happens here once: the figures of each period become
 * small tables of finished text with a sort key per cell. The server writes the default period as HTML, and
 * the embedded JSON holds every period in the same shape, so the script only builds elements from it, switches
 * periods and sorts. Signs are text ({@code +} and the minus sign); colour is not used for them.
 */
final class PerformanceSection
{
    static final String ID = "performance";
    private static final String MINUS = "−";
    private static final String NONE = "–";
    private static final DecimalFormatSymbols SYMBOLS = DecimalFormatSymbols.getInstance(Locale.ENGLISH);
    private static final int RANKED = 5;
    /** Tab labels in period order. */
    private static final Map<Kind, String> LABELS = Map.of(Kind.YEAR_TO_DATE, "YTD", Kind.ONE_YEAR, "1 year",
                    Kind.THREE_YEARS, "3 years", Kind.SINCE_FIRST_TRADE, "Since first trade");

    /** A finished cell: its text, a sort key (a plain number, or text for text columns), markers and signal chips. */
    record Cell(String text, String sort, List<String> marks, List<ReviewSection.Chip> chips)
    {
        Cell(String text, String sort, List<String> marks)
        {
            this(text, sort, marks, List.of());
        }

        static Cell text(String text)
        {
            return new Cell(text, null, List.of());
        }

        static Cell none()
        {
            return new Cell(NONE, null, List.of());
        }
    }

    record Col(String label, boolean numeric, boolean sortable)
    {
    }

    /** A row; {@code cls} may be empty. */
    record Row(String cls, List<Cell> cells)
    {
    }

    /**
     * @param fixed
     *            rows that stay below the others when the table is sorted
     * @param sortCol
     *            the column the rows are ordered by, or -1
     */
    record Table(String id, String title, String hint, String unit, String empty, List<Col> cols, List<Row> rows,
                    List<Row> fixed, int sortCol, String sortDir)
    {
    }

    record Item(String label, String value, String note, String hint)
    {
    }

    record Panel(Kind kind, String label, String range, List<Item> items, String notice, List<Table> tables)
    {
    }

    private final PerformanceInput input;
    private final ReviewSignals.Result signals;
    private final List<Panel> panels = new ArrayList<>();
    private final Kind defaultKind;
    private final Optional<Table> lots;

    PerformanceSection(PerformanceInput input, ReviewSignals.Result signals)
    {
        this.input = input;
        this.signals = signals;
        if (input.state() == State.OK)
            for (var result : input.results())
                panels.add(panel(result, benchmarkOf(result)));
        defaultKind = defaultKind();
        lots = input.state() == State.OK && !input.benchmarks().isEmpty() ? Optional.of(lotsTable()) : Optional.empty();
    }

    /** Whether there is anything to switch between. */
    boolean hasPanels()
    {
        return !panels.isEmpty();
    }

    private Kind defaultKind()
    {
        for (var wanted : List.of(Kind.ONE_YEAR, Kind.SINCE_FIRST_TRADE))
            for (var panel : panels)
                if (panel.kind() == wanted)
                    return wanted;
        return panels.isEmpty() ? Kind.ONE_YEAR : panels.get(0).kind();
    }

    private Optional<PeriodBenchmark> benchmarkOf(PeriodResult result)
    {
        return input.benchmarks().stream().filter(b -> b.period().kind() == result.period().kind()).findFirst();
    }

    // ---- formats

    /** The tab label of a period. */
    static String periodLabel(Kind kind)
    {
        return LABELS.get(kind);
    }

    static String amount(BigDecimal value, boolean signed)
    {
        return signedText(value.setScale(2, RoundingMode.HALF_UP), "", signed);
    }

    static String percent(BigDecimal fraction, boolean signed)
    {
        return signedText(fraction.movePointRight(2).setScale(2, RoundingMode.HALF_UP), "%", signed);
    }

    static String points(BigDecimal fraction)
    {
        return signedText(fraction.movePointRight(2).setScale(2, RoundingMode.HALF_UP), " pp", true);
    }

    private static String signedText(BigDecimal rounded, String unit, boolean signed)
    {
        var text = new DecimalFormat("#,##0.00", SYMBOLS).format(rounded.abs()) + unit;
        if (rounded.signum() == 0)
            return text;
        if (rounded.signum() < 0)
            return MINUS + text;
        return signed ? "+" + text : text;
    }

    private static Cell money(BigDecimal value)
    {
        return new Cell(amount(value, true), value.toPlainString(), List.of());
    }

    private static Cell money(Optional<BigDecimal> value)
    {
        return value.map(PerformanceSection::money).orElseGet(Cell::none);
    }

    private static Cell pct(Optional<BigDecimal> value)
    {
        return value.map(v -> new Cell(percent(v, true), v.toPlainString(), List.<String>of())).orElseGet(Cell::none);
    }

    private static Cell pctPlain(Optional<BigDecimal> value)
    {
        return value.map(v -> new Cell(percent(v, false), v.toPlainString(), List.<String>of()))
                        .orElseGet(Cell::none);
    }

    private static Cell pts(Optional<BigDecimal> value)
    {
        return value.map(v -> new Cell(points(v), v.toPlainString(), List.<String>of())).orElseGet(Cell::none);
    }

    private static Cell plain(String text, String sort)
    {
        return new Cell(text, sort, List.of());
    }

    private static String unit(String currency)
    {
        return MessageFormat.format(Texts.PerformanceAmountsIn, currency);
    }

    // ---- model

    private Panel panel(PeriodResult result, Optional<PeriodBenchmark> benchmark)
    {
        var kind = result.period().kind();
        var items = new ArrayList<Item>();
        var perf = result.performance();
        items.add(new Item(Texts.PerformanceTtwror, perf.ttwror().map(v -> percent(v, true)).orElse(Texts.PerformanceNotAvailable),
                        "", Texts.PerformanceTtwrorHint));
        items.add(new Item(Texts.PerformanceIrr, perf.irr().map(v -> percent(v, true)).orElse(Texts.PerformanceNotAvailable),
                        "", Texts.PerformanceIrrHint));
        items.add(new Item(Texts.PerformanceChange,
                        input.reportingCurrency() + " " + amount(result.performanceChange(), true), "",
                        Texts.PerformanceChangeHint));
        var benchmarkReturn = benchmark.flatMap(PeriodBenchmark::benchmarkReturn);
        var notice = "";
        if (benchmarkReturn.isPresent())
        {
            var note = input.benchmarkState() == BenchmarkState.STALE
                            ? input.benchmarkLastPriceDate()
                                            .map(d -> MessageFormat.format(Texts.PerformanceBenchmarkPrices,
                                                            Values.Date.format(d)))
                                            .orElse("")
                            : "";
            items.add(new Item(Texts.PerformanceBenchmarkReturn, percent(benchmarkReturn.get(), true), note,
                            Texts.PerformanceBenchmarkCaveat));
            items.add(new Item(Texts.PerformanceExcessReturn,
                            benchmark.flatMap(PeriodBenchmark::excess).map(PerformanceSection::points)
                                            .orElse(Texts.PerformanceNotAvailable),
                            Texts.PerformanceExcessNote, ""));
        }
        else
            notice = benchmarkNotice(benchmark.isPresent());
        var tables = new ArrayList<Table>();
        tables.add(bridge(result));
        tables.add(instruments(result, benchmarkReturn.isPresent() ? benchmark : Optional.empty()));
        tables.add(contributors(result));
        var withBenchmark = benchmarkReturn.isPresent() ? benchmark : Optional.<PeriodBenchmark>empty();
        withBenchmark.ifPresent(b -> tables.add(excessRanking(result, b)));
        tables.add(kinds(result, withBenchmark));
        var range = Values.Date.format(perf.openingDate()) + " to " + Values.Date.format(perf.closingDate());
        return new Panel(kind, LABELS.get(kind), range, items, notice, tables);
    }

    private String benchmarkNotice(boolean comparisonExists)
    {
        return switch (input.benchmarkState())
        {
            case NOT_CONFIGURED -> Texts.PerformanceBenchmarkNotConfigured;
            case NO_KEY -> Texts.PerformanceBenchmarkNoKey;
            case NOT_CONFIRMED -> Texts.PerformanceBenchmarkNotConfirmed;
            case UNKNOWN_CURRENCY -> Texts.PerformanceBenchmarkUnknownCurrency;
            case UNAVAILABLE -> Texts.PerformanceBenchmarkUnavailable;
            case STALE -> input.benchmarkLastPriceDate()
                            .map(d -> MessageFormat.format(Texts.PerformanceBenchmarkStale, Values.Date.format(d)))
                            .orElse(Texts.PerformanceBenchmarkNotCovered);
            case OK -> Texts.PerformanceBenchmarkNotCovered;
        };
    }

    private Table bridge(PeriodResult result)
    {
        var b = result.performance().breakdown();
        var rows = new ArrayList<Row>();
        rows.add(row("", MessageFormat.format(Texts.PerformanceBridgeOpening,
                        Values.Date.format(result.performance().openingDate())), amount(b.openingValue(), false)));
        var parts = List.of(b.unrealizedCapitalGains(), b.realizedCapitalGains(), b.income(), b.fees(), b.taxes(),
                        b.currencyGains());
        var names = List.of(Texts.PerformanceBridgeUnrealized, Texts.PerformanceBridgeRealized,
                        Texts.PerformanceBridgeIncome, Texts.PerformanceBridgeFees, Texts.PerformanceBridgeTaxes,
                        Texts.PerformanceBridgeCurrency);
        var sum = BigDecimal.ZERO;
        for (int i = 0; i < parts.size(); i++)
        {
            rows.add(row("", names.get(i), amount(parts.get(i), true)));
            sum = sum.add(parts.get(i).setScale(2, RoundingMode.HALF_UP));
        }
        // what PP does not itemise, so the shown parts always add up to the shown closing value
        var other = result.performanceChange().subtract(sum).setScale(2, RoundingMode.HALF_UP);
        if (other.signum() != 0)
            rows.add(row("", Texts.PerformanceBridgeOther, amount(other, true)));
        rows.add(row("sub", Texts.PerformanceChange, amount(result.performanceChange(), true)));
        rows.add(row("split", Texts.PerformanceBridgeDeposits, amount(b.netDeposits(), true)));
        rows.add(row("total", MessageFormat.format(Texts.PerformanceBridgeClosing,
                        Values.Date.format(result.performance().closingDate())), amount(b.closingValue(), false)));
        return new Table("bridge", Texts.PerformanceBridgeTitle, Texts.PerformanceBridgeHint,
                        unit(input.reportingCurrency()), "",
                        List.of(new Col(Texts.PerformanceBridgeItem, false, false),
                                        new Col(Texts.PerformanceBridgeAmount, true, false)),
                        rows, List.of(), -1, "");
    }

    private static Row row(String cls, String label, String amount)
    {
        return new Row(cls, List.of(Cell.text(label), Cell.text(amount)));
    }

    private static boolean sold(InstrumentResult item)
    {
        if (item.incomplete())
            return false;
        if (!item.lots().isEmpty())
            return item.lots().stream().noneMatch(LotWindow::open);
        return item.performance().valuation()
                        .map(v -> v.shares().signum() == 0 && v.closingValue().signum() == 0).orElse(false);
    }

    private Table instruments(PeriodResult result, Optional<PeriodBenchmark> benchmark)
    {
        var withBenchmark = benchmark.isPresent();
        var byUuid = new LinkedHashMap<String, InstrumentBenchmark>();
        benchmark.ifPresent(b -> b.instruments().forEach(i -> byUuid.put(i.uuid(), i)));
        var cols = new ArrayList<Col>(List.of(new Col(Texts.PerformanceColInstrument, false, true),
                        new Col(Texts.PerformanceColReturn, true, true),
                        new Col(Texts.PerformanceColContribution, true, true),
                        new Col(Texts.PerformanceColCurrency, true, true),
                        new Col(Texts.PerformanceColDividends, true, true), new Col(Texts.PerformanceColCosts, true, true),
                        new Col(Texts.PerformanceColVolatility, true, true),
                        new Col(Texts.PerformanceColDrawdown, true, true)));
        if (withBenchmark)
            cols.addAll(List.of(new Col(Texts.PerformanceColBenchmark, true, true),
                            new Col(Texts.PerformanceColExcess, true, true),
                            new Col(Texts.PerformanceColMoneyExcess, true, true)));
        var sorted = result.instruments().stream()
                        .sorted(Comparator.comparing(InstrumentResult::contribution).reversed()).toList();
        var rows = new ArrayList<Row>();
        for (var item : sorted)
        {
            var perf = item.performance();
            var marks = new ArrayList<String>();
            if (sold(item))
                marks.add(Texts.PerformanceMarkSold);
            if (item.shortHolding())
                marks.add(Texts.PerformanceMarkShort);
            if (item.incomplete())
                marks.add(Texts.PerformanceMarkIncomplete);
            var cells = new ArrayList<Cell>();
            cells.add(new Cell(perf.name(), perf.name(), marks,
                            ReviewSection.chips(signals.signalsOfInstrument(item.uuid()))));
            cells.add(pct(perf.timeWeighted().flatMap(t -> t.ttwror())));
            cells.add(money(item.contribution()));
            cells.add(money(item.currencyPart()));
            cells.add(money(perf.income().map(i -> i.dividends())));
            cells.add(money(perf.expenses().map(e -> e.fees().add(e.taxes()).negate())));
            cells.add(pctPlain(perf.risk().flatMap(r -> r.volatility())));
            cells.add(pct(perf.risk().flatMap(r -> r.maxDrawdown()).map(v -> v.abs().negate())));
            if (withBenchmark)
            {
                var ib = Optional.ofNullable(byUuid.get(item.uuid()));
                cells.add(pct(ib.flatMap(InstrumentBenchmark::benchmarkReturn)));
                cells.add(pts(ib.flatMap(InstrumentBenchmark::excessReturn)));
                var money = ib.flatMap(InstrumentBenchmark::moneyExcess);
                var cell = money(money);
                if (money.isPresent() && ib.get().partial())
                    cell = new Cell(cell.text(), cell.sort(), List.of(Texts.PerformanceMarkPartial));
                cells.add(cell);
            }
            rows.add(new Row("", cells));
        }
        var fixed = new ArrayList<Row>();
        fixed.add(new Row("", fixedCells(Texts.PerformanceCashAndOther, Optional.empty(), result.cashAndOther(),
                        cols.size(), Optional.empty(), Optional.empty())));
        fixed.add(new Row("total",
                        fixedCells(Texts.PerformanceTotal, result.performance().ttwror(), result.performanceChange(),
                                        cols.size(), benchmark.flatMap(PeriodBenchmark::benchmarkReturn),
                                        benchmark.flatMap(PeriodBenchmark::excess))));
        return new Table("instruments", Texts.PerformanceInstrumentsTitle, Texts.PerformanceInstrumentsHint,
                        unit(input.reportingCurrency()), "", cols, rows, fixed, 2, "desc");
    }

    /** The "Cash and other" and total rows: name, return, contribution, then empty cells and the benchmark. */
    private static List<Cell> fixedCells(String name, Optional<BigDecimal> ttwror, BigDecimal contribution, int width,
                    Optional<BigDecimal> benchmarkReturn, Optional<BigDecimal> excess)
    {
        var cells = new ArrayList<Cell>();
        cells.add(Cell.text(name));
        cells.add(ttwror.isPresent() ? pct(ttwror) : Cell.none());
        cells.add(money(contribution));
        while (cells.size() < width)
            cells.add(Cell.none());
        if (width > 8)
        {
            cells.set(8, benchmarkReturn.isPresent() ? pct(benchmarkReturn) : Cell.none());
            cells.set(9, excess.isPresent() ? pts(excess) : Cell.none());
        }
        return cells;
    }

    private static List<InstrumentResult> ranked(PeriodResult result)
    {
        return result.instruments().stream().filter(i -> !i.shortHolding()).toList();
    }

    private Table contributors(PeriodResult result)
    {
        return ranking("contributors", Texts.PerformanceContributorsTitle, Texts.PerformanceContributorsHint,
                        Texts.PerformanceContributorsNone, Texts.PerformanceColGains, Texts.PerformanceColLosses,
                        ranked(result), i -> Optional.of(i.contribution()));
    }

    private Table excessRanking(PeriodResult result, PeriodBenchmark benchmark)
    {
        var byUuid = new LinkedHashMap<String, InstrumentBenchmark>();
        benchmark.instruments().forEach(i -> byUuid.put(i.uuid(), i));
        return ranking("excess", Texts.PerformanceExcessTitle, Texts.PerformanceExcessHint,
                        Texts.PerformanceExcessNone, Texts.PerformanceColAhead, Texts.PerformanceColBehind,
                        ranked(result), i -> Optional.ofNullable(byUuid.get(i.uuid()))
                                        .flatMap(InstrumentBenchmark::moneyExcess));
    }

    /** Five largest positive and five largest negative values side by side. */
    private Table ranking(String id, String title, String hint, String empty, String gains, String losses,
                    List<InstrumentResult> items, Function<InstrumentResult, Optional<BigDecimal>> value)
    {
        var positive = items.stream().filter(i -> value.apply(i).map(v -> v.signum() > 0).orElse(false))
                        .sorted(Comparator.comparing((InstrumentResult i) -> value.apply(i).orElseThrow()).reversed())
                        .limit(RANKED).toList();
        var negative = items.stream().filter(i -> value.apply(i).map(v -> v.signum() < 0).orElse(false))
                        .sorted(Comparator.comparing((InstrumentResult i) -> value.apply(i).orElseThrow()))
                        .limit(RANKED).toList();
        var rows = new ArrayList<Row>();
        for (int n = 0; n < Math.max(positive.size(), negative.size()); n++)
        {
            var cells = new ArrayList<Cell>();
            cells.add(Cell.text(String.valueOf(n + 1)));
            addRanked(cells, n < positive.size() ? Optional.of(positive.get(n)) : Optional.empty(), value);
            addRanked(cells, n < negative.size() ? Optional.of(negative.get(n)) : Optional.empty(), value);
            rows.add(new Row("", cells));
        }
        return new Table(id, title, hint, unit(input.reportingCurrency()), empty,
                        List.of(new Col(Texts.PerformanceColRank, false, false), new Col(gains, false, false),
                                        new Col(Texts.PerformanceColAmount, true, false), new Col(losses, false, false),
                                        new Col(Texts.PerformanceColAmount, true, false)),
                        rows, List.of(), -1, "");
    }

    private static void addRanked(List<Cell> cells, Optional<InstrumentResult> item,
                    Function<InstrumentResult, Optional<BigDecimal>> value)
    {
        cells.add(item.map(i -> Cell.text(i.performance().name())).orElseGet(Cell::none));
        cells.add(item.map(i -> Cell.text(amount(value.apply(i).orElseThrow(), true))).orElseGet(Cell::none));
    }

    private Table kinds(PeriodResult result, Optional<PeriodBenchmark> benchmark)
    {
        var withBenchmark = benchmark.isPresent();
        var byUuid = new LinkedHashMap<String, InstrumentBenchmark>();
        benchmark.ifPresent(b -> b.instruments().forEach(i -> byUuid.put(i.uuid(), i)));
        var cols = new ArrayList<Col>(List.of(new Col(Texts.PerformanceColKind, false, false),
                        new Col(Texts.PerformanceColCount, true, false),
                        new Col(Texts.PerformanceColContribution, true, false),
                        new Col(Texts.PerformanceColCurrency, true, false)));
        if (withBenchmark)
            cols.add(new Col(Texts.PerformanceColMoneyExcess, true, false));
        var rows = new ArrayList<Row>();
        for (var total : result.kinds())
        {
            if (total.instruments() == 0)
                continue;
            var cells = new ArrayList<Cell>();
            cells.add(Cell.text(kindLabel(total.kind())));
            cells.add(Cell.text(String.valueOf(total.instruments())));
            cells.add(Cell.text(amount(total.contribution(), true)));
            cells.add(Cell.text(amount(total.currencyPart(), true)));
            if (withBenchmark)
            {
                var sum = BigDecimal.ZERO;
                var complete = true;
                for (var item : result.instruments())
                {
                    if (item.kind() != total.kind())
                        continue;
                    var ib = Optional.ofNullable(byUuid.get(item.uuid()));
                    var excess = ib.flatMap(InstrumentBenchmark::moneyExcess);
                    if (excess.isPresent())
                        sum = sum.add(excess.get());
                    if (excess.isEmpty() || ib.get().partial())
                        complete = false;
                }
                cells.add(new Cell(amount(sum, true), null,
                                complete ? List.of() : List.of(Texts.PerformanceMarkPartial)));
            }
            rows.add(new Row("", cells));
        }
        var fixed = new ArrayList<Row>();
        fixed.add(new Row("", kindTail(Texts.PerformanceCashAndOther, result.cashAndOther(), cols.size())));
        fixed.add(new Row("total", kindTail(Texts.PerformanceTotal, result.performanceChange(), cols.size())));
        return new Table("kinds", Texts.PerformanceKindsTitle, Texts.PerformanceKindsHint,
                        unit(input.reportingCurrency()), "", cols, rows, fixed, -1, "");
    }

    private static List<Cell> kindTail(String name, BigDecimal contribution, int width)
    {
        var cells = new ArrayList<Cell>();
        cells.add(Cell.text(name));
        cells.add(Cell.none());
        cells.add(Cell.text(amount(contribution, true)));
        while (cells.size() < width)
            cells.add(Cell.none());
        return cells;
    }

    private static String kindLabel(InstrumentKind kind)
    {
        return switch (kind)
        {
            case FUND -> Texts.PerformanceKindFund;
            case SHARE -> Texts.PerformanceKindShare;
            case OTHER -> Texts.PerformanceKindOther;
        };
    }

    private Table lotsTable()
    {
        var cols = List.of(new Col(Texts.PerformanceColInstrument, false, true),
                        new Col(Texts.PerformanceColPurchased, false, true),
                        new Col(Texts.PerformanceColEntry, true, true),
                        new Col(Texts.PerformanceColCurrentValue, true, true),
                        new Col(Texts.PerformanceColReturn, true, true),
                        new Col(Texts.PerformanceColBenchmarkSince, true, true),
                        new Col(Texts.PerformanceColDifference, true, true));
        var sorted = input.openLots().stream()
                        .sorted(Comparator.comparing((OpenLotBenchmark l) -> l.moneyDifference().isEmpty())
                                        .thenComparing(l -> l.moneyDifference().orElse(BigDecimal.ZERO)))
                        .toList();
        var rows = new ArrayList<Row>();
        for (var lot : sorted)
        {
            var cells = new ArrayList<Cell>();
            cells.add(new Cell(lot.instrumentName(), lot.instrumentName(),
                            lot.shortHolding() ? List.of(Texts.PerformanceMarkShort) : List.of(),
                            ReviewSection.chips(signals.signalsOfLot(lot.instrumentUuid(), lot.start(), lot.shares()))));
            cells.add(plain(Values.Date.format(lot.start()), lot.start().toString()));
            cells.add(plain(amount(lot.entryValue(), false), lot.entryValue().toPlainString()));
            cells.add(plain(amount(lot.currentValue(), false), lot.currentValue().toPlainString()));
            cells.add(new Cell(percent(lot.lotReturn(), true), lot.lotReturn().toPlainString(), List.of()));
            cells.add(lot.benchmarkReturn().map(v -> new Cell(percent(v, true), v.toPlainString(), List.<String>of()))
                            .orElseGet(() -> Cell.text(Texts.PerformanceNotAvailable)));
            cells.add(lot.moneyDifference().map(PerformanceSection::money)
                            .orElseGet(() -> Cell.text(Texts.PerformanceNotAvailable)));
            rows.add(new Row("", cells));
        }
        return new Table("lots", Texts.PerformanceLotsTitle, Texts.PerformanceLotsHint,
                        unit(input.reportingCurrency()), Texts.PerformanceLotsNone, cols, rows, List.of(), 6, "asc");
    }

    // ---- HTML

    private static String e(String text)
    {
        return Html.escape(text);
    }

    /** The section: heading, period tabs, the default period, the open lots and the data status. */
    String html()
    {
        var out = new StringBuilder(64 * 1024);
        out.append("<section id=\"").append(ID).append("\" class=\"page-section\"><h2>")
                        .append(e(Texts.PerformanceHeading)).append("</h2>\n");
        switch (input.state())
        {
            case NO_TRADES -> out.append("<p class=\"empty\">").append(e(Texts.PerformanceNoTrades)).append("</p>\n");
            case FAILED -> out.append("<p class=\"status-warning\" role=\"alert\">")
                            .append(e(MessageFormat.format(Texts.PerformanceFailed, input.failure().orElse(""))))
                            .append("</p>\n");
            case OK -> ok(out);
        }
        return out.append("</section>\n").toString();
    }

    private void ok(StringBuilder out)
    {
        if (panels.isEmpty())
        {
            out.append("<p class=\"empty\">").append(e(Texts.PerformanceNoPeriod)).append("</p>\n");
            return;
        }
        out.append("<div class=\"tabs needs-js\" id=\"perf-tabs\" role=\"tablist\" aria-label=\"Period\">");
        var unavailable = new ArrayList<String>();
        for (var period : input.periods())
        {
            var available = panels.stream().anyMatch(p -> p.kind() == period.kind());
            var selected = available && period.kind() == defaultKind;
            var reason = MessageFormat.format(Texts.PerformancePeriodUnavailable, LABELS.get(period.kind()));
            out.append("<button type=\"button\" role=\"tab\" id=\"perf-tab-").append(period.kind().name())
                            .append("\" data-period=\"").append(period.kind().name()).append("\" aria-controls=\"perf-panel\"")
                            .append(" aria-selected=\"").append(selected).append("\" tabindex=\"")
                            .append(selected ? "0" : "-1").append("\"");
            if (!available)
            {
                out.append(" disabled title=\"").append(e(reason)).append("\"");
                unavailable.add(reason);
            }
            out.append(">").append(e(LABELS.get(period.kind()))).append("</button>");
        }
        out.append("</div>\n");
        if (!unavailable.isEmpty())
            out.append("<p class=\"view-notice\">").append(e(String.join(" ", unavailable))).append("</p>\n");
        var shown = panels.stream().filter(p -> p.kind() == defaultKind).findFirst().orElseThrow();
        out.append("<div id=\"perf-panel\" role=\"tabpanel\" aria-labelledby=\"perf-tab-")
                        .append(shown.kind().name()).append("\">");
        panelHtml(out, shown);
        out.append("</div>\n");
        lots.ifPresent(t -> tableHtml(out, t));
        status(out);
    }

    private static void panelHtml(StringBuilder out, Panel panel)
    {
        out.append("<h3 class=\"perf-period\">").append(e(panel.label())).append("<span class=\"perf-range\">")
                        .append(e(panel.range())).append("</span></h3>");
        out.append("<div class=\"summary perf-summary\"><dl>");
        for (var item : panel.items())
            out.append("<div><dt>").append(e(item.label())).append("</dt><dd><span>").append(e(item.value()))
                            .append("</span>").append(item.hint().isEmpty() ? "" : PageWriter.hint(item.hint()))
                            .append(item.note().isEmpty() ? "" : "<small>" + e(item.note()) + "</small>")
                            .append("</dd></div>");
        out.append("</dl></div>");
        if (!panel.notice().isEmpty())
            out.append("<p class=\"view-notice\">").append(e(panel.notice())).append("</p>");
        for (var table : panel.tables())
            tableHtml(out, table);
    }

    private static void tableHtml(StringBuilder out, Table t)
    {
        out.append("<div class=\"perf-block\" id=\"perf-").append(t.id()).append("\"><h3>").append(e(t.title()))
                        .append(t.hint().isEmpty() ? "" : PageWriter.hint(t.hint())).append("</h3>");
        if (t.rows().isEmpty() && t.fixed().isEmpty() && !t.empty().isEmpty())
        {
            out.append("<p class=\"empty\">").append(e(t.empty())).append("</p></div>");
            return;
        }
        if (!t.unit().isEmpty())
            out.append("<p class=\"table-unit\">").append(e(t.unit())).append("</p>");
        out.append("<div class=\"perf-scroll\"><table class=\"perf\" data-id=\"").append(t.id()).append("\"><thead><tr>");
        for (int i = 0; i < t.cols().size(); i++)
        {
            var col = t.cols().get(i);
            out.append("<th");
            if (col.numeric())
                out.append(" class=\"num\"");
            if (col.sortable())
            {
                out.append(" data-sort=\"").append(i).append("\" tabindex=\"0\"");
                if (i == t.sortCol())
                    out.append(" data-dir=\"").append(t.sortDir()).append("\" aria-sort=\"")
                                    .append(t.sortDir().equals("asc") ? "ascending" : "descending").append("\"");
            }
            out.append(">").append(e(col.label())).append("</th>");
        }
        out.append("</tr></thead><tbody>");
        rowsHtml(out, t, t.rows());
        out.append("</tbody>");
        if (!t.fixed().isEmpty())
        {
            out.append("<tbody class=\"fixed\">");
            rowsHtml(out, t, t.fixed());
            out.append("</tbody>");
        }
        out.append("</table></div></div>");
    }

    private static void rowsHtml(StringBuilder out, Table t, List<Row> rows)
    {
        for (var row : rows)
        {
            out.append(row.cls().isEmpty() ? "<tr>" : "<tr class=\"" + row.cls() + "\">");
            for (int i = 0; i < row.cells().size(); i++)
            {
                var col = t.cols().get(i);
                var cell = row.cells().get(i);
                out.append("<td");
                if (col.numeric())
                    out.append(" class=\"num\"");
                if (col.sortable() && cell.sort() != null)
                    out.append(" data-v=\"").append(e(cell.sort())).append("\"");
                out.append(">").append(e(cell.text()));
                for (var mark : cell.marks())
                    out.append("<span class=\"mark\">").append(e(mark)).append("</span>");
                for (var chip : cell.chips())
                    out.append(chipHtml(chip));
                out.append("</td>");
            }
            out.append("</tr>");
        }
    }

    /** A chip that links to its signal in the Review section. */
    static String chipHtml(ReviewSection.Chip chip)
    {
        return "<a class=\"chip\" href=\"#" + e(chip.anchor()) + "\" data-signal=\"" + e(chip.anchor()) + "\">"
                        + e(chip.label()) + "</a>";
    }

    private void status(StringBuilder out)
    {
        var parts = new ArrayList<String>();
        var closing = input.periods().stream().map(Period::closing).findFirst();
        closing.ifPresent(d -> parts.add(MessageFormat.format(Texts.PerformanceStatusValuation, Values.Date.format(d))));
        parts.add(Texts.PerformanceStatusCostBasis);
        input.benchmarkLastPriceDate().ifPresent(d -> parts.add(MessageFormat
                        .format(Texts.PerformanceStatusLastPrice, Values.Date.format(d))));
        parts.add(MessageFormat.format(Texts.PerformanceStatusWarnings, input.tradeWarnings()));
        out.append("<div class=\"status perf-status\"><p class=\"status-line\">").append(e(String.join(" · ", parts)));
        if (!input.benchmarks().isEmpty())
            out.append(PageWriter.hint(Texts.PerformanceBenchmarkCaveat));
        out.append("</p>");
        if (input.tradeWarnings() > 0)
            out.append("<p class=\"status-warning\">")
                            .append(e(MessageFormat.format(Texts.PerformanceWarningRows, input.tradeWarnings())))
                            .append("</p>");
        out.append("</div>\n");
    }

    // ---- JSON

    /** The data of every period for the script, or empty when the section has no periods. */
    Optional<JsonObject> json()
    {
        if (panels.isEmpty())
            return Optional.empty();
        var json = new JsonObject();
        json.addProperty("def", defaultKind.name());
        var periods = new JsonObject();
        for (var panel : panels)
        {
            var p = new JsonObject();
            p.addProperty("label", panel.label());
            p.addProperty("range", panel.range());
            p.addProperty("notice", panel.notice());
            var items = new JsonArray();
            for (var item : panel.items())
            {
                var a = new JsonArray();
                a.add(item.label());
                a.add(item.value());
                a.add(item.note());
                a.add(item.hint());
                items.add(a);
            }
            p.add("items", items);
            var tables = new JsonArray();
            for (var table : panel.tables())
                tables.add(tableJson(table));
            p.add("tables", tables);
            periods.add(panel.kind().name(), p);
        }
        json.add("periods", periods);
        return Optional.of(json);
    }

    private static JsonObject tableJson(Table t)
    {
        var json = new JsonObject();
        json.addProperty("id", t.id());
        json.addProperty("title", t.title());
        json.addProperty("hint", t.hint());
        json.addProperty("unit", t.unit());
        json.addProperty("empty", t.empty());
        var cols = new JsonArray();
        for (var col : t.cols())
        {
            var a = new JsonArray();
            a.add(col.label());
            a.add(col.numeric() ? 1 : 0);
            a.add(col.sortable() ? 1 : 0);
            cols.add(a);
        }
        json.add("cols", cols);
        json.add("rows", rowsJson(t, t.rows()));
        json.add("fixed", rowsJson(t, t.fixed()));
        if (t.sortCol() >= 0)
        {
            var sort = new JsonArray();
            sort.add(t.sortCol());
            sort.add(t.sortDir());
            json.add("sort", sort);
        }
        return json;
    }

    private static JsonArray rowsJson(Table t, List<Row> rows)
    {
        var out = new JsonArray();
        for (var row : rows)
        {
            var r = new JsonArray();
            r.add(row.cls());
            var cells = new JsonArray();
            for (int i = 0; i < row.cells().size(); i++)
            {
                var cell = row.cells().get(i);
                var c = new JsonArray();
                c.add(cell.text());
                if (t.cols().get(i).sortable() && cell.sort() != null)
                    c.add(cell.sort());
                else
                    c.add(com.google.gson.JsonNull.INSTANCE);
                if (!cell.marks().isEmpty() || !cell.chips().isEmpty())
                {
                    var marks = new JsonArray();
                    cell.marks().forEach(marks::add);
                    c.add(marks);
                }
                if (!cell.chips().isEmpty())
                {
                    var chips = new JsonArray();
                    for (var chip : cell.chips())
                    {
                        var item = new JsonArray();
                        item.add(chip.label());
                        item.add(chip.anchor());
                        chips.add(item);
                    }
                    c.add(chips);
                }
                cells.add(c);
            }
            r.add(cells);
            out.add(r);
        }
        return out;
    }

    /** The reporting currency and state, for tests. */
    List<Panel> panels()
    {
        return List.copyOf(panels);
    }
}
