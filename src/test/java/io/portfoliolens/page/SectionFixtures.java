package io.portfoliolens.page;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalDouble;

import io.portfoliolens.core.BenchmarkComparison.BeforeTax;
import io.portfoliolens.core.BenchmarkComparison.InstrumentBenchmark;
import io.portfoliolens.core.BenchmarkComparison.OpenLotBenchmark;
import io.portfoliolens.core.BenchmarkComparison.PeriodBenchmark;
import io.portfoliolens.core.BenchmarkComparison.TaxItem;
import io.portfoliolens.core.BenchmarkComparison.TaxStep;
import io.portfoliolens.core.BenchmarkState;
import io.portfoliolens.core.BetScoreboard;
import io.portfoliolens.core.CompanyAttributes;
import io.portfoliolens.core.CompanyAttributes.Attribute;
import io.portfoliolens.core.CompanyAttributes.Source;
import io.portfoliolens.core.CompanyEnrichmentService.Progress;
import io.portfoliolens.core.CompanyEnrichmentService.Snapshot;
import io.portfoliolens.core.InstrumentEvidence.AssetType;
import io.portfoliolens.core.InstrumentEvidence.Identifier;
import io.portfoliolens.core.InstrumentKind;
import io.portfoliolens.core.MonthlyReturns;
import io.portfoliolens.core.MonthlyReturns.GrowthPoint;
import io.portfoliolens.core.PerformanceAnalysis.HoldingWindow;
import io.portfoliolens.core.PerformanceAnalysis.InstrumentResult;
import io.portfoliolens.core.PerformanceAnalysis.KindTotal;
import io.portfoliolens.core.PerformanceAnalysis.LotExclusion;
import io.portfoliolens.core.PerformanceAnalysis.LotWindow;
import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;
import io.portfoliolens.core.PerformancePeriods;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.core.ReviewSignals;
import io.portfoliolens.core.ReviewSignals.CompanySubject;
import io.portfoliolens.core.ReviewSignals.FundPairSubject;
import io.portfoliolens.core.ReviewSignals.InstrumentSubject;
import io.portfoliolens.core.ReviewSignals.KindResult;
import io.portfoliolens.core.ReviewSignals.LeftOut;
import io.portfoliolens.core.ReviewSignals.LotSubject;
import io.portfoliolens.core.ReviewSignals.Measure;
import io.portfoliolens.core.ReviewSignals.Metric;
import io.portfoliolens.core.ReviewSignals.NotEvaluated;
import io.portfoliolens.core.ReviewSignals.Signal;
import io.portfoliolens.core.ReviewSignals.Subject;
import io.portfoliolens.core.ReviewSignals.Window;
import io.portfoliolens.core.RiskBudget;
import io.portfoliolens.core.SignalKind;
import io.portfoliolens.core.StrategyCheck;
import io.portfoliolens.core.Stretches;
import io.portfoliolens.core.TaxRate;
import io.portfoliolens.core.TradeMirror.Exclusion;
import io.portfoliolens.page.LookThroughGrouping.Grouping;
import io.portfoliolens.page.LookThroughViewPresenter.CompanyRow;
import io.portfoliolens.page.PerformanceInput.Gold;
import io.portfoliolens.page.PerformanceInput.Growth;
import io.portfoliolens.page.PerformanceInput.PeriodStretches;
import io.portfoliolens.page.PerformanceInput.Stretch;
import io.portfoliolens.source.PpModel.InstrumentExpenses;
import io.portfoliolens.source.PpModel.InstrumentGains;
import io.portfoliolens.source.PpModel.InstrumentIncome;
import io.portfoliolens.source.PpModel.InstrumentMoneyWeighted;
import io.portfoliolens.source.PpModel.InstrumentPerformance;
import io.portfoliolens.source.PpModel.InstrumentRisk;
import io.portfoliolens.source.PpModel.InstrumentTimeWeighted;
import io.portfoliolens.source.PpModel.InstrumentValuation;
import io.portfoliolens.source.PpModel.Performance;
import io.portfoliolens.source.PpModel.PerformanceBreakdown;
import io.portfoliolens.source.PpModel.Trade;

/**
 * Synthetic inputs of the four sections of the classic page for the vectors of the TypeScript port (change
 * port-job-to-typescript, phase 6b). The data is literal; {@code job/test/support/section_fixtures.ts} holds the same
 * values. Every case renders the four sections and the vectors hold the digest of each HTML text.
 */
@SuppressWarnings("nls")
final class SectionFixtures
{
    static final String OPENING = "2020-01-01";
    static final String CLOSING = "2026-01-15";
    static final String QUALITY_LINE = "<a class=\"chip quality-line\" href=\"#quality\" data-view=\"quality\"><span>Quality</span></a>";

    private SectionFixtures()
    {
    }

    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static LocalDate day(String value)
    {
        return LocalDate.parse(value);
    }

    private static Optional<BigDecimal> od(String value)
    {
        return Optional.of(d(value));
    }

