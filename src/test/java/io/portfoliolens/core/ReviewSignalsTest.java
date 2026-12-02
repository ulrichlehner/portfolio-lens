package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.BenchmarkComparison.InstrumentBenchmark;
import io.portfoliolens.core.BenchmarkComparison.PeriodBenchmark;
import io.portfoliolens.core.FundComposition.Completeness;
import io.portfoliolens.core.FundComposition.Constituent;
import io.portfoliolens.core.FundComposition.Denominator;
import io.portfoliolens.core.FundComposition.ExposureBasis;
import io.portfoliolens.core.InstrumentEvidence.Assertion;
import io.portfoliolens.core.InstrumentEvidence.AssetType;
import io.portfoliolens.core.InstrumentEvidence.Identifier;
import io.portfoliolens.core.InstrumentEvidence.Provenance;
import io.portfoliolens.core.PerformanceAnalysis.HoldingWindow;
import io.portfoliolens.core.PerformanceAnalysis.InstrumentResult;
import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;
import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.core.ReviewSignals.BenchmarkInput;
import io.portfoliolens.core.ReviewSignals.FundPairSubject;
import io.portfoliolens.core.ReviewSignals.Input;
import io.portfoliolens.core.ReviewSignals.LeftOut;
import io.portfoliolens.core.ReviewSignals.Metric;
import io.portfoliolens.core.ReviewSignals.NotEvaluated;
import io.portfoliolens.core.SecuritiesValuation.Position;
import io.portfoliolens.source.PpModel.InstrumentExpenses;
import io.portfoliolens.source.PpModel.InstrumentPerformance;
import io.portfoliolens.source.PpModel.InstrumentRisk;
import io.portfoliolens.source.PpModel.InstrumentTimeWeighted;
import io.portfoliolens.source.PpModel.InstrumentValuation;
import io.portfoliolens.source.PpModel.Performance;
import io.portfoliolens.source.PpModel.PerformanceBreakdown;
import io.portfoliolens.source.PpModel.Trade;
import io.portfoliolens.source.PpModel.TradeWarning;
import io.portfoliolens.source.PpModel.Trades;
import io.portfoliolens.testing.Instruments;

/** Signal rules on synthetic figures; names, uuids and amounts are invented. */
@SuppressWarnings("nls")
public class ReviewSignalsTest
{
    private static final LocalDate VALUATION = LocalDate.parse("2026-05-20");
    private static final LocalDate ONE_YEAR = VALUATION.minusYears(1);
    private static final LocalDate THREE_YEARS = VALUATION.minusYears(3);
    private static final LocalDate FIVE_YEARS = VALUATION.minusYears(5);

    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static LocalDate day(String value)
    {
        return LocalDate.parse(value);
    }

    private static Period period(Kind kind, LocalDate opening)
    {
        return new Period(kind, opening, VALUATION, true);
    }

    private static final Period P1 = period(Kind.ONE_YEAR, ONE_YEAR);
    private static final Period P3 = period(Kind.THREE_YEARS, THREE_YEARS);
    private static final Period PS = period(Kind.SINCE_FIRST_TRADE, FIVE_YEARS);

    /** An instrument in a period; the return and risk are optional. */
    private static final class Item
    {
        final String uuid;
        LocalDate start;
        LocalDate end = VALUATION;
        String ttwror;
        String drawdown;
        String closing = "1000";
        String fees = "0";
        String taxes = "0";
        String contribution = "0";
        boolean incomplete;
        boolean shortHolding;

        Item(String uuid, LocalDate start)
        {
            this.uuid = uuid;
            this.start = start;
        }

        Item ret(String value)
        {
            ttwror = value;
            return this;
        }

        Item dd(String value)
        {
            drawdown = value;
            return this;
        }

        Item closing(String value)
        {
            closing = value;
            return this;
        }

        Item costs(String fees, String taxes, String contribution)
        {
            this.fees = fees;
            this.taxes = taxes;
            this.contribution = contribution;
            return this;
        }

        Item flags(boolean incomplete, boolean shortHolding)
        {
            this.incomplete = incomplete;
            this.shortHolding = shortHolding;
            return this;
        }

        InstrumentResult build()
        {
            var performance = new InstrumentPerformance(uuid, "Name " + uuid, "EUR",
                            Optional.of(new InstrumentValuation(d("1"), d("0"), d(closing), d("0"))),
                            Optional.empty(), Optional.empty(),
                            Optional.of(new InstrumentExpenses(d(fees), d(taxes))), Optional.empty(),
                            Optional.of(new InstrumentTimeWeighted(Optional.ofNullable(ttwror).map(BigDecimal::new),
                                            Optional.empty())),
                            Optional.ofNullable(drawdown).map(v -> new InstrumentRisk(Optional.empty(),
                                            Optional.empty(), Optional.of(d(v)), 0)));
            Optional<HoldingWindow> window = incomplete ? Optional.empty()
                            : Optional.of(new HoldingWindow(start, end));
            return new InstrumentResult(performance, InstrumentKind.SHARE, d(contribution), d("0"),
                            Optional.empty(), window, shortHolding, incomplete, List.of());
        }
    }

