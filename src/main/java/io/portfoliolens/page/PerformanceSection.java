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
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

import io.portfoliolens.core.BenchmarkComparison.InstrumentBenchmark;
import io.portfoliolens.core.BenchmarkComparison.OpenLotBenchmark;
import io.portfoliolens.core.BenchmarkComparison;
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
 * The Performance view (design D7). All formatting happens here once: the figures of each period become small
 * tables of finished text with a sort key per cell. The server writes every available period as a variant of one
 * stacked panel, so the script only switches which variant is visible and sorts rows. Signs are text ({@code +}
 * and the minus sign); colour is not used for them.
 */
final class PerformanceSection
{
    static final String ID = "performance";
    static final String SUB_BRIDGE = "bridge";
    static final String SUB_KINDS = "kinds";
    static final String SUB_LOTS = "lots";
    private static final String MINUS = "−";
    private static final String NONE = "–";
    private static final DecimalFormatSymbols SYMBOLS = DecimalFormatSymbols.getInstance(Locale.ENGLISH);
    private static final int RANKED = 5;
    /** Drags and lifts on each side of the lead card. */
    private static final int DRIVERS = 3;
    /** Tab labels in period order. */
    private static final Map<Kind, String> LABELS = Map.of(Kind.YEAR_TO_DATE, "YTD", Kind.ONE_YEAR, "1 year",
                    Kind.TWO_YEARS, "2 years", Kind.THREE_YEARS, "3 years", Kind.FIVE_YEARS, "5 years", Kind.TEN_YEARS,
                    "10 years", Kind.SINCE_FIRST_TRADE, "Since first trade");

    /** A finished cell: its text, a sort key (a plain number, or text for text columns), markers and signal chips. */
    record Cell(String text, String sort, List<String> marks, List<ReviewSection.Chip> chips, String bar)
    {
        Cell(String text, String sort, List<String> marks)
        {
            this(text, sort, marks, List.of(), null);
        }

        Cell(String text, String sort, List<String> marks, List<ReviewSection.Chip> chips)
        {
            this(text, sort, marks, chips, null);
        }