    static Period periodOf(PerformancePeriods.Kind kind, boolean available)
    {
        return new Period(kind, day(OPENING), day(CLOSING), available);
    }

    static Period periodOf(PerformancePeriods.Kind kind)
    {
        return periodOf(kind, true);
    }

    static Period periodOn(PerformancePeriods.Kind kind, String opening, boolean available)
    {
        return new Period(kind, day(opening), day(CLOSING), available);
    }

    static PeriodResult resultOf(Period period, List<InstrumentResult> instruments, List<KindTotal> kinds)
    {
        return resultOf(period, instruments, kinds, "0", "0");
    }

    static PeriodResult resultOf(Period period, List<InstrumentResult> instruments, List<KindTotal> kinds,
                    String change, String cash)
    {
        var zero = BigDecimal.ZERO;
        var performance = new Performance(period.opening(), period.closing(), "EUR", od("0.08"), od("0.07"),
                        new PerformanceBreakdown(d("50000"), zero, zero, zero, zero, zero, zero, zero, d("50000")));
        return new PeriodResult(period, performance, instruments, d(change), d(cash), kinds);
    }

    static PeriodResult resultOf(Period period)
    {
        return resultOf(period, List.of(), List.of());
    }

    static BeforeTax beforeTax()
    {
        return new BeforeTax(d("4000"), d("4500"), d("50000"), d("1"), d("1"), d("100"), d("300"),
                        List.of(new TaxItem(d("100"), d("200"), d("100"))), Map.of());
    }

    static PeriodBenchmark comparison(Period period)
    {
        return comparison(period, beforeTax(), List.of());
    }

    static PeriodBenchmark comparison(Period period, BeforeTax before, List<InstrumentBenchmark> instruments)
    {
        return new PeriodBenchmark(period, od("0.08"), od("0.09"), od("-0.01"), instruments, Optional.of(before),
                        od("0.08"));
    }

    static PerformanceInput okInput(String variant)
    {
        var since = periodOf(PerformancePeriods.Kind.SINCE_FIRST_TRADE);
        var year = periodOf(PerformancePeriods.Kind.ONE_YEAR);
        return new PerformanceInput(PerformanceInput.State.OK, Optional.empty(), "EUR", List.of(since, year),
                        List.of(resultOf(since), resultOf(year)), BenchmarkState.OK, Optional.of(day(CLOSING)),
                        List.of(comparison(since)), List.of(), 0, Optional.of("IE00SYNTH0001"), Optional.empty(),
                        Optional.empty());
    }

    private static PerformanceInput without(PerformanceInput.State state, Optional<String> failure,
                    BenchmarkState benchmarkState)
    {
        return PerformanceInput.without(state, failure, "EUR", benchmarkState, Optional.of(day(CLOSING)),
                        Optional.of("IE00SYNTH0001"), Optional.empty());
    }

    // ---- instruments

    static InstrumentResult instrument(String uuid, String name, InstrumentKind kind, String contribution, String start,
                    String end, boolean shortHolding, boolean incomplete, boolean detailed, boolean soldOut)
    {
        var performance = new InstrumentPerformance(uuid, name, "EUR",
                        Optional.of(new InstrumentValuation(soldOut ? d("0") : d("11"), d("1000.50"), soldOut ? d("0") : d("1200"),
                                        d("900"))),
                        Optional.of(new InstrumentGains(d("10"), d("0"), d("300"), d("-1.5"))),
                        Optional.of(new InstrumentIncome(d("12.25"), 2, Optional.of(day("2025-12-01")))),
                        Optional.of(new InstrumentExpenses(d("1.5"), d("2.5"))),
                        Optional.of(new InstrumentMoneyWeighted(od("0.0712"))),
                        Optional.of(new InstrumentTimeWeighted(od("0.08"), Optional.empty())),
                        Optional.of(new InstrumentRisk(od("0.12"), Optional.empty(), od("-0.2"), 40)));
        var lots = new ArrayList<LotWindow>();
        var trades = new ArrayList<Trade>();
        if (detailed)
        {
            lots.add(new LotWindow(uuid, day(start), day(end), true, true, d("11"), od("840"), Optional.empty()));
            lots.add(new LotWindow(uuid, day("2025-06-06"), day(end), false, false, d("1.5"), Optional.empty(),
                            Optional.of(LotExclusion.NO_ENTRY_VALUE)));
            trades.add(new Trade("open", "long", uuid, name, LocalDateTime.parse(start + "T00:00"), Optional.empty(),
                            d("11"), od("840"), od("831.6"), od("-8.4"), od("-0.01"), 1232));
            trades.add(new Trade("closed", "short", uuid, name, LocalDateTime.parse("2024-01-02T09:30:15"),
                            Optional.of(LocalDateTime.parse("2024-02-03T10:00:00.5")), d("2"), Optional.empty(),
                            Optional.empty(), Optional.empty(), Optional.empty(), 32));
        }
        return new InstrumentResult(performance, kind, d(contribution), d("-1.5"), od("0.0000001"),
                        Optional.of(new HoldingWindow(day(start), day(end))), shortHolding, incomplete, lots, trades);
    }