    private static Item item(String uuid, LocalDate start)
    {
        return new Item(uuid, start);
    }

    private static PeriodResult result(Period period, String portfolioReturn, Item... items)
    {
        var zero = d("0");
        var performance = new Performance(period.opening(), period.closing(), "EUR",
                        Optional.ofNullable(portfolioReturn).map(BigDecimal::new), Optional.empty(),
                        new PerformanceBreakdown(zero, zero, zero, zero, zero, zero, zero, zero, zero));
        var list = new ArrayList<InstrumentResult>();
        for (var item : items)
            list.add(item.build());
        return new PeriodResult(period, performance, list, zero, zero, List.of());
    }

    private static PeriodBenchmark excess(Period period, String uuid, String excess)
    {
        return new PeriodBenchmark(period, Optional.empty(), Optional.empty(), Optional.empty(),
                        List.of(new InstrumentBenchmark(uuid, Optional.empty(), Optional.of(d(excess)),
                                        Optional.empty(), false)));
    }

    private static BenchmarkPrices prices(Map<LocalDate, BigDecimal> series)
    {
        return new BenchmarkPrices(series, "EUR", "EUR", Map.of());
    }

    private static Trade open(String uuid, String start, String entry, String exit)
    {
        return new Trade("open", "long", uuid, "Name " + uuid,
                        day(start).atStartOfDay(), Optional.empty(), d("10"), Optional.of(d(entry)),
                        Optional.of(d(exit)), Optional.empty(), Optional.empty(), 0);
    }

    private static Trade shortTrade(String uuid, String start)
    {
        return new Trade("open", "short", uuid, "Name " + uuid, day(start).atStartOfDay(), Optional.empty(),
                        d("10"), Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty(), 0);
    }

    private static Trades trades(List<Trade> items, TradeWarning... warnings)
    {
        return new Trades("EUR", VALUATION, items, List.of(warnings));
    }

    private static final Trades SOME_TRADES = trades(List.of(open("x", "2021-01-04", "100", "110")));

    private static Input input(List<PeriodResult> periods, Optional<BenchmarkInput> benchmark, Trades trades)
    {
        return new Input(periods, benchmark, trades, Optional.empty(), Optional.empty(), Optional.empty());
    }

    private static Optional<BenchmarkInput> benchmark(PeriodBenchmark... periods)
    {
        return Optional.of(new BenchmarkInput(prices(Map.of()), List.of(periods)));
    }

    private static ReviewSignals.KindResult kind(ReviewSignals.Result result, SignalKind kind)
    {
        return result.kind(kind);
    }

    // --- 2.1 model ---

    @Test
    public void testEveryKindHasAThresholdAndARuleText()
    {
        var ids = new HashSet<String>();
        for (var kind : SignalKind.values())
        {
            assertTrue(kind.threshold().signum() > 0);
            assertFalse(kind.ruleKey().isBlank());
            assertTrue(ids.add(kind.id()));
        }
        assertEquals(List.of("behind-benchmark", "behind-portfolio", "return-for-risk", "fund-duplication",
                        "held-via-funds", "small-position", "lot-at-loss", "costs-vs-result"),
                        List.of(SignalKind.values()).stream().map(SignalKind::id).toList());
        assertEquals(0, d("0.5").compareTo(SignalKind.FUND_DUPLICATION.threshold()));
        assertEquals(0, d("0.005").compareTo(SignalKind.SMALL_POSITION.threshold()));
    }

    @Test
    public void testResultHasEveryKindInOrderAndEveryLeftOutReason()
    {
        var result = ReviewSignals.evaluate(input(List.of(), Optional.empty(), trades(List.of())));
        assertEquals(List.of(SignalKind.values()), result.kinds().stream().map(k -> k.kind()).toList());
        for (var reason : LeftOut.values())
            assertEquals(0, result.leftOut().get(reason));
    }

    // --- 2.2 exclusions ---

    @Test
    public void testRecentPurchaseWithALossIsLeftOut()
    {
        var lot = open("x", "2026-05-08", "2000", "1700"); // 12 days, down 15 %
        var result = ReviewSignals.evaluate(input(List.of(), Optional.empty(), trades(List.of(lot))));
        assertEquals(0, kind(result, SignalKind.LOT_AT_LOSS).count());
        assertTrue(kind(result, SignalKind.LOT_AT_LOSS).evaluated());
        assertEquals(1, result.leftOut().get(LeftOut.RECENT_LOT));
    }