        /** The cell with a bar behind its value: the custom properties from {@link Charts#cellBar}. */
        Cell withBar(String style)
        {
            return new Cell(text, sort, marks, chips, style);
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

    /**
     * The kind of a column. It decides the fixed width of the column (design D5): the widths are {@code ch} values
     * in {@code Style}, resolved at the weight and size of the header, so they do not depend on the cells. The name
     * column takes the rest of the width.
     */
    enum Fit
    {
        NAME("name", false, "--w-name"), RANK("rank", false, "--w-rank"), COUNT("cnt", true, "--w-cnt"),
        AMOUNT("amt", true, "--w-amt"), AMOUNT_MARKED("amtm", true, "--w-amtm"), PERCENT("pct", true, "--w-pct"),
        POINTS("pp", true, "--w-pp"), DATE("date", false, "--w-date"), CHIPS("chips", false, "--w-chips"),
        /** An amount with a bar behind it; the column takes the rest of the width with the name. */
        BAR_AMOUNT("bara", true, "--w-amt");

        final String css;
        final boolean numeric;
        final String width;

        Fit(String css, boolean numeric, String width)
        {
            this.css = css;
            this.numeric = numeric;
            this.width = width;
        }
    }

    /**
     * A column; {@code meaning} marks figures whose sign means good or bad for the user, shown in the colour of
     * their sign (guide "Meaning markers").
     */
    record Col(String label, Fit fit, boolean sortable, boolean meaning)
    {
        Col(String label, Fit fit, boolean sortable)
        {
            this(label, fit, sortable, false);
        }

        /** A column of figures whose sign means good or bad. */
        static Col signed(String label, Fit fit, boolean sortable)
        {
            return new Col(label, fit, sortable, true);
        }

        boolean numeric()
        {
            return fit.numeric;
        }

        /** The class list of the header and the cells of the column. */
        String classes()
        {
            return (fit.numeric ? "num " + fit.css : fit.css) + (meaning ? " sig" : "");
        }
    }

    /**
     * A row; {@code cls} may be empty. A row with {@code detail} opens in place and shows that text, one figure per
     * line, in a row below it (design D6).
     */
    record Row(String cls, List<Cell> cells, String detail)
    {
        Row(String cls, List<Cell> cells)
        {
            this(cls, cells, null);
        }
    }

    /**
     * @param fixed
     *            rows that stay below the others when the table is sorted
     * @param sortCol
     *            the column the rows are ordered by, or -1
     * @param chips
     *            whether the first cell shows the count chip of its signals at its end
     * @param sold
     *            rows of instruments sold in the period, a group of their own after the others (design D7)
     * @param lead
     *            sentences between the heading and the table (change add-bet-scoreboard)
     */
    record Table(String id, String title, String hint, String unit, String empty, List<Col> cols, List<Row> rows,
                    List<Row> fixed, int sortCol, String sortDir, boolean chips, List<Row> sold, List<String> lead)
    {
        Table(String id, String title, String hint, String unit, String empty, List<Col> cols, List<Row> rows,
                        List<Row> fixed, int sortCol, String sortDir, boolean chips, List<Row> sold)
        {
            this(id, title, hint, unit, empty, cols, rows, fixed, sortCol, sortDir, chips, sold, List.of());
        }

        Table(String id, String title, String hint, String unit, String empty, List<Col> cols, List<Row> rows,
                        List<Row> fixed, int sortCol, String sortDir, boolean chips)
        {
            this(id, title, hint, unit, empty, cols, rows, fixed, sortCol, sortDir, chips, List.of());
        }
    }

    /** A key figure; {@code signed} when its sign means good or bad for the user (guide "Meaning markers"). */
    record Item(String label, String value, String note, String hint, boolean signed)
    {
        Item(String label, String value, String note, String hint)
        {
            this(label, value, note, hint, false);
        }

    }

    /**
     * One period. The instrument table belongs to the Performance view, the bridge and the kinds to its sub-tabs and
     * the rankings to the Overview.
     */
    record Panel(Kind kind, String label, String range, Optional<String> compareRange, List<Item> items, String notice, Table instruments,
                    Table bridge, Table kinds, List<Table> rankings, Compare compare)
    {
    }

    /**
     * The portfolio against the benchmark in one period, as fractions: the time-weighted return, the benchmark return
     * and their difference. The benchmark parts are empty without a benchmark return.
     */
    record Compare(Optional<BigDecimal> portfolio, Optional<BigDecimal> benchmark, Optional<BigDecimal> excess,
                    Optional<BenchmarkComparison.BeforeTax> beforeTax, Optional<BigDecimal> ttwror, Optional<BigDecimal> irr,
                    Drivers drivers, Optional<BenchmarkComparison.BeforeTax> gold,
                    List<io.portfoliolens.core.MonthlyReturns.GrowthPoint> growth,
                    Optional<io.portfoliolens.core.ExcessLevel.Reading> reading,
                    Optional<List<PerformanceInput.Stretch>> stretches)
    {
        Compare
        {
            growth = List.copyOf(growth);
            Objects.requireNonNull(stretches);
        }
    }

    /**
     * The largest drags and lifts of a period for the lead card, up to three each, largest first: the money excess
     * against the benchmark when there is one, else the contributions (change overview-lead-focus, D1).
     */
    record Drivers(boolean againstBenchmark, List<Driver> drags, List<Driver> lifts)
    {
        Drivers
        {
            drags = List.copyOf(drags);
            lifts = List.copyOf(lifts);
        }
    }

    /** One instrument of the drags or lifts with its amount. */
    record Driver(String name, BigDecimal amount)
    {
    }

    private final PerformanceInput input;
    private final ReviewSignals.Result signals;
    private final List<Panel> panels = new ArrayList<>();
    private final Kind defaultKind;
    private final Optional<Table> lots;

    /** The cash share of the portfolio value, shown with the comparison from 5 % on (change benchmark-best-practice, D8). */
    private final Optional<BigDecimal> cashShare;

    PerformanceSection(PerformanceInput input, ReviewSignals.Result signals)
    {
        this(input, signals, Optional.empty());
    }

    PerformanceSection(PerformanceInput input, ReviewSignals.Result signals, Optional<BigDecimal> cashShare)
    {
        this.input = input;
        this.signals = signals;
        this.cashShare = cashShare;
        if (input.state() == State.OK)
            for (var result : input.results())
                panels.add(panel(result, benchmarkOf(result)));
        defaultKind = defaultKind();
        lots = input.state() == State.OK && !input.benchmarks().isEmpty() ? Optional.of(lotsTable()) : Optional.empty();
    }

    /** " · cash 8% of the value, ..." when cash is at least 5 % of the value, else empty. */
    String cashNote()
    {
        return cashShare.filter(c -> c.compareTo(new BigDecimal("0.05")) >= 0)
                        .map(c -> " \u00b7 " + MessageFormat.format(Texts.BenchmarkCashShare,
                                        c.movePointRight(2).setScale(0, java.math.RoundingMode.HALF_UP) + "%"))
                        .orElse("");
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

    Optional<PeriodBenchmark> benchmarkOf(PeriodResult result)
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
        // the time-weighted return names its basis (change fair-benchmark, D4)
        items.add(new Item(Texts.PerformanceTtwror, perf.ttwror().map(v -> percent(v, true)).orElse(Texts.PerformanceNotAvailable),
                        Texts.PerformanceAfterTaxes, Texts.PerformanceTtwrorHint, true));
        items.add(new Item(Texts.PerformanceIrr, perf.irr().map(v -> percent(v, true)).orElse(Texts.PerformanceNotAvailable),
                        "", Texts.PerformanceIrrHint, true));
        items.add(new Item(Texts.PerformanceChange,
                        input.reportingCurrency() + " " + amount(result.performanceChange(), true), "",
                        Texts.PerformanceChangeHint, true));
        var benchmarkReturn = benchmark.flatMap(PeriodBenchmark::benchmarkReturn);
        var notice = "";
        // the level of the gap before taxes: one for the lead card, the excess figure and the Strategy verdict (change
        // add-excess-levels)
        var reading = level(result, benchmark, benchmarkReturn);
        if (benchmarkReturn.isPresent())
        {
            // the benchmark is named, with the kind of its return (spec "Performance summary")
            var named = input.benchmarkLabel().map(id -> MessageFormat.format(Texts.PerformanceBenchmarkNamed, id))
                            .orElse("");
            var stale = input.benchmarkState() == BenchmarkState.STALE
                            ? input.benchmarkLastPriceDate()
                                            .map(d -> MessageFormat.format(Texts.PerformanceBenchmarkPrices,
                                                            Values.Date.format(d)))
                                            .orElse("")
                            : "";
            var note = stale.isEmpty() ? named : named.isEmpty() ? stale : named + " \u00b7 " + stale;
            items.add(new Item(Texts.PerformanceBenchmarkReturn, percent(benchmarkReturn.get(), true), note,
                            Texts.PerformanceBenchmarkCaveat));
            // the two returns the difference is taken from, so "pp" explains itself
            // both sides before taxes (change benchmark-best-practice, D1, D9); the cash the benchmark does not hold
            var vs = benchmark.flatMap(PeriodBenchmark::portfolioBeforeTax).map(t -> MessageFormat.format(
                            Texts.PerformanceExcessBasis, percent(t, true), percent(benchmarkReturn.get(), true))).orElse("")
                            + cashNote();
            // the level in words next to the figure; an about-level gap keeps its sign and stays plain (guide "Meaning
            // markers"), the explanation of the usual swing is in its hint
            var levelNote = reading.map(r -> LevelWords.name(r.level())).orElse("");
            items.add(new Item(Texts.PerformanceExcessReturn,
                            benchmark.flatMap(PeriodBenchmark::excess).map(PerformanceSection::points)
                                            .orElse(Texts.PerformanceNotAvailable),
                            levelNote.isEmpty() ? vs : vs.isEmpty() ? levelNote : vs + " · " + levelNote,
                            reading.map(r -> Texts.PerformanceExcessReturnHint + " " + LevelWords.explanation(r))
                                            .orElse(Texts.PerformanceExcessReturnHint),
                            reading.map(r -> r.level() != io.portfoliolens.core.ExcessLevel.Level.ABOUT_LEVEL).orElse(true)));
        }
        else if (!input.benchmarks().isEmpty())
        {
            // the benchmark has prices, but not for this period: the same tiles as in every other period, muted, with
            // the reason, so switching periods moves nothing (spec "Same key figures in every period")
            var reason = input.benchmarkState() == BenchmarkState.OK ? Texts.PerformanceBenchmarkNotCoveredShort
                            : benchmarkNotice(true);
            items.add(new Item(Texts.PerformanceBenchmarkReturn, Texts.PerformanceNotAvailable, reason, ""));
            items.add(new Item(Texts.PerformanceExcessReturn, Texts.PerformanceNotAvailable, "", ""));
        }
        else
            notice = benchmarkNotice(benchmark.isPresent());
        var withBenchmark = benchmarkReturn.isPresent() ? benchmark : Optional.<PeriodBenchmark>empty();
        // what lifts and drags against the benchmark comes before the contributors (spec "Largest contributors")
        var rankings = new ArrayList<Table>();
        withBenchmark.ifPresent(b -> rankings.add(excessRanking(result, b)));
        rankings.add(contributors(result));
        var compare = new Compare(benchmarkReturn.isPresent()
                        ? benchmark.flatMap(PeriodBenchmark::portfolioBeforeTax) : perf.ttwror(), benchmarkReturn,
                        benchmarkReturn.isPresent() ? benchmark.flatMap(PeriodBenchmark::excess) : Optional.empty(),
                        benchmark.flatMap(PeriodBenchmark::beforeTax), perf.ttwror(), perf.irr(),
                        drivers(result, withBenchmark),
                        // gold and the growth only next to the money comparison with the benchmark (change
                        // lead-chart-and-gold); it also exists when the period opens before the first benchmark price
                        benchmark.flatMap(PeriodBenchmark::beforeTax).isPresent()
                                        ? input.gold().flatMap(g -> g.of(kind)).flatMap(PeriodBenchmark::beforeTax)
                                        : Optional.empty(),
                        benchmark.flatMap(PeriodBenchmark::beforeTax).isPresent() ? input.growthOf(kind) : List.of(),
                        reading,
                        // the gap per stretch, only next to the money comparison (change add-new-page-drove-view, D2)
                        benchmark.flatMap(PeriodBenchmark::beforeTax).isPresent() ? input.stretchesOf(kind)
                                        : Optional.empty());
        var range = Values.Date.format(perf.openingDate()) + " to " + Values.Date.format(perf.closingDate());
        // since the first trade the money comparison opens on the comparison start when it is later (change
        // lead-card-comparison-start); the own figures keep the whole history
        var compareRange = kind == Kind.SINCE_FIRST_TRADE && compare.beforeTax().isPresent()
                        ? input.comparisonStart().map(d -> Values.Date.format(d) + " to " + Values.Date.format(perf.closingDate()))
                        : Optional.<String>empty();
        return new Panel(kind, LABELS.get(kind), range, compareRange, items, notice, instruments(result, withBenchmark),
                        bridge(result), kinds(result, withBenchmark), rankings, compare);
    }

    /**
     * The level of the gap to the benchmark in a period (change add-excess-levels): the difference of the money
     * comparison before taxes in percentage points, else the excess return; the period's length counts from the
     * comparison start when the money comparison opens there. Empty without a benchmark return or a usual swing.
     */
    private Optional<io.portfoliolens.core.ExcessLevel.Reading> level(PeriodResult result,
                    Optional<PeriodBenchmark> benchmark, Optional<BigDecimal> benchmarkReturn)
    {
        var money = benchmark.flatMap(PeriodBenchmark::beforeTax);
        // since the first trade the benchmark return of the whole period is missing when the prices start later,
        // while the money comparison from the comparison start exists: the level then reads that comparison
        if (benchmarkReturn.isEmpty() && money.isEmpty())
            return Optional.empty();
        var difference = money.map(b -> b.portfolioReturn().subtract(b.benchmarkReturn()))
                        .or(() -> benchmark.flatMap(PeriodBenchmark::excess));
        var period = result.period();
        var from = period.kind() == Kind.SINCE_FIRST_TRADE && money.isPresent()
                        ? input.comparisonStart().orElse(period.opening()) : period.opening();
        return difference.flatMap(d -> io.portfoliolens.core.ExcessLevel.read(d, input.trackingError(),
                        io.portfoliolens.core.ExcessLevel.years(from, period.closing())));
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

    /**
     * The value bridge as a waterfall (spec "Performance charts"): every part is a step that starts where the previous
     * one ended, the opening, the performance-driven change and the closing value are marks, and net deposits are a
     * step of their own, set apart from the performance-driven parts.
     */
    private Table bridge(PeriodResult result)
    {
        var b = result.performance().breakdown();
        var opening = b.openingValue().setScale(2, RoundingMode.HALF_UP);
        var parts = List.of(b.unrealizedCapitalGains(), b.realizedCapitalGains(), b.income(), b.fees(), b.taxes(),
                        b.currencyGains());
        var names = List.of(Texts.PerformanceBridgeUnrealized, Texts.PerformanceBridgeRealized,
                        Texts.PerformanceBridgeIncome, Texts.PerformanceBridgeFees, Texts.PerformanceBridgeTaxes,
                        Texts.PerformanceBridgeCurrency);
        var steps = new ArrayList<String>();
        var values = new ArrayList<BigDecimal>();
        var sum = BigDecimal.ZERO;
        for (int i = 0; i < parts.size(); i++)
        {
            var part = parts.get(i).setScale(2, RoundingMode.HALF_UP);
            steps.add(names.get(i));
            values.add(part);
            sum = sum.add(part);
        }
        // what PP does not itemise, so the shown parts always add up to the shown closing value
        var other = result.performanceChange().subtract(sum).setScale(2, RoundingMode.HALF_UP);
        if (other.signum() != 0)
        {
            steps.add(Texts.PerformanceBridgeOther);
            values.add(other);
        }
        var change = result.performanceChange().setScale(2, RoundingMode.HALF_UP);
        var deposits = b.netDeposits().setScale(2, RoundingMode.HALF_UP);
        var closing = b.closingValue().setScale(2, RoundingMode.HALF_UP);
        var valueChange = valueChange(result);
        // a waterfall from zero (design D5): the parts, the performance-driven change, net deposits and the change
        // in value; opening and closing value are figures of the heading line, not bars
        var running = new ArrayList<Double>(List.of(0.0));
        var total = BigDecimal.ZERO;
        for (var value : values)
        {
            total = total.add(value);
            running.add(Charts.d(total));
        }
        running.add(Charts.d(change));
        running.add(Charts.d(valueChange));
        var domain = Charts.Domain.of(running);
        var rows = new ArrayList<Row>();
        total = BigDecimal.ZERO;
        for (int i = 0; i < values.size(); i++)
        {
            var value = values.get(i);
            rows.add(row("", steps.get(i), amount(value, true), Charts.cellBar(domain, Charts.d(total),
                            Charts.d(total.add(value)), Charts.colourOf(value.signum()))));
            total = total.add(value);
        }
        rows.add(row("sub", Texts.PerformanceChange, amount(change, true),
                        Charts.cellBar(domain, 0, Charts.d(change), Charts.colourOf(change.signum()))));
        rows.add(row("split", Texts.PerformanceBridgeDeposits, amount(deposits, true),
                        Charts.cellBar(domain, Charts.d(change), Charts.d(valueChange), Charts.TOTAL)));
        rows.add(row("total", Texts.PerformanceBridgeValueChange, amount(valueChange, true),
                        Charts.cellBar(domain, 0, Charts.d(valueChange), Charts.colourOf(valueChange.signum()))));
        var heading = MessageFormat.format(Texts.PerformanceBridgeFromTo, input.reportingCurrency(),
                        amount(opening, false), Values.Date.format(result.performance().openingDate()),
                        amount(closing, false), Values.Date.format(result.performance().closingDate()));
        return new Table("bridge", Texts.PerformanceBridgeTitle, Texts.PerformanceBridgeHint, heading, "",
                        List.of(new Col(Texts.PerformanceBridgeItem, Fit.NAME, false),
                                        new Col(Texts.PerformanceBridgeAmount, Fit.BAR_AMOUNT, false)),
                        rows, List.of(), -1, "", false);
    }

    private static Row row(String cls, String label, String amount, String bar)
    {
        return new Row(cls, List.of(Cell.text(label), Cell.text(amount).withBar(bar)));
    }

    /**
     * The rows with a bar behind the values of one column, scaled to the largest absolute value of the column in
     * these rows (design D4). Cells without a value keep no bar.
     */
    static List<Row> withBars(List<Row> rows, int col, String colour)
    {
        var values = new ArrayList<Double>();
        for (var row : rows)
            value(row.cells().get(col)).ifPresent(values::add);
        var domain = Charts.Domain.of(values);
        var out = new ArrayList<Row>();
        for (var row : rows)
        {
            var cell = row.cells().get(col);
            var value = value(cell);
            if (value.isEmpty())
            {
                out.add(row);
                continue;
            }
            var cells = new ArrayList<>(row.cells());
            cells.set(col, cell.withBar(colour == null ? Charts.cellBar(domain, value.get())
                            : Charts.cellBar(domain, 0, value.get(), colour)));
            out.add(new Row(row.cls(), cells, row.detail()));
        }
        return out;
    }

    private static Optional<Double> value(Cell cell)
    {
        if (cell.sort() == null)
            return Optional.empty();
        try
        {
            return Optional.of(Double.parseDouble(cell.sort()));
        }
        catch (NumberFormatException e)
        {
            return Optional.empty();
        }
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

    /** The day each instrument sold in any period was closed, by instrument, for the Review rows. */
    Map<String, java.time.LocalDate> soldDates()
    {
        var out = new java.util.HashMap<String, java.time.LocalDate>();
        for (var result : input.results())
            for (var item : result.instruments())
                if (sold(item))
                    soldOn(item).ifPresent(d -> out.merge(item.uuid(), d, (x, y) -> x.isAfter(y) ? x : y));
        return out;
    }

    /** The day a sold position was closed: the end of its last lot, else of its holding window. */
    private static Optional<java.time.LocalDate> soldOn(InstrumentResult item)
    {
        if (!item.lots().isEmpty())
            return item.lots().stream().map(LotWindow::end).max(Comparator.naturalOrder());
        return item.holdingWindow().map(w -> w.end());
    }

    private Table instruments(PeriodResult result, Optional<PeriodBenchmark> benchmark)
    {
        var withBenchmark = benchmark.isPresent();
        var byUuid = new LinkedHashMap<String, InstrumentBenchmark>();
        benchmark.ifPresent(b -> b.instruments().forEach(i -> byUuid.put(i.uuid(), i)));
        // the figures a reader scans; the others are in the opened row (design D6)
        // next to its difference to the benchmark the return stays plain (guide "Meaning markers")
        var cols = new ArrayList<Col>(List.of(new Col(Texts.PerformanceColInstrument, Fit.NAME, true),
                        (withBenchmark ? new Col(Texts.PerformanceColReturn, Fit.PERCENT, true)
                                        : Col.signed(Texts.PerformanceColReturn, Fit.PERCENT, true))));
        if (withBenchmark)
            cols.add(Col.signed(Texts.PerformanceColVsBenchmark, Fit.POINTS, true));
        var contributionCol = cols.size();
        cols.addAll(List.of(Col.signed(Texts.PerformanceColContribution, Fit.BAR_AMOUNT, true),
                        new Col(Texts.PerformanceColVolatility, Fit.PERCENT, true),
                        new Col(Texts.PerformanceColDrawdown, Fit.PERCENT, true)));
        var sorted = result.instruments().stream()
                        .sorted(Comparator.comparing(InstrumentResult::contribution).reversed()).toList();
        var held = new ArrayList<Row>();
        var sold = new ArrayList<Row>();
        for (var item : sorted)
        {
            var perf = item.performance();
            var isSold = sold(item);
            var marks = new ArrayList<String>();
            if (isSold)
                marks.add(soldOn(item).map(d -> MessageFormat.format(Texts.PerformanceMarkSoldOn, Values.Date.format(d)))
                                .orElse(Texts.PerformanceMarkSold));
            if (item.shortHolding())
                marks.add(Texts.PerformanceMarkShort);
            if (item.incomplete())
                marks.add(Texts.PerformanceMarkIncomplete);
            var ib = Optional.ofNullable(byUuid.get(item.uuid()));
            var cells = new ArrayList<Cell>();
            cells.add(new Cell(perf.name(), perf.name(), marks,
                            ReviewSection.chips(signals.signalsOfInstrument(item.uuid()))));
            cells.add(pct(perf.timeWeighted().flatMap(t -> t.ttwror())));
            if (withBenchmark)
                cells.add(pts(ib.flatMap(InstrumentBenchmark::excessReturn)));
            cells.add(money(item.contribution()));
            cells.add(pctPlain(perf.risk().flatMap(r -> r.volatility())));
            cells.add(pct(perf.risk().flatMap(r -> r.maxDrawdown()).map(v -> v.abs().negate())));
            // the opened row: one figure per line
            var lines = new ArrayList<String>();
            lines.add(Texts.PerformanceColCurrency + ": " + text(money(item.currencyPart())));
            lines.add(Texts.PerformanceColDividends + ": " + text(money(perf.income().map(i -> i.dividends()))));
            lines.add(Texts.PerformanceColCosts + ": "
                            + text(money(perf.expenses().map(x -> x.costs().negate()))));
            if (withBenchmark)
            {
                lines.add(Texts.PerformanceDetailBenchmark + ": "
                                + text(pct(ib.flatMap(InstrumentBenchmark::benchmarkReturn))));
                var money = ib.flatMap(InstrumentBenchmark::moneyExcess);
                lines.add(Texts.PerformanceColMoneyExcess + ": " + text(money(money))
                                + (money.isPresent() && ib.get().partial() ? " (" + Texts.PerformanceMarkPartial + ")" : ""));
            }
            (isSold ? sold : held).add(new Row("", cells, String.join("\n", lines)));
        }
        var fixed = new ArrayList<Row>();
        fixed.add(new Row("", fixedCells(Texts.PerformanceCashAndOther, Optional.empty(), Optional.empty(),
                        result.cashAndOther(), withBenchmark)));
        fixed.add(new Row("total", fixedCells(Texts.PerformanceTotal, result.performance().ttwror(),
                        benchmark.flatMap(PeriodBenchmark::excess), result.performanceChange(), withBenchmark)));
        // the contribution has a bar on both sides of one zero line, on one scale for held and sold rows
        var all = new ArrayList<Row>(held);
        all.addAll(sold);
        var barred = withBars(all, contributionCol, null);
        return new Table("instruments", Texts.PerformanceInstrumentsTitle, Texts.PerformanceInstrumentsHint,
                        unit(input.reportingCurrency()), "", cols, barred.subList(0, held.size()), fixed,
                        contributionCol, "desc", true, barred.subList(held.size(), barred.size()));
    }

    private static String text(Cell cell)
    {
        return cell.text();
    }

    /** The "Cash and other" and total rows: name, return, excess, contribution, then empty cells. */
    private static List<Cell> fixedCells(String name, Optional<BigDecimal> ttwror, Optional<BigDecimal> excess,
                    BigDecimal contribution, boolean withBenchmark)
    {
        var cells = new ArrayList<Cell>();
        cells.add(Cell.text(name));
        cells.add(ttwror.isPresent() ? pct(ttwror) : Cell.none());
        if (withBenchmark)
            cells.add(excess.isPresent() ? pts(excess) : Cell.none());
        cells.add(money(contribution));
        cells.add(Cell.none());
        cells.add(Cell.none());
        return cells;
    }

    private static List<InstrumentResult> ranked(PeriodResult result)
    {
        return result.instruments().stream().filter(i -> !i.shortHolding()).toList();
    }

    /** The values of the first ranking, so the lead card names the same instruments as the table below it. */
    static Drivers drivers(PeriodResult result, Optional<PeriodBenchmark> benchmark)
    {
        Function<InstrumentResult, Optional<BigDecimal>> value;
        if (benchmark.isPresent())
        {
            var byUuid = new LinkedHashMap<String, InstrumentBenchmark>();
            benchmark.get().instruments().forEach(i -> byUuid.put(i.uuid(), i));
            value = i -> Optional.ofNullable(byUuid.get(i.uuid())).flatMap(InstrumentBenchmark::moneyExcess);
        }
        else
            value = i -> Optional.of(i.contribution());
        var items = ranked(result);
        var drags = items.stream().filter(i -> value.apply(i).map(v -> v.signum() < 0).orElse(false))
                        .sorted(Comparator.comparing((InstrumentResult i) -> value.apply(i).orElseThrow()))
                        .limit(DRIVERS).map(i -> new Driver(i.performance().name(), value.apply(i).orElseThrow())).toList();
        var lifts = items.stream().filter(i -> value.apply(i).map(v -> v.signum() > 0).orElse(false))
                        .sorted(Comparator.comparing((InstrumentResult i) -> value.apply(i).orElseThrow()).reversed())
                        .limit(DRIVERS).map(i -> new Driver(i.performance().name(), value.apply(i).orElseThrow())).toList();
        return new Drivers(benchmark.isPresent(), drags, lifts);
    }

    private Table contributors(PeriodResult result)
    {
        return ranking("contributors", Texts.PerformanceContributorsTitle, Texts.PerformanceContributorsHint,
                        Texts.PerformanceContributorsNone, Texts.PerformanceColContribution, ranked(result),
                        i -> Optional.of(i.contribution()));
    }

    private Table excessRanking(PeriodResult result, PeriodBenchmark benchmark)
    {
        var byUuid = new LinkedHashMap<String, InstrumentBenchmark>();
        benchmark.instruments().forEach(i -> byUuid.put(i.uuid(), i));
        return ranking("excess", Texts.PerformanceExcessTitle, Texts.PerformanceExcessHint,
                        Texts.PerformanceExcessNone, Texts.PerformanceColMoneyExcess, ranked(result),
                        i -> Optional.ofNullable(byUuid.get(i.uuid()))
                                        .flatMap(InstrumentBenchmark::moneyExcess));
    }

    /**
     * The five largest positive and the five largest negative values as one list, largest first, with bars on both
     * sides of one zero line and one scale (spec "Overview charts").
     */
    private Table ranking(String id, String title, String hint, String empty, String column,
                    List<InstrumentResult> items, Function<InstrumentResult, Optional<BigDecimal>> value)
    {
        var positive = items.stream().filter(i -> value.apply(i).map(v -> v.signum() > 0).orElse(false))
                        .sorted(Comparator.comparing((InstrumentResult i) -> value.apply(i).orElseThrow()).reversed())
                        .limit(RANKED).toList();
        var negative = items.stream().filter(i -> value.apply(i).map(v -> v.signum() < 0).orElse(false))
                        .sorted(Comparator.comparing((InstrumentResult i) -> value.apply(i).orElseThrow()))
                        .limit(RANKED).toList();
        var shown = new ArrayList<InstrumentResult>(positive);
        shown.addAll(negative.reversed());
        var rows = new ArrayList<Row>();
        for (var item : shown)
        {
            var v = value.apply(item).orElseThrow();
            rows.add(new Row("", List.of(Cell.text(item.performance().name()),
                            new Cell(amount(v, true), v.toPlainString(), List.of()))));
        }
        return new Table(id, title, hint, unit(input.reportingCurrency()), empty,
                        List.of(new Col(Texts.PerformanceColInstrument, Fit.NAME, false),
                                        Col.signed(column, Fit.BAR_AMOUNT, false)),
                        withBars(rows, 1, null), List.of(), -1, "", false);
    }

    /**
     * The money excess of the instruments of one kind, summed: complete when every instrument of the kind has one over
     * its whole holding.
     */
    public record KindExcess(InstrumentKind kind, BigDecimal moneyExcess, boolean complete)
    {
    }

    /** The money excess of each kind the period holds, in the order of the kinds table; empty without a benchmark. */
    static List<KindExcess> kindExcesses(PeriodResult result, Optional<PeriodBenchmark> benchmark)
    {
        if (benchmark.isEmpty())
            return List.of();
        var byUuid = new LinkedHashMap<String, InstrumentBenchmark>();
        benchmark.get().instruments().forEach(i -> byUuid.put(i.uuid(), i));
        return result.kinds().stream().filter(total -> total.instruments() != 0)
                        .map(total -> kindExcess(result, total.kind(), byUuid)).toList();
    }

    private static KindExcess kindExcess(PeriodResult result, InstrumentKind kind, Map<String, InstrumentBenchmark> byUuid)
    {
        var sum = BigDecimal.ZERO;
        var complete = true;
        for (var item : result.instruments())
        {
            if (item.kind() != kind)
                continue;
            var ib = Optional.ofNullable(byUuid.get(item.uuid()));
            var excess = ib.flatMap(InstrumentBenchmark::moneyExcess);
            if (excess.isPresent())
                sum = sum.add(excess.get());
            if (excess.isEmpty() || ib.get().partial())
                complete = false;
        }
        return new KindExcess(kind, sum, complete);
    }

    private Table kinds(PeriodResult result, Optional<PeriodBenchmark> benchmark)
    {
        var withBenchmark = benchmark.isPresent();
        var byUuid = new LinkedHashMap<String, InstrumentBenchmark>();
        benchmark.ifPresent(b -> b.instruments().forEach(i -> byUuid.put(i.uuid(), i)));
        var cols = new ArrayList<Col>(List.of(new Col(Texts.PerformanceColKind, Fit.NAME, false),
                        new Col(Texts.PerformanceColCount, Fit.COUNT, false),
                        Col.signed(Texts.PerformanceColContribution, Fit.BAR_AMOUNT, false),
                        new Col(Texts.PerformanceColCurrency, Fit.AMOUNT, false)));
        if (withBenchmark)
            cols.add(Col.signed(Texts.PerformanceColMoneyExcess, Fit.AMOUNT_MARKED, false));
        var rows = new ArrayList<Row>();
        for (var total : result.kinds())
        {
            if (total.instruments() == 0)
                continue;
            var cells = new ArrayList<Cell>();
            cells.add(Cell.text(kindLabel(total.kind())));
            cells.add(Cell.text(String.valueOf(total.instruments())));
            cells.add(new Cell(amount(total.contribution(), true), total.contribution().toPlainString(), List.of()));
            cells.add(Cell.text(amount(total.currencyPart(), true)));
            if (withBenchmark)
            {
                var excess = kindExcess(result, total.kind(), byUuid);
                cells.add(new Cell(amount(excess.moneyExcess(), true), null,
                                excess.complete() ? List.of() : List.of(Texts.PerformanceMarkPartial)));
            }
            rows.add(new Row("", cells));
        }
        var fixed = new ArrayList<Row>();
        fixed.add(new Row("", kindTail(Texts.PerformanceCashAndOther, result.cashAndOther(), cols.size())));
        fixed.add(new Row("total", kindTail(Texts.PerformanceTotal, result.performanceChange(), cols.size())));
        return new Table("kinds", Texts.PerformanceKindsTitle, Texts.PerformanceKindsHint,
                        unit(input.reportingCurrency()), "", cols, withBars(rows, 2, null), fixed, -1, "", false);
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
        var cols = List.of(new Col(Texts.PerformanceColInstrument, Fit.NAME, true),
                        new Col(Texts.PerformanceColPurchased, Fit.DATE, true),
                        new Col(Texts.PerformanceColEntry, Fit.AMOUNT, true),
                        new Col(Texts.PerformanceColCurrentValue, Fit.AMOUNT, true),
                        new Col(Texts.PerformanceColReturn, Fit.PERCENT, true),
                        new Col(Texts.PerformanceColBenchmarkSince, Fit.PERCENT, true),
                        Col.signed(Texts.PerformanceColDifference, Fit.AMOUNT, true));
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
                        unit(input.reportingCurrency()), Texts.PerformanceLotsNone, cols, rows, List.of(), 6, "asc", true);
    }

    // ---- HTML

    /**
     * The class that gives a figure the colour of its sign (guide "Meaning markers"): " up" or " down", empty for
     * zero.
     */
    static String dir(int sign)
    {
        return sign > 0 ? " up" : sign < 0 ? " down" : "";
    }

    /**
     * A formatted figure in the colour of its sign, read from its first character: "+" up, a minus down, anything
     * else plain (guide "Meaning markers"). The script's {@code sig} does the same.
     */
    static String signed(String text)
    {
        if (text.startsWith("+"))
            return "<span class=\"up\">" + e(text) + "</span>";
        if (text.startsWith("\u2212") || text.startsWith("-"))
            return "<span class=\"down\">" + e(text) + "</span>";
        return e(text);
    }

    private static String e(String text)
    {
        return Html.escape(text);
    }

    /** The view: heading, the period toolbar, every period as a stacked variant, the open lots and the data status. */
    String html()
    {
        var out = new StringBuilder(256 * 1024);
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
        // the period tabs are the toolbar of the view (design D9)
        var unavailable = periodTabs(out, "perf", "perf-panel");
        if (!unavailable.isEmpty())
            out.append("<p class=\"view-notice\">").append(e(String.join(" ", unavailable))).append("</p>\n");
        // key figures and instrument table: every available period is rendered; the panel keeps the height of the
        // tallest variant (design D3, D4)
        out.append("<div id=\"perf-panel\" class=\"stack\" role=\"tabpanel\" aria-labelledby=\"perf-tab-")
                        .append(defaultKind.name()).append("\">");
        // only the default period is markup; the script builds the others from perf-data (design D2)
        for (var panel : panels)
        {
            var isDefault = panel.kind() == defaultKind;
            out.append("<div class=\"variant").append(isDefault ? " current" : "").append("\" data-period=\"")
                            .append(panel.kind().name()).append(isDefault ? "\">" : "\" data-lazy=\"perf\">");
            if (isDefault)
                panelHtml(out, panel);
            out.append("</div>");
        }
        out.append("</div>\n");
        subTabs(out);
        out.append(periodData());
        status(out);
    }

    /**
     * The period tabs as the toolbar of a view: {@code perf} in the Performance view, {@code ov} in the Overview (change
     * more-periods, design D4); both lists change one selection. Returns the reasons of the periods not available.
     */
    List<String> periodTabs(StringBuilder out, String prefix, String controls)
    {
        out.append("<div class=\"toolbar needs-js\"><div class=\"tabs\" id=\"").append(prefix)
                        .append("-tabs\" role=\"tablist\" aria-label=\"Period\">");
        var unavailable = new ArrayList<String>();
        for (var period : input.periods())
        {
            var available = panels.stream().anyMatch(p -> p.kind() == period.kind());
            var selected = available && period.kind() == defaultKind;
            var reason = MessageFormat.format(Texts.PerformancePeriodUnavailable, LABELS.get(period.kind()));
            out.append("<button type=\"button\" role=\"tab\" id=\"").append(prefix).append("-tab-")
                            .append(period.kind().name()).append("\" data-period=\"").append(period.kind().name())
                            .append("\" aria-controls=\"").append(controls).append("\"")
                            .append(" aria-selected=\"").append(selected).append("\" tabindex=\"")
                            .append(selected ? "0" : "-1").append("\"");
            if (!available)
            {
                out.append(" disabled title=\"").append(e(reason)).append("\"");
                unavailable.add(reason);
            }
            out.append(">").append(e(LABELS.get(period.kind()))).append("</button>");
        }
        out.append("</div></div>\n");
        return unavailable;
    }

    /** The sub-tabs: value bridge, kinds and, with a benchmark, the open lots. One is shown, whatever the period. */
    private void subTabs(StringBuilder out)
    {
        var subs = new ArrayList<String[]>();
        subs.add(new String[] { SUB_BRIDGE, Texts.PerformanceSubBridge });
        subs.add(new String[] { SUB_KINDS, Texts.PerformanceSubKinds });
        lots.ifPresent(t -> subs.add(new String[] { SUB_LOTS, Texts.PerformanceSubLots }));
        out.append("<div class=\"tabs needs-js\" id=\"perf-subtabs\" role=\"tablist\" aria-label=\"Detail\">");
        for (int i = 0; i < subs.size(); i++)
            out.append("<button type=\"button\" role=\"tab\" id=\"perf-sub-").append(subs.get(i)[0])
                            .append("\" data-sub=\"").append(subs.get(i)[0])
                            .append("\" aria-controls=\"perf-subpanel\" aria-selected=\"").append(i == 0)
                            .append("\" tabindex=\"").append(i == 0 ? "0" : "-1").append("\">")
                            .append(e(subs.get(i)[1])).append("</button>");
        out.append("</div>\n<div id=\"perf-subpanel\" class=\"stack\" role=\"tabpanel\" aria-labelledby=\"perf-sub-")
                        .append(SUB_BRIDGE).append("\">");
        // without scripts the variants of the default period and the open lots follow each other
        for (var panel : panels)
            subVariant(out, SUB_BRIDGE, panel, panel.bridge());
        for (var panel : panels)
            subVariant(out, SUB_KINDS, panel, panel.kinds());
        lots.ifPresent(t -> {
            out.append("<div class=\"variant current\" data-sub=\"").append(SUB_LOTS).append("\">");
            tableHtml(out, t, "");
            out.append("</div>");
        });
        out.append("</div>\n");
    }

    private void subVariant(StringBuilder out, String sub, Panel panel, Table table)
    {
        var isDefault = panel.kind() == defaultKind;
        out.append("<div class=\"variant").append(isDefault ? " current" : "").append("\" data-sub=\"").append(sub)
                        .append("\" data-period=\"").append(panel.kind().name())
                        .append(isDefault ? "\">" : "\" data-lazy=\"" + sub + "\">");
        if (isDefault)
            tableHtml(out, table, panel.kind().name() + "-");
        out.append("</div>");
    }

    private static void panelHtml(StringBuilder out, Panel panel)
    {
        panelHead(out, panel);
        tableHtml(out, panel.instruments(), panel.kind().name() + "-");
    }

    /** The period heading, its key figures and its notice. */
    private static void panelHead(StringBuilder out, Panel panel)
    {
        out.append("<h3 class=\"perf-period\">").append(e(panel.label())).append("<span class=\"perf-range\">")
                        .append(e(panel.range())).append("</span></h3>");
        out.append("<div class=\"summary perf-summary\"><dl>");
        for (var item : panel.items())
            out.append(item.value().equals(Texts.PerformanceNotAvailable) ? "<div class=\"na\"><dt>" : "<div><dt>")
                            .append(e(item.label())).append("</dt><dd><span>").append(item.signed() ? signedFigure(item.value()) : figure(item.value()))
                            .append("</span>").append(item.hint().isEmpty() ? "" : PageWriter.hint(item.hint()))
                            .append(item.note().isEmpty() ? "" : "<small>" + e(item.note()) + "</small>")
                            .append("</dd></div>");
        out.append("</dl></div>");
        // the benchmark figures open later than the own figures above (change lead-card-comparison-start)
        if (panel.compareRange().isPresent())
            out.append("<p class=\"view-notice\">").append(e(comparisonReason(panel))).append("</p>");
        if (!panel.notice().isEmpty())
            out.append("<p class=\"view-notice\">").append(e(panel.notice())).append("</p>");
    }

    /** Why the comparison since the first trade opens after it, in plain words; names gold when it is compared. */
    static String comparisonReason(Panel panel)
    {
        return panel.compare().gold().isPresent() ? Texts.PerformanceComparisonStartsLaterGold
                        : Texts.PerformanceComparisonStartsLater;
    }

    /**
     * The periods other than the default as data for the script (design D2): per period the finished head, the
     * instrument table as data, and the bridge and kinds tables as finished markup.
     */
    private String periodData()
    {
        var data = new JsonObject();
        for (var panel : panels)
        {
            if (panel.kind() == defaultKind)
                continue;
            var kind = panel.kind().name();
            var d = new JsonObject();
            var head = new StringBuilder();
            panelHead(head, panel);
            d.addProperty("head", Guide.markTerms(head.toString()));
            d.add("table", tableData(panel.instruments(), kind + "-"));
            var bridge = new StringBuilder();
            tableHtml(bridge, panel.bridge(), kind + "-");
            d.addProperty("bridge", Guide.markTerms(bridge.toString()));
            var kinds = new StringBuilder();
            tableHtml(kinds, panel.kinds(), kind + "-");
            d.addProperty("kinds", Guide.markTerms(kinds.toString()));
            data.add(kind, d);
        }
        return "<script type=\"application/json\" id=\"perf-data\">" + Html.scriptJson(data.toString()) + "</script>\n";
    }

    /**
     * The minimum width of a table: its columns at their fixed widths and the name columns at a minimum. A table
     * that is narrower than this scrolls sideways instead of squeezing the name.
     */
    private static String minWidth(Table t)
    {
        var parts = new ArrayList<String>();
        for (var col : t.cols())
            parts.add("var(" + col.fit().width + ")");
        return "calc(" + String.join(" + ", parts) + ")";
    }

    private static void tableHtml(StringBuilder out, Table t, String idPrefix)
    {
        tableHtml(out, t, idPrefix, "");
    }

    /** A figure as HTML; the unit "pp" carries its full name as a title. */
    /** A figure in the colour of its sign, read from its first character; see {@link #signed}. */
    static String signedFigure(String value)
    {
        // an amount starts with its currency code: the sign follows it
        var number = value.matches("[A-Z]{3} .*") ? value.substring(4) : value;
        var c = number.isEmpty() ? ' ' : number.charAt(0);
        var cls = c == '+' ? "up" : c == '\u2212' || c == '-' ? "down" : "";
        return cls.isEmpty() ? figure(value) : "<span class=\"" + cls + "\">" + figure(value) + "</span>";
    }

    /** A row of costs, fees or taxes in a column of signed figures: its figures stay plain (guide "Meaning markers"). */
    static boolean costRow(Row row)
    {
        return (" " + row.cls() + " ").contains(" cost ");
    }

    static String figure(String value)
    {
        return value.endsWith(" pp") ? e(value.substring(0, value.length() - 3)) + " " + PP : e(value);
    }

    /** The percentage point unit with its full name. */
    static final String PP = "<abbr title=\"" + Texts.PercentagePoints + "\">pp</abbr>";

    /** A link to a view at the end of a heading line, named after the view. */
    static String viewLink(String view)
    {
        return "<a class=\"to-view\" href=\"#" + view + "\" data-view=\"" + view + "\">" + e(Views.heading(view)) + "</a>";
    }

    /** As above; with a view the heading line ends with a link to it. */
    static void tableHtml(StringBuilder out, Table t, String idPrefix, String view)
    {
        if (!tableHead(out, t, idPrefix, view))
            return;
        tableBody(out, t);
    }

    /**
     * The block of a table up to and with its header row; false when the table is empty and its message closed the
     * block instead.
     */
    private static boolean tableHead(StringBuilder out, Table t, String idPrefix, String view)
    {
        // the heading is text; the link to its view is a control of its own at the end of the heading line
        out.append("<div class=\"perf-block\" id=\"perf-").append(idPrefix).append(t.id()).append("\" data-guide=\"")
                        .append(t.id()).append("\"><h3>")
                        .append(e(t.title())).append(t.hint().isEmpty() ? "" : PageWriter.hint(t.hint()))
                        .append(view.isEmpty() ? "" : viewLink(view)).append("</h3>");
        if (t.rows().isEmpty() && t.fixed().isEmpty() && !t.empty().isEmpty())
        {
            out.append("<p class=\"empty\">").append(e(t.empty())).append("</p></div>");
            return false;
        }
        for (var sentence : t.lead())
            out.append("<p>").append(e(sentence)).append("</p>");
        if (!t.unit().isEmpty())
            out.append("<p class=\"table-unit\">").append(e(t.unit())).append("</p>");
        out.append("<div class=\"perf-scroll\"><table class=\"perf\" data-id=\"").append(t.id())
                        .append("\" style=\"min-width:").append(minWidth(t)).append("\"><thead><tr>");
        for (int i = 0; i < t.cols().size(); i++)
        {
            var col = t.cols().get(i);
            out.append("<th class=\"").append(col.classes()).append("\" title=\"").append(e(col.label())).append("\"");
            if (col.sortable())
            {
                // the number is the column's place among the data columns, so it does not depend on the chip column
                out.append(" data-sort=\"").append(i).append("\" tabindex=\"0\"");
                if (i == t.sortCol())
                    out.append(" data-dir=\"").append(t.sortDir()).append("\" aria-sort=\"")
                                    .append(t.sortDir().equals("asc") ? "ascending" : "descending").append("\"");
            }
            out.append(">").append(e(col.label())).append("</th>");
        }
        out.append("</tr></thead>");
        return true;
    }

    /** The bodies of a table and the end of its block; the script's {@code Lens.perfTable} writes the same. */
    private static void tableBody(StringBuilder out, Table t)
    {
        out.append("<tbody>");
        rowsHtml(out, t, t.rows());
        out.append("</tbody>");
        // sold instruments: a group of their own, sorted within it (design D7)
        if (!t.sold().isEmpty())
        {
            out.append("<tbody class=\"sold\"><tr class=\"group\"><td colspan=\"").append(t.cols().size())
                            .append("\">").append(e(Texts.PerformanceSoldGroup)).append("</td></tr>");
            rowsHtml(out, t, t.sold());
            out.append("</tbody>");
        }
        if (!t.fixed().isEmpty())
        {
            out.append("<tbody class=\"fixed\">");
            rowsHtml(out, t, t.fixed());
            out.append("</tbody>");
        }
        out.append("</table></div></div>");
    }

    /**
     * A table as data for the script, which writes the same markup as {@link #tableBody} (change more-periods,
     * design D2): the finished head, the column classes and every cell as text, sort key, markers, chip and bar.
     */
    static JsonObject tableData(Table t, String idPrefix)
    {
        var out = new JsonObject();
        var head = new StringBuilder();
        if (!tableHead(head, t, idPrefix, ""))
        {
            out.addProperty("html", Guide.markTerms(head.toString()));
            return out;
        }
        // the guide's term marks also apply to the periods the script builds later
        out.addProperty("head", Guide.markTerms(head.toString()));
        var cols = new JsonArray();
        for (var col : t.cols())
        {
            var c = new JsonArray();
            c.add(col.classes());
            c.add(col.sortable());
            c.add(col.fit() == Fit.NAME);
            cols.add(c);
        }
        out.add("cols", cols);
        out.addProperty("chips", t.chips());
        out.add("rows", rowsData(t, t.rows()));
        out.add("sold", rowsData(t, t.sold()));
        out.addProperty("soldLabel", Texts.PerformanceSoldGroup);
        out.add("fixed", rowsData(t, t.fixed()));
        return out;
    }

    private static JsonArray rowsData(Table t, List<Row> rows)
    {
        var out = new JsonArray();
        for (var row : rows)
        {
            var r = new JsonArray();
            r.add(row.cls());
            r.add(row.detail());
            var cells = new JsonArray();
            for (var cell : row.cells())
            {
                var c = new JsonArray();
                c.add(cell.text());
                c.add(cell.sort());
                var marks = new JsonArray();
                cell.marks().forEach(marks::add);
                c.add(marks);
                c.add(t.chips() ? ReviewSection.countChip(cell.chips()) : "");
                c.add(cell.bar());
                cells.add(c);
            }
            r.add(cells);
            out.add(r);
        }
        return out;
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
                out.append("<td class=\"").append(col.classes()).append(cell.bar() == null ? "\"" : " bar\" style=\""
                                + cell.bar() + "\"");
                if (col.sortable() && cell.sort() != null)
                    out.append(" data-v=\"").append(e(cell.sort())).append("\"");
                if (col.fit() == Fit.NAME)
                    out.append(" title=\"").append(e(cell.text())).append("\"");
                out.append(">");
                if (col.fit() == Fit.NAME && (!cell.marks().isEmpty() || t.chips() || row.detail() != null))
                {
                    // the count chip and the markers float at the end of the cell and the name truncates before
                    // them, without a wrapper element; floated right, they come in reverse order
                    if (t.chips())
                        out.append(ReviewSection.countChip(cell.chips()));
                    for (var mark : cell.marks().reversed())
                        out.append("<span class=\"mark\">").append(e(mark)).append("</span>");
                    // a row with details opens in place; its name is the control (spec "Disclosure control")
                    out.append(row.detail() == null ? e(cell.text())
                                    : "<details><summary>" + e(cell.text()) + "</summary></details>");
                }
                else
                {
                    out.append(col.meaning() && !costRow(row) ? signed(cell.text()) : e(cell.text()));
                    for (var mark : cell.marks())
                        out.append("<span class=\"mark\">").append(e(mark)).append("</span>");
                }
                out.append("</td>");
            }
            out.append("</tr>");
            if (row.detail() != null)
                out.append("<tr class=\"detail\"><td class=\"dtext\" colspan=\"").append(t.cols().size()).append("\">")
                                .append(e(row.detail())).append("</td></tr>");
        }
    }