    static InstrumentResult richInstrument()
    {
        return instrument("00000000-0000-4000-8000-000000000001", "Synthetic fund", InstrumentKind.FUND, "300.7",
                        "2023-03-06", CLOSING, false, false, true, false);
    }

    // ---- performance

    private static PerformanceInput rich(boolean taxRate, boolean trackingError)
    {
        var since = periodOf(PerformancePeriods.Kind.SINCE_FIRST_TRADE);
        var year = periodOf(PerformancePeriods.Kind.ONE_YEAR);
        var first = resultOf(since, List.of(richInstrument()),
                        List.of(new KindTotal(InstrumentKind.FUND, d("300.7"), d("-1.5"), 1)));
        var noCapital = comparison(periodOf(PerformancePeriods.Kind.THREE_YEARS),
                        new BeforeTax(d("4000"), d("4500"), d("0"), d("1"), d("1"), d("100"), d("300"),
                                        List.of(new TaxItem(d("100"), d("200"), d("100"))), Map.of()),
                        List.of());
        var lot = new OpenLotBenchmark("00000000-0000-4000-8000-000000000001", "Synthetic fund", day("2025-06-06"),
                        d("1.5"), d("100"), d("90"), d("-0.1"), od("0.02"), Optional.empty(), od("-12"), true);
        var gold = new Gold("XX0000000GLD", Optional.of("Synthetic gold"), BenchmarkState.OK,
                        Optional.of(day("2026-01-14")), List.of(comparison(since)));
        var growth = new Growth(PerformancePeriods.Kind.SINCE_FIRST_TRADE,
                        List.of(new GrowthPoint(day("2025-12-31"), 100, 100, OptionalDouble.empty()),
                                        new GrowthPoint(day("2026-01-15"), 108.123456789, 1.0e-5,
                                                        OptionalDouble.of(1.0e7))));
        var stretches = new PeriodStretches(PerformancePeriods.Kind.SINCE_FIRST_TRADE,
                        List.of(new Stretch(Stretches.Kind.YEAR, day("2025-01-01"), day("2025-12-31"), d("-120.5"),
                                        false),
                                        new Stretch(Stretches.Kind.QUARTER, day("2025-12-31"), day("2026-01-15"),
                                                        d("10"), true)));
        return new PerformanceInput(PerformanceInput.State.OK, Optional.empty(), "EUR", List.of(since, year),
                        List.of(first, resultOf(year)), BenchmarkState.OK, Optional.of(day(CLOSING)),
                        List.of(comparison(since), noCapital), List.of(lot), 0, Optional.of("IE00SYNTH0001"),
                        Optional.of("Synthetic benchmark"),
                        taxRate ? Optional.of(new TaxRate(d("0.25"), true, Optional.of("Synthetic rate")))
                                        : Optional.empty(),
                        Optional.of(gold), List.of(growth), Optional.of(day("2026-01-15")),
                        Optional.of(day("2021-01-01")), trackingError ? Optional.of(0.0123) : Optional.empty(),
                        List.of(stretches));
    }

    private static PerformanceInput noBenchmark(BenchmarkState state)
    {
        return new PerformanceInput(PerformanceInput.State.OK, Optional.empty(), "EUR", okInput("").periods(),
                        okInput("").results(), state, Optional.empty(), List.of(), List.of(), 0, Optional.empty(),
                        Optional.empty(), Optional.empty());
    }