    @Test
    public void testWarnedInstrumentFiresNothingAndIsCounted()
    {
        var warned = item("x", FIVE_YEARS).ret("-0.2").flags(true, false);
        var periods = List.of(result(P1, "0.05", warned), result(P3, "0.2", warned), result(PS, "0.4", warned));
        var bench = benchmark(excess(P1, "x", "-0.05"), excess(P3, "x", "-0.05"), excess(PS, "x", "-0.05"));
        // the instrument still has a lot in the trades, but PP warned about it
        var trades = trades(List.of(open("x", "2021-01-04", "2000", "1000")),
                        new TradeWarning("x", "Name x", "code"));
        var result = ReviewSignals.evaluate(input(periods, bench, trades));
        assertEquals(0, kind(result, SignalKind.BEHIND_BENCHMARK).count());
        assertEquals(0, kind(result, SignalKind.LOT_AT_LOSS).count());
        assertEquals(1, result.leftOut().get(LeftOut.INCOMPLETE_LOT_DATA));
    }

    @Test
    public void testShortHoldingInAPeriodIsLeftOutOnce()
    {
        var recent = item("x", VALUATION.minusDays(10)).ret("-0.1").flags(false, true);
        var periods = List.of(result(P1, "0.05", recent), result(P3, "0.05", recent));
        var bench = benchmark(excess(P1, "x", "-0.1"), excess(P3, "x", "-0.1"));
        var result = ReviewSignals.evaluate(input(periods, bench, SOME_TRADES));
        assertEquals(0, kind(result, SignalKind.BEHIND_BENCHMARK).count());
        assertEquals(1, result.leftOut().get(LeftOut.SHORT_HOLDING));
    }

    @Test
    public void testShortPositionIsLeftOutOfLotAtLoss()
    {
        var result = ReviewSignals.evaluate(input(List.of(), Optional.empty(),
                        trades(List.of(shortTrade("x", "2024-01-02")))));
        assertEquals(0, kind(result, SignalKind.LOT_AT_LOSS).count());
        assertEquals(1, result.leftOut().get(LeftOut.SHORT_POSITION));
    }

    // --- 2.3 behind-benchmark ---

    @Test
    public void testTwoDistinctWindowsBehind()
    {
        var x = item("x", VALUATION.minusYears(4));
        // held for four years: the 1-year and 3-year windows start at the period openings
        var one = item("x", ONE_YEAR);
        var three = item("x", THREE_YEARS);
        var periods = List.of(result(P1, "0.05", one), result(P3, "0.05", three), result(PS, "0.05", x));
        var bench = benchmark(excess(P1, "x", "-0.02"), excess(P3, "x", "-0.035"), excess(PS, "x", "0.01"));
        var result = ReviewSignals.evaluate(input(periods, bench, SOME_TRADES));

        var signals = kind(result, SignalKind.BEHIND_BENCHMARK).signals();
        assertEquals(1, signals.size());
        assertEquals(2, signals.get(0).measures().size());
        assertEquals(Metric.EXCESS_RETURN, signals.get(0).measures().get(0).metric());
        assertEquals(Optional.of(Kind.ONE_YEAR), signals.get(0).measures().get(0).period());
        assertEquals(Optional.of(new ReviewSignals.Window(ONE_YEAR, VALUATION)),
                        signals.get(0).measures().get(0).window());
        assertEquals(0, d("2").compareTo(signals.get(0).threshold()));
        assertEquals(1, result.signalsOfInstrument("x").size());
    }

    @Test
    public void testSameWindowIsCountedOnce()
    {
        var bought = VALUATION.minusMonths(14);
        var one = item("x", ONE_YEAR);
        var three = item("x", bought);
        var periods = List.of(result(P1, "0.05", one), result(P3, "0.05", three), result(PS, "0.05", three));
        var bench = benchmark(excess(P1, "x", "-0.02"), excess(P3, "x", "-0.03"), excess(PS, "x", "-0.03"));
        var signals = kind(ReviewSignals.evaluate(input(periods, bench, SOME_TRADES)), SignalKind.BEHIND_BENCHMARK)
                        .signals();
        assertEquals(1, signals.size());
        // three periods, two distinct windows
        assertEquals(2, signals.get(0).measures().size());
    }

    @Test
    public void testOnlyOneWindowDoesNotFire()
    {
        var bought = item("x", VALUATION.minusMonths(8));
        var periods = List.of(result(P1, "0.05", bought), result(P3, "0.05", bought), result(PS, "0.05", bought));
        var bench = benchmark(excess(P1, "x", "-0.02"), excess(P3, "x", "-0.02"), excess(PS, "x", "-0.02"));
        var result = ReviewSignals.evaluate(input(periods, bench, SOME_TRADES));
        assertTrue(kind(result, SignalKind.BEHIND_BENCHMARK).evaluated());
        assertEquals(0, kind(result, SignalKind.BEHIND_BENCHMARK).count());
    }