    private void status(StringBuilder out)
    {
        var parts = new ArrayList<String>();
        var closing = input.periods().stream().map(Period::closing).findFirst();
        input.valuationDate().or(() -> closing).ifPresent(d -> parts.add(MessageFormat.format(Texts.PerformanceStatusValuation,
                        Values.Date.format(d))));
        // the periods close before the valuation date on the newest price day of the yardsticks (change comparison-date)
        input.comparedUpTo().ifPresent(d -> parts.add(MessageFormat.format(Texts.PerformanceStatusCompared, Values.Date.format(d))));
        parts.add(Texts.PerformanceStatusCostBasis);
        input.benchmarkLastPriceDate().ifPresent(d -> parts.add(MessageFormat
                        .format(Texts.PerformanceStatusLastPrice, Values.Date.format(d))));
        parts.add(MessageFormat.format(Texts.PerformanceStatusWarnings, input.tradeWarnings()));
        out.append("<div class=\"status perf-status\"><div class=\"status-line\">").append(e(String.join(" · ", parts)));
        if (!input.benchmarks().isEmpty())
            out.append(PageWriter.hint(Texts.PerformanceBenchmarkCaveat));
        out.append("</div>");
        if (input.tradeWarnings() > 0)
            out.append("<p class=\"status-warning\">")
                            .append(e(MessageFormat.format(Texts.PerformanceWarningRows, input.tradeWarnings())))
                            .append("</p>");
        out.append("</div>\n");
    }

    /** The period the page opens with. */
    Kind defaultPeriod()
    {
        return defaultKind;
    }

    PerformanceInput input()
    {
        return input;
    }

    /** The panels, one per available period. */
    /** The change in value of the value bridge: the performance-driven change and net deposits, each in cents. */
    static BigDecimal valueChange(PeriodResult result)
    {
        return result.performanceChange().setScale(2, RoundingMode.HALF_UP)
                        .add(result.performance().breakdown().netDeposits().setScale(2, RoundingMode.HALF_UP));
    }

    List<Panel> panels()
    {
        return List.copyOf(panels);
    }
}