    private static PerformanceInput multi()
    {
        var ytd = periodOn(PerformancePeriods.Kind.YEAR_TO_DATE, "2025-12-31", true);
        var one = periodOn(PerformancePeriods.Kind.ONE_YEAR, "2025-01-15", false);
        var three = periodOn(PerformancePeriods.Kind.THREE_YEARS, "2023-01-15", true);
        var since = periodOf(PerformancePeriods.Kind.SINCE_FIRST_TRADE);
        var a = instrument("a-fund", "Synthetic fund A", InstrumentKind.FUND, "120.5", "2020-02-01", CLOSING, false,
                        false, true, false);
        var b = instrument("b-share", "Synthetic share B", InstrumentKind.SHARE, "-30", "2025-12-20", CLOSING, true,
                        false, false, false);
        var c = instrument("c-sold", "Synthetic sold C", InstrumentKind.SHARE, "55.25", "2021-01-01", "2024-05-06",
                        false, false, false, true);
        var o = instrument("d-other", "Synthetic other D", InstrumentKind.OTHER, "5", "2022-02-02", CLOSING, false,
                        true, false, false);
        var totals = List.of(new KindTotal(InstrumentKind.FUND, d("120.5"), d("-1.5"), 1),
                        new KindTotal(InstrumentKind.SHARE, d("25.25"), d("0"), 2),
                        new KindTotal(InstrumentKind.OTHER, d("5"), d("0"), 1));
        var withEmpty = List.of(totals.get(0), totals.get(1), new KindTotal(InstrumentKind.OTHER, d("0"), d("0"), 0));
        var results = List.of(resultOf(ytd, List.of(a, b), withEmpty, "812.345", "-4.5"),
                        resultOf(three, List.of(a, c), totals.subList(0, 2), "-20.005", "1"),
                        resultOf(since, List.of(a, b, c, o), totals, "95.5", "0"));
        var ib = List.of(
                        new InstrumentBenchmark("a-fund", od("0.05"), od("-0.01"), od("-30"), false, d("100"), d("130"),
                                        d("3000"), d("5"), d("20"), d("15")),
                        new InstrumentBenchmark("b-share", Optional.empty(), Optional.empty(), Optional.empty(), true,
                                        d("-30"), d("-30"), d("500"), d("0"), d("0"), d("0")),
                        new InstrumentBenchmark("c-sold", od("0.2"), od("0.01"), od("12.5"), false, d("55.25"),
                                        d("43"), d("700"), d("1"), d("0"), d("2")));
        var left = new BeforeTax(d("-250"), d("-100"), d("40000"), d("45000"), d("50000"), d("100"), d("300"),
                        List.of(new TaxItem(d("100"), d("200"), d("100"))), Map.of(Exclusion.NO_PRICE, 1));
        var benchmarks = List.of(comparison(ytd, beforeTax(), ib), comparison(three, beforeTax(), ib.subList(0, 1)),
                        comparison(since, left, ib));
        var lot = new OpenLotBenchmark("a-fund", "Synthetic fund A", day("2025-06-06"), d("1.5"), d("100"), d("90"),
                        d("-0.1"), Optional.empty(), Optional.empty(), Optional.empty(), false);
        var second = new OpenLotBenchmark("c-sold", "Synthetic sold C", day("2021-03-01"), d("2.5"), d("1000"), d("700"),
                        d("-0.3"), od("0.1"), od("-0.4"), od("-4"), true);
        var growth = List.of(
                        new Growth(PerformancePeriods.Kind.YEAR_TO_DATE,
                                        List.of(new GrowthPoint(day("2025-12-31"), 100, 100, OptionalDouble.empty()),
                                                        new GrowthPoint(day("2026-01-15"), 101.5, 100.5,
                                                                        OptionalDouble.empty()))),
                        new Growth(PerformancePeriods.Kind.SINCE_FIRST_TRADE,
                                        List.of(new GrowthPoint(day("2020-01-01"), 100, 100, OptionalDouble.of(100)),
                                                        new GrowthPoint(day("2023-01-01"), 90.25, 95.5,
                                                                        OptionalDouble.of(110.5)),
                                                        new GrowthPoint(day("2026-01-15"), 140.75, 150.5,
                                                                        OptionalDouble.of(130)))));
        var stretches = List.of(new PeriodStretches(PerformancePeriods.Kind.THREE_YEARS,
                        List.of(new Stretch(Stretches.Kind.YEAR, day("2023-01-15"), day("2024-01-15"), d("5"), false),
                                        new Stretch(Stretches.Kind.YEAR, day("2024-01-15"), day("2025-01-15"),
                                                        d("-7.5"), true))));
        var gold = new Gold("XX0000000GLD", Optional.empty(), BenchmarkState.STALE, Optional.of(day("2026-01-10")),
                        List.of(comparison(since)));
        return new PerformanceInput(PerformanceInput.State.OK, Optional.empty(), "USD", List.of(ytd, one, three, since),
                        results, BenchmarkState.OK, Optional.of(day(CLOSING)), benchmarks, List.of(lot, second), 2,
                        Optional.of("IE00SYNTH0001"), Optional.empty(),
                        Optional.of(new TaxRate(d("0.26375"), false, Optional.empty())), Optional.of(gold), growth,
                        Optional.empty(), Optional.of(day("2020-06-30")), Optional.of(0.045), stretches);
    }