    // --- 2.4 behind-portfolio ---

    @Test
    public void testHeldForTwoFullPeriodsBehindThePortfolio()
    {
        var one = item("x", ONE_YEAR).ret("0.03");
        var three = item("x", THREE_YEARS).ret("0.10");
        var five = item("x", FIVE_YEARS).ret("0.50");
        var periods = List.of(result(P1, "0.08", one), result(P3, "0.21", three), result(PS, "0.40", five));
        var result = ReviewSignals.evaluate(input(periods, Optional.empty(), SOME_TRADES));
        var signals = kind(result, SignalKind.BEHIND_PORTFOLIO).signals();
        assertEquals(1, signals.size());
        // return and portfolio return for two periods
        assertEquals(4, signals.get(0).measures().size());
        assertEquals(Metric.PORTFOLIO_RETURN, signals.get(0).measures().get(1).metric());
    }

    @Test
    public void testBoughtDuringThePeriodCountsOnlyTheFullPeriod()
    {
        var bought = VALUATION.minusYears(2);
        var one = item("x", ONE_YEAR).ret("0.03");
        var three = item("x", bought).ret("0.10");
        var periods = List.of(result(P1, "0.08", one), result(P3, "0.21", three));
        var result = ReviewSignals.evaluate(input(periods, Optional.empty(), SOME_TRADES));
        assertEquals(0, kind(result, SignalKind.BEHIND_PORTFOLIO).count());
    }

    @Test
    public void testFullPeriodToleranceIsSevenDays()
    {
        var late7 = item("x", ONE_YEAR.plusDays(7)).ret("0.03");
        var late8 = item("y", ONE_YEAR.plusDays(8)).ret("0.03");
        var late7Three = item("x", THREE_YEARS.plusDays(7)).ret("0.03");
        var late8Three = item("y", THREE_YEARS.plusDays(8)).ret("0.03");
        var periods = List.of(result(P1, "0.08", late7, late8), result(P3, "0.21", late7Three, late8Three));
        var signals = kind(ReviewSignals.evaluate(input(periods, Optional.empty(), SOME_TRADES)),
                        SignalKind.BEHIND_PORTFOLIO).signals();
        assertEquals(1, signals.size());
        assertEquals("x", ((ReviewSignals.InstrumentSubject) signals.get(0).subject()).uuid());
    }

    private static PeriodResult taxedResult(Period period, String portfolioReturn, String taxes, Item... items)
    {
        // an opening value of 10,000 and no deposits, so taxes of 100 add 1 percentage point back
        var zero = d("0");
        var performance = new Performance(period.opening(), period.closing(), "EUR", Optional.of(d(portfolioReturn)),
                        Optional.empty(), new PerformanceBreakdown(d("10000"), zero, zero, zero, zero, d(taxes), zero,
                                        zero, d("10000")));
        var list = new ArrayList<InstrumentResult>();
        for (var item : items)
            list.add(item.build());
        return new PeriodResult(period, performance, list, zero, zero, List.of());
    }

    @Test
    public void testBehindThePortfolioComparesBeforeTaxes()
    {
        // change instrument-return-basis, spec scenario "Same basis": PP's instrument return is before taxes, so the
        // portfolio's taxes are added back: +6.5% after taxes of 150 is +8.0% before taxes
        var one = item("x", ONE_YEAR).ret("0.07");
        var three = item("x", THREE_YEARS).ret("0.19");
        var periods = List.of(taxedResult(P1, "0.065", "-150", one), taxedResult(P3, "0.18", "-150", three));
        assertEquals(1, kind(ReviewSignals.evaluate(input(periods, Optional.empty(), SOME_TRADES)),
                        SignalKind.BEHIND_PORTFOLIO).count());
        var measures = kind(ReviewSignals.evaluate(input(periods, Optional.empty(), SOME_TRADES)),
                        SignalKind.BEHIND_PORTFOLIO).signals().get(0).measures();
        assertEquals(0, d("0.08").compareTo(measures.get(1).value()));
        // without taxes the instrument is ahead in both periods
        var untaxed = List.of(taxedResult(P1, "0.065", "0", one), taxedResult(P3, "0.18", "0", three));
        assertEquals(0, kind(ReviewSignals.evaluate(input(untaxed, Optional.empty(), SOME_TRADES)),
                        SignalKind.BEHIND_PORTFOLIO).count());
    }