    static PerformanceInput performance(String variant)
    {
        return switch (variant)
        {
            case "rich" -> rich(true, true);
            case "noTax" -> rich(false, false);
            case "multi" -> multi();
            case "noPeriods" -> new PerformanceInput(PerformanceInput.State.OK, Optional.empty(), "EUR",
                            List.of(periodOf(PerformancePeriods.Kind.ONE_YEAR, false)), List.of(), BenchmarkState.OK,
                            Optional.of(day(CLOSING)), List.of(), List.of(), 0, Optional.of("IE00SYNTH0001"),
                            Optional.empty(), Optional.empty());
            case "okNoComparison" -> new PerformanceInput(PerformanceInput.State.OK, Optional.empty(), "EUR",
                            okInput("").periods(), okInput("").results(), BenchmarkState.OK, Optional.of(day(CLOSING)),
                            List.of(), List.of(), 0, Optional.of("IE00SYNTH0001"), Optional.empty(), Optional.empty());
            case "noKey" -> noBenchmark(BenchmarkState.NO_KEY);
            case "unconfirmed" -> noBenchmark(BenchmarkState.NOT_CONFIRMED);
            case "unknownCurrency" -> noBenchmark(BenchmarkState.UNKNOWN_CURRENCY);
            case "unavailable" -> noBenchmark(BenchmarkState.UNAVAILABLE);
            case "noBenchmark" -> new PerformanceInput(PerformanceInput.State.OK, Optional.empty(), "EUR",
                            okInput("").periods(), okInput("").results(), BenchmarkState.NOT_CONFIGURED, Optional.empty(),
                            List.of(), List.of(), 0, Optional.empty(), Optional.empty(), Optional.empty());
            case "stale" ->
            {
                var rich = rich(true, true);
                yield new PerformanceInput(rich.state(), rich.failure(), rich.reportingCurrency(), rich.periods(),
                                rich.results(), BenchmarkState.STALE, Optional.of(day("2026-01-10")), rich.benchmarks(),
                                rich.openLots(), 1, rich.benchmarkId(), rich.benchmarkName(), rich.taxRate(),
                                rich.gold(), rich.growth(), rich.valuationDate(), rich.comparisonStart(),
                                rich.trackingError(), rich.stretches());
            }
            case "noTrades" -> without(PerformanceInput.State.NO_TRADES, Optional.empty(), BenchmarkState.OK);
            case "failed" -> without(PerformanceInput.State.FAILED, Optional.of("PP did not answer"),
                            BenchmarkState.NOT_CONFIRMED);
            default -> throw new IllegalArgumentException(variant);
        };
    }

    // ---- signals

    private static Measure measure(Metric metric, String value, Optional<PerformancePeriods.Kind> period,
                    Optional<Window> window, Optional<String> label)
    {
        return new Measure(metric, d(value), period, window, label);
    }

    private static Signal signal(SignalKind kind, Subject subject)
    {
        return new Signal(kind, subject,
                        List.of(measure(Metric.EXCESS_RETURN, "-0.05", Optional.of(PerformancePeriods.Kind.ONE_YEAR),
                                        Optional.of(new Window(day("2025-01-15"), day("2026-01-15"))),
                                        Optional.empty()),
                                        measure(Metric.OVERLAP, "0.7", Optional.empty(), Optional.empty(),
                                                        Optional.of("x"))),
                        d("0.03"), d("-0.05"));
    }

    static Identifier company(String id)
    {
        return new Identifier("synthetic:company", id);
    }

    static ReviewSignals.Result signals(String variant)
    {
        if (variant.equals("none"))
            return new ReviewSignals.Result(List.of(
                            new KindResult(SignalKind.BEHIND_BENCHMARK, Optional.of(NotEvaluated.NO_TRADES), List.of()),
                            new KindResult(SignalKind.FUND_DUPLICATION, Optional.of(NotEvaluated.NO_LOOK_THROUGH),
                                            List.of())),
                            new EnumMap<>(LeftOut.class));
        if (variant.equals("reasons"))
        {
            var reasons = NotEvaluated.values();
            var kinds = new ArrayList<KindResult>();
            for (var kind : SignalKind.values())
                kinds.add(new KindResult(kind, Optional.of(reasons[kind.ordinal() % reasons.length]), List.of()));
            return new ReviewSignals.Result(kinds, new EnumMap<>(LeftOut.class));
        }
        if (variant.equals("wide"))
            return wide();
        var left = new EnumMap<LeftOut, Integer>(LeftOut.class);
        left.put(LeftOut.RECENT_LOT, 1);
        left.put(LeftOut.SHORT_HOLDING, 2);
        return new ReviewSignals.Result(List.of(
                        new KindResult(SignalKind.BEHIND_BENCHMARK, Optional.empty(),
                                        List.of(signal(SignalKind.BEHIND_BENCHMARK,
                                                        new InstrumentSubject("u1", "Synthetic fund")))),
                        new KindResult(SignalKind.FUND_DUPLICATION, Optional.empty(),
                                        List.of(signal(SignalKind.FUND_DUPLICATION,
                                                        new FundPairSubject("u1", "A", "u2", "B")))),
                        new KindResult(SignalKind.HELD_VIA_FUNDS, Optional.empty(),
                                        List.of(signal(SignalKind.HELD_VIA_FUNDS,
                                                        new CompanySubject(company("CO-A"), "Company A")))),
                        new KindResult(SignalKind.LOT_AT_LOSS, Optional.empty(),
                                        List.of(signal(SignalKind.LOT_AT_LOSS,
                                                        new LotSubject("u1", "Synthetic fund", day("2025-06-06"),
                                                                        d("1.5"))))),
                        new KindResult(SignalKind.RETURN_FOR_RISK, Optional.of(NotEvaluated.NO_BENCHMARK), List.of())),
                        left);
    }


    private static Measure m(Metric metric, String value, PerformancePeriods.Kind period)
    {
        return new Measure(metric, d(value), Optional.ofNullable(period), Optional.<Window>empty(), Optional.empty());
    }

    private static Signal wideSignal(SignalKind kind, Subject subject, String ordering, Measure... measures)
    {
        return new Signal(kind, subject, List.of(measures), d("0.03"), d(ordering));
    }

    private static ReviewSignals.Result wide()
    {
        var one = PerformancePeriods.Kind.ONE_YEAR;
        var three = PerformancePeriods.Kind.THREE_YEARS;
        var since = PerformancePeriods.Kind.SINCE_FIRST_TRADE;
        var fund = new InstrumentSubject("a-fund", "Synthetic fund A");
        var sold = new InstrumentSubject("c-sold", "Synthetic sold C");
        var share = new InstrumentSubject("b-share", "Synthetic share B");
        var kinds = List.of(
                        new KindResult(SignalKind.BEHIND_BENCHMARK, Optional.empty(), List.of(
                                        wideSignal(SignalKind.BEHIND_BENCHMARK, sold, "-0.08",
                                                        m(Metric.EXCESS_RETURN, "-0.08", one),
                                                        m(Metric.EXCESS_RETURN, "-0.02", three),
                                                        m(Metric.EXCESS_RETURN, "0.01", since)),
                                        wideSignal(SignalKind.BEHIND_BENCHMARK, fund, "-0.03",
                                                        m(Metric.EXCESS_RETURN, "-0.03", null)),
                                        wideSignal(SignalKind.BEHIND_BENCHMARK, share, "0"))),
                        new KindResult(SignalKind.BEHIND_PORTFOLIO, Optional.empty(), List.of(
                                        wideSignal(SignalKind.BEHIND_PORTFOLIO, fund, "-0.1",
                                                        m(Metric.RETURN, "-0.04", one),
                                                        m(Metric.PORTFOLIO_RETURN, "0.06", one),
                                                        m(Metric.RETURN, "0.02", three),
                                                        m(Metric.PORTFOLIO_RETURN, "0.09", three)))),
                        new KindResult(SignalKind.RETURN_FOR_RISK, Optional.empty(), List.of(
                                        wideSignal(SignalKind.RETURN_FOR_RISK, sold, "-0.2",
                                                        m(Metric.RETURN, "0.05", since),
                                                        m(Metric.BENCHMARK_RETURN, "0.07", since),
                                                        m(Metric.MAX_DRAWDOWN, "-0.35", since),
                                                        m(Metric.BENCHMARK_MAX_DRAWDOWN, "-0.2", since)),
                                        wideSignal(SignalKind.RETURN_FOR_RISK, fund, "-0.1",
                                                        m(Metric.RETURN, "-0.01", since),
                                                        m(Metric.MAX_DRAWDOWN, "-0.1", since)))),
                        new KindResult(SignalKind.FUND_DUPLICATION, Optional.empty(), List.of(
                                        wideSignal(SignalKind.FUND_DUPLICATION, new FundPairSubject("a-fund", "Fund A",
                                                        "c-sold", "Sold C"), "-0.8", m(Metric.OVERLAP, "0.8", null),
                                                        m(Metric.SHARED_COMPANIES, "42", null)))),
                        new KindResult(SignalKind.HELD_VIA_FUNDS, Optional.empty(), List.of(
                                        wideSignal(SignalKind.HELD_VIA_FUNDS, new CompanySubject(company("CO-B"),
                                                        "Company B"), "-0.09", m(Metric.FUND_SHARE, "0.06", null),
                                                        m(Metric.DIRECT_SHARE, "0.03", null),
                                                        m(Metric.FUND_CONTRIBUTION, "0.02", null),
                                                        m(Metric.LOOK_THROUGH_COVERAGE, "0.9", null)))),
                        new KindResult(SignalKind.SMALL_POSITION, Optional.empty(), List.of(
                                        wideSignal(SignalKind.SMALL_POSITION, share, "-0.002",
                                                        m(Metric.VALUE_SHARE, "0.002", null)))),
                        new KindResult(SignalKind.LOT_AT_LOSS, Optional.empty(), List.of(
                                        wideSignal(SignalKind.LOT_AT_LOSS, new LotSubject("c-sold", "Synthetic sold C",
                                                        day("2021-03-01"), d("2.50")), "-0.3",
                                                        m(Metric.LOT_RETURN, "-0.3", null),
                                                        m(Metric.BENCHMARK_RETURN, "0.1", null),
                                                        m(Metric.ENTRY_VALUE, "1000", null),
                                                        m(Metric.CURRENT_VALUE, "700", null)),
                                        wideSignal(SignalKind.LOT_AT_LOSS, new LotSubject("a-fund", "Synthetic fund A",
                                                        day("2025-06-06"), d("1.5")), "-0.12",
                                                        m(Metric.LOT_RETURN, "-0.12", null)))),
                        new KindResult(SignalKind.COSTS_VS_RESULT, Optional.empty(), List.of(
                                        wideSignal(SignalKind.COSTS_VS_RESULT, fund, "0.4",
                                                        m(Metric.GROSS_RESULT, "500", null),
                                                        m(Metric.COSTS, "-200", null),
                                                        m(Metric.COSTS_SHARE, "0.4", null)))));
        var left = new EnumMap<LeftOut, Integer>(LeftOut.class);
        for (var reason : LeftOut.values())
            left.put(reason, reason.ordinal() + 1);
        return new ReviewSignals.Result(kinds, left);
    }