    @Test
    public void testBehindThePortfolioUsesTheMonthlyReturnWithABenchmark()
    {
        // with a benchmark the portfolio's return before taxes comes from the comparison, linked from the intervals
        var one = item("x", ONE_YEAR).ret("0.07");
        var three = item("x", THREE_YEARS).ret("0.19");
        var periods = List.of(taxedResult(P1, "0.065", "-150", one), taxedResult(P3, "0.18", "-150", three));
        var bench = benchmark(
                        new PeriodBenchmark(P1, Optional.empty(), Optional.empty(), Optional.empty(), List.of(),
                                        Optional.empty(), Optional.of(d("0.068"))),
                        new PeriodBenchmark(P3, Optional.empty(), Optional.empty(), Optional.empty(), List.of(),
                                        Optional.empty(), Optional.of(d("0.19"))));
        assertEquals(0, kind(ReviewSignals.evaluate(input(periods, bench, SOME_TRADES)),
                        SignalKind.BEHIND_PORTFOLIO).count());
    }

    // --- 2.5 return-for-risk ---

    @Test
    public void testBenchmarkMaxDrawdownOfAKnownSeries()
    {
        // peak 120 falls to 90 (25 %), recovers to 130, falls to 117 (10 %)
        var series = Map.of(day("2026-01-02"), d("100"), day("2026-01-05"), d("120"), day("2026-01-06"), d("90"),
                        day("2026-01-07"), d("130"), day("2026-01-08"), d("117"));
        var prices = prices(series);
        assertEquals(0, d("0.25").compareTo(prices.maxDrawdown(day("2026-01-02"), day("2026-01-08")).orElseThrow()));
        // from the peak on only the later fall counts
        assertEquals(0, d("0.1").compareTo(prices.maxDrawdown(day("2026-01-07"), day("2026-01-08")).orElseThrow()));
        assertTrue(prices.maxDrawdown(day("2025-06-01"), day("2026-01-08")).isEmpty());
    }

    /** A series over the three-year window with a return of 25 % and a drawdown of 20 %. */
    private static BenchmarkPrices threeYearSeries()
    {
        return prices(Map.of(THREE_YEARS, d("100"), THREE_YEARS.plusYears(1), d("150"),
                        THREE_YEARS.plusYears(1).plusDays(30), d("120"), VALUATION, d("125")));
    }

    private static Input riskInput(String ret, String drawdown)
    {
        var x = item("x", THREE_YEARS).ret(ret).dd(drawdown);
        var bench = Optional.of(new BenchmarkInput(threeYearSeries(), List.of()));
        return input(List.of(result(P3, "0.2", x)), bench, SOME_TRADES);
    }

    @Test
    public void testLowerReturnAndDeeperDrawdownFires()
    {
        var signals = kind(ReviewSignals.evaluate(riskInput("0.12", "0.35")), SignalKind.RETURN_FOR_RISK).signals();
        assertEquals(1, signals.size());
        var measures = signals.get(0).measures();
        assertEquals(List.of(Metric.RETURN, Metric.MAX_DRAWDOWN, Metric.BENCHMARK_RETURN,
                        Metric.BENCHMARK_MAX_DRAWDOWN), measures.stream().map(m -> m.metric()).toList());
        assertEquals(0, d("0.25").compareTo(measures.get(2).value()));
        assertEquals(0, d("0.2").compareTo(measures.get(3).value()));
    }

    @Test
    public void testLowerReturnAndSmallerDrawdownDoesNotFire()
    {
        assertEquals(0, kind(ReviewSignals.evaluate(riskInput("0.12", "0.10")), SignalKind.RETURN_FOR_RISK)
                        .count());
    }

    // --- 2.6 fund-duplication and held-via-funds ---

    private static final class Portfolio
    {
        private static final Instant RETRIEVED = Instant.parse("2026-02-01T12:00:00Z");
        private static final ProviderAccount SOURCE = new ProviderAccount("synthetic", "test");
        private final Map<HeldInstrument, InstrumentResolution> owned = new HashMap<>();
        private final Map<CompositionInstrument, InstrumentResolution> resolutions = new HashMap<>();
        private final Map<Identifier, FundComposition> compositions = new HashMap<>();
        private final List<Position> positions = new ArrayList<>();

        CompositionInstrument instrument(String id, AssetType type, String company)
        {
            var instrument = new CompositionInstrument("Synthetic " + id, Map.of("synthetic:instrument", id));
            var provenance = new Provenance(SOURCE, "record-" + id, RETRIEVED);
            var evidence = new InstrumentEvidence(instrument.identifiers(),
                            new Assertion<>(new Identifier("synthetic:instrument", id), provenance),
                            Optional.ofNullable(type).map(value -> new Assertion<>(value, provenance)),
                            Optional.ofNullable(company).map(value -> new Assertion<>(
                                            new Identifier("synthetic:company", value), provenance)));
            resolutions.put(instrument, new InstrumentResolver().resolve(instrument, List.of(evidence), ignored -> {
                throw new AssertionError("No network or enrichment during calculation");
            }, () -> false));
            return instrument;
        }

        HeldInstrument holding(String name, CompositionInstrument instrument, long amount)
        {
            var security = Instruments.instrument(name, "EUR");
            positions.add(new Position(security, BigDecimal.ONE, Money.of("EUR", amount)));
            owned.put(security, resolutions.get(instrument));
            return security;
        }

        void composition(CompositionInstrument fund, Object... rows)
        {
            var list = new ArrayList<Constituent>();
            for (int ii = 0; ii < rows.length; ii += 2)
                list.add(new Constituent((CompositionInstrument) rows[ii], Optional.of((String) rows[ii + 1])));
            compositions.put(resolutions.get(fund).instrument().orElseThrow(),
                            new FundComposition(new CompositionProvenance(SOURCE, fund, RETRIEVED, Optional.empty(),
                                            Optional.empty()), Denominator.TOTAL_FUND_NAV,
                                            ExposureBasis.PHYSICAL_HOLDINGS, Completeness.UNKNOWN, list));
        }

        SecuritiesValuation valuation()
        {
            long total = positions.stream().mapToLong(p -> p.value().getAmount()).sum();
            return new SecuritiesValuation(VALUATION, positions, List.of(), Money.of("EUR", total));
        }

        LookThroughResult lookThrough()
        {
            return new LookThroughEngine().calculate(valuation(), owned, resolutions, compositions, Map.of());
        }

        Input input()
        {
            var look = lookThrough();
            return new Input(List.of(), Optional.empty(), trades(List.of()), Optional.of(valuation()),
                            Optional.of(look), Optional.of(FundOverlap.of(look)));
        }
    }

    @Test
    public void testTwoFundsOverlappingBySeventyPercent()
    {
        var p = new Portfolio();
        var x = p.instrument("x", AssetType.EQUITY, "company-x");
        var y = p.instrument("y", AssetType.EQUITY, "company-y");
        var a = p.instrument("fund-a", AssetType.FUND, null);
        var b = p.instrument("fund-b", AssetType.FUND, null);
        var fundA = p.holding("Fund A", a, 20000);
        var fundB = p.holding("Fund B", b, 10000);
        p.composition(a, x, "0.4", y, "0.4");
        p.composition(b, x, "0.4", y, "0.3");

        var result = ReviewSignals.evaluate(p.input());
        var signals = kind(result, SignalKind.FUND_DUPLICATION).signals();
        assertEquals(1, signals.size());
        var subject = (FundPairSubject) signals.get(0).subject();
        assertEquals(fundA.uuid(), subject.firstUuid());
        assertEquals("Fund B", subject.secondName());
        assertEquals(0, d("0.7").compareTo(signals.get(0).measures().get(0).value()));
        assertEquals(0, d("2").compareTo(signals.get(0).measures().get(1).value()));
        assertEquals(0, d("200").compareTo(signals.get(0).ordering()));
        assertEquals(1, result.signalsOfFund(fundA.uuid()).size());
        assertEquals(1, result.signalsOfFund(fundB.uuid()).size());
    }

    @Test
    public void testFundsBelowTheThresholdAndANonDecomposedFund()
    {
        var p = new Portfolio();
        var x = p.instrument("x", AssetType.EQUITY, "company-x");
        var y = p.instrument("y", AssetType.EQUITY, "company-y");
        var a = p.instrument("fund-a", AssetType.FUND, null);
        var b = p.instrument("fund-b", AssetType.FUND, null);
        p.holding("Fund A", a, 20000);
        p.holding("Fund B", b, 10000);
        p.composition(a, x, "0.4", y, "0.4");
        p.composition(b, x, "0.1", y, "0.3");
        var result = ReviewSignals.evaluate(p.input());
        assertTrue(kind(result, SignalKind.FUND_DUPLICATION).evaluated());
        assertEquals(0, kind(result, SignalKind.FUND_DUPLICATION).count());

        // a fund without composition is not decomposed: a single decomposed fund is too few
        var single = new Portfolio();
        var x2 = single.instrument("x", AssetType.EQUITY, "company-x");
        var a2 = single.instrument("fund-a", AssetType.FUND, null);
        var b2 = single.instrument("fund-b", AssetType.FUND, null);
        single.holding("Fund A", a2, 20000);
        single.holding("Fund B", b2, 10000);
        single.composition(a2, x2, "0.4");
        var none = ReviewSignals.evaluate(single.input());
        assertEquals(Optional.of(NotEvaluated.FEWER_THAN_TWO_DECOMPOSED_FUNDS),
                        kind(none, SignalKind.FUND_DUPLICATION).reason());
    }