    // ---- strategy

    private static StrategyCheck.Lot lot()
    {
        return new StrategyCheck.Lot("u1", "Synthetic fund", day("2025-06-06"), d("1.5"), d("100"), d("90"));
    }

    private static BetScoreboard.Row row(String key)
    {
        var total = key.equals("total");
        return new BetScoreboard.Row(key, total ? "" : "Synthetic", key.equals("core"),
                        List.of(new BetScoreboard.Member("Synthetic fund", od("0.5")),
                                        new BetScoreboard.Member("Other", Optional.empty())),
                        d("0.4"), Optional.of(day("2023-03-06")), d("-20"), total ? Optional.empty() : od("-5"), false,
                        total ? Optional.empty()
                                        : Optional.of(new BetScoreboard.Verdict(BetScoreboard.VerdictKind.LUCK, 40,
                                                        Optional.of(12.5))));
    }

    static Optional<StrategyCheck.Result> strategy(String variant)
    {
        if (variant.equals("none"))
            return Optional.empty();
        var risk = new MonthlyReturns.Risk(40, -0.001, 0.02, Optional.of(-0.5), 0.95, 0, 1, Optional.empty(), 0.01,
                        Optional.of(8.0));
        if (variant.equals("minimal"))
            return Optional.of(new StrategyCheck.Result(
                            new StrategyCheck.Cost(d("3"), d("0"), d("0"), d("3"), d("0.0005"), List.of(), 0.5),
                            new StrategyCheck.Evidence(List.of(), 5, Optional.empty()), Optional.empty(),
                            Optional.empty(), Optional.empty(), List.of(), List.of(), List.of()));
        var breakEven = new LinkedHashMap<Integer, BigDecimal>();
        breakEven.put(5, d("0.0015"));
        breakEven.put(10, d("0.002"));
        var byHorizon = new LinkedHashMap<Integer, List<BigDecimal>>();
        byHorizon.put(5, List.of(d("1"), d("2"), d("3")));
        byHorizon.put(10, List.of(d("-4"), d("5"), d("60.5")));
        var left = new EnumMap<Exclusion, Integer>(Exclusion.class);
        left.put(Exclusion.NO_PRICE, 1);
        var bets = new BetScoreboard.Result(periodOf(PerformancePeriods.Kind.ONE_YEAR),
                        List.of(row("core"), row("i:u1")), row("total"), d("0.6"), d("-12"), d("-8"),
                        List.of("Synthetic other"), false, true, d("0.9"), left);
        return Optional.of(new StrategyCheck.Result(
                        new StrategyCheck.Cost(d("12"), d("30"), d("20"), d("62"), d("0.01"),
                                        List.of("Synthetic unknown"), 2.75,
                                        Optional.of(new StrategyCheck.FundFees(d("0.002"), d("0.0007"), List.of())),
                                        List.of(new StrategyCheck.Ter("u1", "Synthetic fund", d("0.002")))),
                        new StrategyCheck.Evidence(
                                        List.of(new MonthlyReturns.Year(2025, d("0.08"), d("0.09"))), 40,
                                        Optional.of(risk)),
                        Optional.of(new StrategyCheck.Chain(0.1, 0.001, 0.002, 0.097, 0.02, 0.077)),
                        Optional.of(new TaxStep(d("-500"), d("100"), d("20"), d("125"))),
                        Optional.of(new StrategyCheck.Range(-0.01, 0.0123456789, 12345678.9, 3, 12)),
                        List.of(new StrategyCheck.Switch("u1", "Synthetic fund", d("1200"), d("30"), od("1.5"),
                                        breakEven)),
                        List.of(new StrategyCheck.Sale("u1", "Synthetic fund", List.of(lot()), d("-10"), d("0"),
                                        List.of(lot()))),
                        List.of(new StrategyCheck.Drag("u1", "Synthetic fund", d("2.4"), byHorizon)),
                        Optional.of(bets)));
    }

    // ---- look-through

    static Snapshot snapshot()
    {
        var all = new LinkedHashMap<Identifier, CompanyAttributes>();
        all.put(company("CO-A"), attributes("CO-A", "US", "Information Technology"));
        all.put(company("CO-B"), attributes("CO-B", "DE", "Financials"));
        return new Snapshot(all, 0, java.util.Set.of(), Map.of(), java.util.Set.of(),
                        new Progress(2, 3, io.portfoliolens.core.CompanyEnrichmentService.State.LOADING, Optional.of(Instant.parse("2026-01-17T12:30:00Z"))));
    }

    private static CompanyAttributes attributes(String id, String country, String sector)
    {
        var retrieved = Instant.parse("2026-01-16T12:00:00Z");
        return new CompanyAttributes(company(id), Optional.of(new Attribute<>(country, Source.REGISTER, retrieved)),
                        Optional.of(new Attribute<>("EUR", Source.PROVIDER, retrieved)),
                        Optional.of(new Attribute<>(sector, Source.PROVIDER, retrieved)), Optional.empty(),
                        Optional.empty());
    }