    private static Portfolio shareInFunds(String fundWeight)
    {
        var p = new Portfolio();
        var x = p.instrument("x", AssetType.EQUITY, "company-x");
        var y = p.instrument("y", AssetType.EQUITY, "company-y");
        var a = p.instrument("fund-a", AssetType.FUND, null);
        var b = p.instrument("fund-b", AssetType.FUND, null);
        p.holding("Direct X", x, 4000);
        p.holding("Direct Y", y, 16000);
        p.holding("Fund A", a, 40000);
        p.holding("Fund B", b, 40000);
        p.composition(a, x, fundWeight);
        p.composition(b, x, fundWeight);
        return p;
    }

    @Test
    public void testShareAlsoHeldThroughTwoFunds()
    {
        // 4 % direct and 2 * 0.8 % through the funds, of a total of 1000.00
        var result = ReviewSignals.evaluate(shareInFunds("0.02").input());
        var signals = kind(result, SignalKind.HELD_VIA_FUNDS).signals();
        assertEquals(1, signals.size());
        var measures = signals.get(0).measures();
        assertEquals(Metric.DIRECT_SHARE, measures.get(0).metric());
        assertEquals(0, d("0.04").compareTo(measures.get(0).value()));
        assertEquals(0, d("0.016").compareTo(measures.get(1).value()));
        var funds = measures.stream().filter(m -> m.metric() == Metric.FUND_CONTRIBUTION).toList();
        assertEquals(2, funds.size());
        assertTrue(funds.get(0).label().isPresent());
        var coverage = measures.stream().filter(m -> m.metric() == Metric.LOOK_THROUGH_COVERAGE).findFirst()
                        .orElseThrow();
        assertTrue(coverage.value().signum() > 0);
        assertTrue(signals.get(0).subject() instanceof ReviewSignals.CompanySubject);
    }

    @Test
    public void testSmallExposureThroughFundsDoesNotFire()
    {
        // 0.00375 of 40000 twice is 0.3 % of the total
        var result = ReviewSignals.evaluate(shareInFunds("0.00375").input());
        assertTrue(kind(result, SignalKind.HELD_VIA_FUNDS).evaluated());
        assertEquals(0, kind(result, SignalKind.HELD_VIA_FUNDS).count());
    }

    // --- 2.7 small-position, lot-at-loss, costs-vs-result ---

    private static Input securitiesInput(List<Trade> trades)
    {
        var big = Instruments.instrument("Big", "EUR");
        var small = Instruments.instrument("Leftover", "EUR");
        var positions = List.of(new Position(big, BigDecimal.ONE, Money.of("EUR", 99800)),
                        new Position(small, BigDecimal.ONE, Money.of("EUR", 200)));
        var valuation = new SecuritiesValuation(VALUATION, positions, List.of(), Money.of("EUR", 100000));
        var withTrades = new ArrayList<>(trades);
        return new Input(List.of(), Optional.empty(), trades(withTrades), Optional.of(valuation), Optional.empty(),
                        Optional.empty());
    }

    @Test
    public void testLeftoverPosition()
    {
        var result = ReviewSignals.evaluate(securitiesInput(List.of()));
        var signals = kind(result, SignalKind.SMALL_POSITION).signals();
        assertEquals(1, signals.size());
        assertEquals(0, d("0.002").compareTo(signals.get(0).measures().get(0).value()));
        assertEquals(0, d("0.005").compareTo(signals.get(0).threshold()));
    }

    @Test
    public void testRecentPurchaseIsNotASmallPosition()
    {
        var input = securitiesInput(List.of());
        var small = input.securities().orElseThrow().positions().get(1).security();
        var recent = open(small.uuid(), "2026-05-01", "2", "2");
        var result = ReviewSignals.evaluate(new Input(List.of(), Optional.empty(),
                        trades(List.of(recent)), input.securities(), Optional.empty(), Optional.empty()));
        assertEquals(0, kind(result, SignalKind.SMALL_POSITION).count());
        assertEquals(1, result.leftOut().get(LeftOut.RECENT_PURCHASE));
    }

    @Test
    public void testLotDownEighteenPercentWithoutBenchmark()
    {
        var lot = open("x", "2025-08-20", "2000", "1640");
        var ok = open("x", "2025-08-20", "2000", "1900");
        var result = ReviewSignals.evaluate(input(List.of(), Optional.empty(), trades(List.of(lot, ok))));
        var signals = kind(result, SignalKind.LOT_AT_LOSS).signals();
        assertEquals(1, signals.size());
        assertEquals(0, d("-0.18").compareTo(signals.get(0).measures().get(0).value()));
        assertEquals(3, signals.get(0).measures().size());
        assertEquals(1, result.signalsOfLot("x", day("2025-08-20"), d("10")).size());
    }

    @Test
    public void testLotAtLossShowsTheBenchmarkReturnWhenAvailable()
    {
        var lot = open("x", "2025-08-20", "2000", "1640");
        var series = Map.of(day("2025-08-19"), d("100"), VALUATION, d("110"));
        var bench = Optional.of(new BenchmarkInput(prices(series), List.of()));
        var signals = kind(ReviewSignals.evaluate(input(List.of(), bench, trades(List.of(lot)))),
                        SignalKind.LOT_AT_LOSS).signals();
        assertEquals(Metric.BENCHMARK_RETURN, signals.get(0).measures().get(3).metric());
        assertEquals(0, d("0.1").compareTo(signals.get(0).measures().get(3).value()));
    }

    @Test
    public void testCostsTakeAThirdOfTheGain()
    {
        // gross 300, fees and taxes 100, contribution 200
        var x = item("x", ONE_YEAR).costs("60", "40", "200");
        var result = ReviewSignals.evaluate(input(List.of(result(P1, "0.05", x)), Optional.empty(), SOME_TRADES));
        var signals = kind(result, SignalKind.COSTS_VS_RESULT).signals();
        assertEquals(1, signals.size());
        assertEquals(0, d("300").compareTo(signals.get(0).measures().get(0).value()));
        assertEquals(0, d("100").compareTo(signals.get(0).measures().get(1).value()));
        assertEquals(0, new BigDecimal("1").divide(d("3"), java.math.MathContext.DECIMAL64)
                        .compareTo(signals.get(0).measures().get(2).value()));
    }

    @Test
    public void testNegativeGrossResultDoesNotFire()
    {
        // gross -200 with fees 20: contribution -220
        var x = item("x", ONE_YEAR).costs("20", "0", "-220");
        var result = ReviewSignals.evaluate(input(List.of(result(P1, "0.05", x)), Optional.empty(), SOME_TRADES));
        assertTrue(kind(result, SignalKind.COSTS_VS_RESULT).evaluated());
        assertEquals(0, kind(result, SignalKind.COSTS_VS_RESULT).count());
    }

    @Test
    public void testSignalsOfAKindAreOrderedByValue()
    {
        var a = item("a", ONE_YEAR).costs("60", "40", "200").closing("500");
        var b = item("b", ONE_YEAR).costs("60", "40", "200").closing("900");
        var result = ReviewSignals.evaluate(input(List.of(result(P1, "0.05", a, b)), Optional.empty(), SOME_TRADES));
        var signals = kind(result, SignalKind.COSTS_VS_RESULT).signals();
        assertEquals("b", signals.get(0).subject().key());
        assertEquals("a", signals.get(1).subject().key());
        assertTrue(signals.get(0).anchor().startsWith("costs-vs-result-"));
    }

    // --- 2.8 not evaluated ---

    @Test
    public void testRunWithoutBenchmark()
    {
        var one = item("x", ONE_YEAR).ret("0.03");
        var result = ReviewSignals.evaluate(input(List.of(result(P1, "0.08", one)), Optional.empty(),
                        SOME_TRADES));
        assertEquals(Optional.of(NotEvaluated.NO_BENCHMARK), kind(result, SignalKind.BEHIND_BENCHMARK).reason());
        assertEquals(Optional.of(NotEvaluated.NO_BENCHMARK), kind(result, SignalKind.RETURN_FOR_RISK).reason());
        assertTrue(kind(result, SignalKind.BEHIND_PORTFOLIO).evaluated());
        assertTrue(kind(result, SignalKind.COSTS_VS_RESULT).evaluated());
        assertTrue(kind(result, SignalKind.LOT_AT_LOSS).evaluated());
    }

    @Test
    public void testFileWithoutTrades()
    {
        var result = ReviewSignals.evaluate(input(List.of(), benchmark(), trades(List.of())));
        for (var kind : List.of(SignalKind.BEHIND_BENCHMARK, SignalKind.BEHIND_PORTFOLIO,
                        SignalKind.RETURN_FOR_RISK, SignalKind.LOT_AT_LOSS, SignalKind.COSTS_VS_RESULT))
            assertEquals(Optional.of(NotEvaluated.NO_TRADES), kind(result, kind).reason());
        assertEquals(Optional.of(NotEvaluated.NO_LOOK_THROUGH), kind(result, SignalKind.HELD_VIA_FUNDS).reason());
        assertEquals(Optional.of(NotEvaluated.FEWER_THAN_TWO_DECOMPOSED_FUNDS),
                        kind(result, SignalKind.FUND_DUPLICATION).reason());
        assertEquals(Optional.of(NotEvaluated.NO_SECURITIES_VALUE), kind(result, SignalKind.SMALL_POSITION).reason());
        assertTrue(result.signals().isEmpty());
    }
}