    /** The company model and its rows of the portfolio that the TypeScript fixture builds the same way. */
    record Look(LookThroughViewPresenter.Model company, List<CompanyRow> companies, RiskBudget.Company leader)
    {
    }

    static Look look(boolean withAttributes) throws Exception
    {
        var f = new PageFixture();
        f.hold("direct", "Synthetic direct company", AssetType.EQUITY, "CO-A", 2, 100);
        f.hold("small", "Synthetic small fund", AssetType.FUND, null, 1, 400);
        f.hold("large", "Synthetic large fund", AssetType.FUND, null, 1, 600);
        f.hold("empty", "Synthetic fund without data", AssetType.FUND, null, 1, 50);
        f.holdWithoutPrice("unpriced", "Synthetic unpriced", AssetType.EQUITY, "CO-B", 3);
        var first = f.instrument("first", AssetType.EQUITY, "CO-A", "Company A");
        var second = f.instrument("second", AssetType.EQUITY, "CO-B", "Company B");
        var unknown = f.instrument("unknown", null, null, "Unknown");
        f.composition("large", f.row(first, "0.45"), f.row(second, "0.3"), f.row(unknown, "0.1"));
        f.composition("small", f.row(first, "0.4"), f.row(second, "0.35"));
        var result = f.result();
        var model = new LookThroughViewPresenter().present(result, Grouping.COMPANY,
                        withAttributes ? snapshot() : Snapshot.empty());
        var companies = new ArrayList<CompanyRow>();
        for (var row : model.rows())
            if (row instanceof CompanyRow c)
                companies.add(c);
        return new Look(model, companies, new RiskBudget.Company("Company A", d("0.4")));
    }

    // ---- the cases

    /** One case: the variants of the inputs of the four sections. */
    record Case(String name, String performance, String signals, String strategy, boolean attributes, boolean budget,
                    String cash)
    {
    }

    static final List<Case> CASES = List.of(
                    new Case("rich", "rich", "rich", "rich", true, true, "0.0123"),
                    new Case("multi", "multi", "rich", "rich", false, true, null),
                    new Case("noBenchmark", "noBenchmark", "rich", "minimal", true, false, "0.5"),
                    new Case("stale", "stale", "rich", "rich", true, true, null),
                    new Case("noTax", "noTax", "rich", "rich", false, false, null),
                    new Case("noTrades", "noTrades", "none", "none", false, false, null),
                    new Case("failed", "failed", "none", "none", true, false, null),
                    new Case("wide", "multi", "wide", "rich", false, true, "0.02"),
                    new Case("reasonsNoKey", "noKey", "reasons", "minimal", false, false, null),
                    new Case("reasonsUnconfirmed", "unconfirmed", "reasons", "none", false, false, null),
                    new Case("reasonsCurrency", "unknownCurrency", "reasons", "none", false, false, null),
                    new Case("reasonsUnavailable", "unavailable", "reasons", "none", false, false, null),
                    new Case("noPeriods", "noPeriods", "none", "none", false, false, null),
                    new Case("okNoComparison", "okNoComparison", "rich", "none", false, false, null));

    /** The HTML of the four sections of a case, by section name. */
    static Map<String, String> render(Case c) throws Exception
    {
        var look = look(c.attributes());
        var performanceInput = performance(c.performance());
        var signals = signals(c.signals());
        var cash = c.cash() == null ? Optional.<BigDecimal>empty() : od(c.cash());
        var performance = new PerformanceSection(performanceInput, signals, cash);
        var overview = new OverviewSection(performance, signals, look.company(), look.companies(), QUALITY_LINE);
        var out = new LinkedHashMap<String, String>();
        out.put("overview", overview.html());
        out.put("performance", performance.html());
        var strategy = strategy(c.strategy());
        Optional<RiskBudget.Budget> budget = Optional.empty();
        if (c.budget() && !performanceInput.benchmarks().isEmpty())
        {
            var growth = performanceInput.growthOf(PerformancePeriods.Kind.SINCE_FIRST_TRADE);
            var risk = strategy.flatMap(r -> r.evidence().risk());
            var largest = look.companies().stream().filter(x -> x.total().signum() > 0 && x.share().isPresent())
                            .findFirst().map(x -> new RiskBudget.Company(x.label(), x.share().get()));
            budget = Optional.of(RiskBudget.of(growth, risk, largest, Optional.of(look.leader()),
                            new RiskBudget.Limits(od("0.2"), Optional.empty(), od("0.05"))));
        }
        out.put("strategy", new StrategySection(strategy, performanceInput.reportingCurrency(),
                        overview.sinceFirstTradeLead(), performanceInput.comparisonStart(), budget).html());
        out.put("review", new ReviewSection(signals, performanceInput.reportingCurrency(),
                        performanceInput.benchmarkState(), performance.soldDates()).html());
        return out;
    }

}
