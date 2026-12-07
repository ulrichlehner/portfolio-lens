package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.source.PpModel.InstrumentExpenses;
import io.portfoliolens.source.PpModel.InstrumentGains;
import io.portfoliolens.source.PpModel.InstrumentPerformance;
import io.portfoliolens.source.PpModel.InstrumentPerformances;
import io.portfoliolens.source.PpModel.InstrumentValuation;
import io.portfoliolens.source.PpModel.Performance;
import io.portfoliolens.source.PpModel.PerformanceBreakdown;
import io.portfoliolens.source.PpModel.Trade;
import io.portfoliolens.source.PpModel.Trades;

/** The scenarios of the strategy-check spec on invented figures. */
public class StrategyCheckTest
{
    // exactly four years: 1,461 days of 365.25
    private static final LocalDate OPENING = LocalDate.of(2022, 5, 20);
    private static final LocalDate CLOSING = LocalDate.of(2026, 5, 20);
    private static final TaxRate RATE = new TaxRate(d("0.25"), true);

    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static void assertNumber(String expected, BigDecimal actual)
    {
        assertEquals(0, d(expected).compareTo(actual.setScale(6, java.math.RoundingMode.HALF_UP)), actual.toPlainString());
    }

    private static InstrumentPerformance item(String uuid, String value, String realized, String unrealized, String fees)
    {
        var zero = d("0");
        return new InstrumentPerformance(uuid, "Synthetic " + uuid, "EUR",
                        Optional.of(new InstrumentValuation(d("10"), zero, d(value), zero)),
                        Optional.of(new InstrumentGains(d(realized), zero, d(unrealized), zero)), Optional.empty(),
                        Optional.of(new InstrumentExpenses(d(fees), zero)), Optional.empty(), Optional.empty(),
                        Optional.empty());
    }

    private static Trade lot(String uuid, String start, String entry, String current)
    {
        return new Trade("open", "long", uuid, "Synthetic " + uuid, LocalDate.parse(start).atStartOfDay(),
                        Optional.empty(), d("10"), Optional.of(d(entry)), Optional.of(d(current)), Optional.empty(),
                        Optional.empty(), 0);
    }

    private static PerformanceAnalysis.PeriodResult history(List<InstrumentPerformance> items, List<Trade> trades)
    {
        var zero = d("0");
        var performance = new Performance(OPENING, CLOSING, "EUR", Optional.of(d("0.2")), Optional.empty(),
                        new PerformanceBreakdown(d("10000"), zero, zero, zero, zero, zero, zero, zero, d("10000")));
        return PerformanceAnalysis.analyse(new Period(Kind.SINCE_FIRST_TRADE, OPENING, CLOSING, true), performance,
                        new InstrumentPerformances(OPENING, CLOSING, "EUR", items),
                        new Trades("EUR", CLOSING, trades, List.of()), uuid -> InstrumentKind.OTHER);
    }

    private static StrategyCheck.Input input(List<InstrumentPerformance> items, List<Trade> trades,
                    Map<String, Optional<BigDecimal>> funds, String securities)
    {
        return input(items, trades, funds, securities, Optional.empty());
    }

    private static StrategyCheck.Input input(List<InstrumentPerformance> items, List<Trade> trades,
                    Map<String, Optional<BigDecimal>> funds, String securities,
                    Optional<BenchmarkComparison.BeforeTax> sinceFirst)
    {
        return new StrategyCheck.Input(history(items, trades), trades, Optional.of(RATE), funds, Optional.of(d("0.002")),
                        Optional.empty(), Optional.empty(), d(securities), sinceFirst);
    }

    @Test
    public void testCostOfActivityHasThreeParts()
    {
        // spec "Three parts": fees 400 and extra taxes of 2,000 against the benchmark over 4 years (paid 2,000, nothing
        // owed at a sale, the benchmark owes nothing), a fund of 50,000 that costs 0.2 % a year more than the
        // benchmark, securities of 80,000
        var fund = item("f-1", "50000", "8000", "0", "300");
        var share = item("s-1", "30000", "0", "0", "100");
        var sinceFirst = new BenchmarkComparison.BeforeTax(d("10000"), d("0"), d("80000"), d("80000"), d("2000"), d("0"),
                        List.of());
        var cost = StrategyCheck.cost(input(List.of(fund, share), List.of(), Map.of("f-1", Optional.of(d("0.004"))), "80000",
                        Optional.of(sinceFirst)));
        assertEquals(4.0, cost.years(), 1e-9);
        assertNumber("100", cost.fees());
        assertNumber("500", cost.taxes());
        assertNumber("100", cost.running());
        assertNumber("700", cost.total());
        assertEquals("0.88", cost.share().movePointRight(2).setScale(2, java.math.RoundingMode.HALF_UP).toPlainString());
        assertTrue(cost.unknownTer().isEmpty());
    }

    @Test
    public void testExtraTaxesFromTheComparisonStartUseTheShorterPeriodBasis()
    {
        // change comparison-start, D4: compared from 2024-05-20, two years before the closing; the portfolio earned
        // 8,000 in the window (3,000 realized and dividends, 5,000 unrealized), the benchmark 6,000; at 25 % that is
        // 2,000 against 1,500, so 500 extra taxes over two years. The taxes actually paid are not used.
        var sinceFirst = new BenchmarkComparison.BeforeTax(d("8000"), d("6000"), d("80000"), d("80000"), d("9999"),
                        d("5000"), List.of(new BenchmarkComparison.TaxItem(d("9999"), d("3000"), d("5000"))));
        var in = new StrategyCheck.Input(history(List.of(), List.of()), List.of(), Optional.of(RATE), Map.of(),
                        Optional.of(d("0.002")), Optional.empty(), Optional.empty(), d("80000"), Optional.of(sinceFirst),
                        Optional.of(LocalDate.of(2024, 5, 20)));
        assertTrue(in.taxStep().isEmpty());
        assertEquals(500 / (730 / 365.25), StrategyCheck.cost(in).taxes().doubleValue(), 1e-6);

        var whole = new StrategyCheck.Input(history(List.of(), List.of()), List.of(), Optional.of(RATE), Map.of(),
                        Optional.of(d("0.002")), Optional.empty(), Optional.empty(), d("80000"), Optional.of(sinceFirst));
        assertTrue(whole.taxStep().isPresent());
    }

    @Test
    public void testFundFeesAYear()
    {
        // spec "Funds and shares" (change add-new-page-approach-view): two funds of 50,000 at 0.4 % and 20,000 at
        // 0.1 %, a share of 30,000; the benchmark's 0.2 % on the same 100,000
        var a = item("f-1", "50000", "0", "0", "0");
        var b = item("f-2", "20000", "0", "0", "0");
        var share = item("s-1", "30000", "0", "0", "0");
        var cost = StrategyCheck.cost(input(List.of(a, b, share), List.of(),
                        Map.of("f-1", Optional.of(d("0.004")), "f-2", Optional.of(d("0.001"))), "100000"));
        var funds = cost.funds().orElseThrow();
        assertNumber("220", funds.portfolio());
        assertNumber("200", funds.benchmark());
        assertTrue(funds.unknown().isEmpty());
    }

    @Test
    public void testFundFeesNameUnknownFunds()
    {
        var a = item("f-1", "50000", "0", "0", "0");
        var b = item("f-2", "20000", "0", "0", "0");
        var cost = StrategyCheck.cost(input(List.of(a, b), List.of(), Map.of("f-1", Optional.of(d("0.004")), "f-2",
                        Optional.empty()), "70000"));
        var funds = cost.funds().orElseThrow();
        assertNumber("200", funds.portfolio());
        assertEquals(List.of("Synthetic f-2"), funds.unknown());
        // spec "One fund unknown" (change add-new-page-try-view)
        assertEquals(1, cost.ters().size());
        assertEquals("f-1", cost.ters().get(0).uuid());
        assertNumber("0.004", cost.ters().get(0).ter());
    }

    @Test
    public void testUnknownTerIsNamedAndLeftOut()
    {
        var fund = item("f-1", "50000", "0", "0", "0");
        var cost = StrategyCheck.cost(input(List.of(fund), List.of(), Map.of("f-1", Optional.empty()), "50000"));
        assertNumber("0", cost.running());
        assertEquals(List.of("Synthetic f-1"), cost.unknownTer());
    }

    @Test
    public void testChainFromBeforeCostsToAfterTaxes()
    {
        // spec "Excess before costs": mean excess before taxes +0.6 %, fees 0.125 %, running costs 0.125 %, extra
        // taxes 0.25 % of a securities value of 80,000
        var cost = new StrategyCheck.Cost(d("100"), d("200"), d("100"), d("400"), d("0.005"), List.of(), 4);
        var risk = new MonthlyReturns.Risk(60, 0.006, 0.03, Optional.of(0.2), 1.0, 0.006, 0, Optional.of(96.0), 0, Optional.empty());
        var chain = StrategyCheck.chain(cost, new StrategyCheck.Evidence(List.of(), 60, Optional.of(risk)), d("80000"))
                        .orElseThrow();
        assertEquals(0.0085, chain.beforeCosts(), 1e-9);
        assertEquals(0.006, chain.beforeTax(), 1e-9);
        assertEquals(0.0035, chain.afterTax(), 1e-9);
    }

    @Test
    public void testNoChainWithoutTheMeasures()
    {
        var cost = new StrategyCheck.Cost(d("100"), d("200"), d("100"), d("400"), d("0.005"), List.of(), 4);
        assertTrue(StrategyCheck.chain(cost, new StrategyCheck.Evidence(List.of(), 20, Optional.empty()), d("80000"))
                        .isEmpty());
    }

    private static Optional<StrategyCheck.Range> middle(double r)
    {
        return Optional.of(new StrategyCheck.Range(r - 0.05, r, r + 0.05, 20, 5));
    }

    private static StrategyCheck.Switch onlySwitch(StrategyCheck.Input in, Optional<StrategyCheck.Range> range)
    {
        var switches = StrategyCheck.switches(in, range);
        assertEquals(1, switches.size());
        return switches.get(0);
    }

    @Test
    public void testBreakEvenOfKeepingAFund()
    {
        // spec "Break-even": 20,000 with 4,000 unrealized gains at 25 %, TER 0.6 % against 0.2 %, middle return 6 %;
        // both sides sold at the end, so keeping does better unless the fund trails by more than about 0.27 % (5 years)
        // and 0.24 % (10 years) a year
        var fund = item("f-1", "20000", "0", "4000", "0");
        var s = onlySwitch(input(List.of(fund), List.of(), Map.of("f-1", Optional.of(d("0.006"))), "20000"), middle(0.06));
        assertNumber("1000", s.taxNow());
        assertNumber("0.004", s.costDifference().orElseThrow());
        assertNumber("-0.002693", s.breakEven().get(5));
        assertNumber("-0.002364", s.breakEven().get(10));
    }

    @Test
    public void testBreakEvenInAFlatMarketIsZero()
    {
        // spec "Flat benchmark": keeping only postpones the tax
        var fund = item("f-1", "20000", "0", "4000", "0");
        var s = onlySwitch(input(List.of(fund), List.of(), Map.of("f-1", Optional.of(d("0.006"))), "20000"), middle(0.0));
        assertNumber("1000", s.taxNow());
        assertNumber("0", s.breakEven().get(5));
        assertNumber("0", s.breakEven().get(10));
    }

    @Test
    public void testBreakEvenWithoutARangeAssumesZero()
    {
        // spec "No return range": 0 % is assumed
        assertEquals(0.0, StrategyCheck.assumedReturn(Optional.empty()));
        assertEquals(0.06, StrategyCheck.assumedReturn(middle(0.06)), 1e-12);
        var fund = item("f-1", "20000", "0", "4000", "0");
        var s = onlySwitch(input(List.of(fund), List.of(), Map.of("f-1", Optional.of(d("0.006"))), "20000"),
                        Optional.empty());
        assertNumber("0", s.breakEven().get(5));
        assertNumber("0", s.breakEven().get(10));
    }

    @Test
    public void testSwitchTaxLessTaxPrepaidOnDeemedIncome()
    {
        // spec "Tax prepaid on deemed income": 1,000 unrealized at 27.5 %, 150 paid without a sale or dividend
        var zero = d("0");
        var fund = new InstrumentPerformance("f-1", "Synthetic f-1", "EUR",
                        Optional.of(new InstrumentValuation(d("10"), zero, d("10000"), zero)),
                        Optional.of(new InstrumentGains(zero, zero, d("1000"), zero)), Optional.empty(),
                        Optional.of(new InstrumentExpenses(zero, d("150"))), Optional.empty(), Optional.empty(),
                        Optional.empty());
        var in = new StrategyCheck.Input(history(List.of(fund), List.of()), List.of(),
                        Optional.of(new TaxRate(d("0.275"), true)), Map.of("f-1", Optional.of(d("0.006"))),
                        Optional.of(d("0.002")), Optional.empty(), Optional.empty(), d("10000"), Optional.empty());
        assertNumber("125", onlySwitch(in, middle(0.06)).taxNow());
    }

    @Test
    public void testNoGainToTax()
    {
        // spec "No gain to tax": no tax now, so keeping and switching are equal at the benchmark's return
        var fund = item("f-1", "20000", "0", "-500", "0");
        var s = onlySwitch(input(List.of(fund), List.of(), Map.of("f-1", Optional.of(d("0.006"))), "20000"), middle(0.06));
        assertNumber("0", s.taxNow());
        assertNumber("0", s.breakEven().get(5));
        assertNumber("0", s.breakEven().get(10));
    }

    @Test
    public void testSaleShowsTaxAndOffsettingLosses()
    {
        // spec "Gain and offsetting losses": a gain of 3,000 over two lots, another position with lots at a loss of 800
        var trades = List.of(lot("a", "2023-01-10", "5000", "7000"), lot("a", "2024-03-01", "4000", "5000"),
                        lot("b", "2023-06-01", "3000", "2500"), lot("b", "2024-06-01", "2000", "1700"),
                        lot("c", "2024-01-01", "1000", "1200"));
        var in = input(List.of(), trades, Map.of(), "17400");
        var sales = StrategyCheck.sales(in, StrategyCheck.openLots(trades));
        var a = sales.stream().filter(s -> s.uuid().equals("a")).findFirst().orElseThrow();
        assertEquals(List.of(LocalDate.of(2023, 1, 10), LocalDate.of(2024, 3, 1)),
                        a.lots().stream().map(StrategyCheck.Lot::start).toList());
        assertNumber("3000", a.gain());
        assertNumber("750", a.tax());
        assertNumber("-800", a.offsets().stream().map(StrategyCheck.Lot::gain).reduce(BigDecimal.ZERO, BigDecimal::add));
        // a position at a loss has no tax and no offsets
        var b = sales.stream().filter(s -> s.uuid().equals("b")).findFirst().orElseThrow();
        assertNumber("0", b.tax());
        assertTrue(b.offsets().isEmpty());
    }

    @Test
    public void testCostDragUsesTheBenchmarksRange()
    {
        // ten years of a benchmark that grows 5 % a year: every rolling window returns 5 %
        var series = new java.util.TreeMap<LocalDate, BigDecimal>();
        for (var day = LocalDate.of(2016, 1, 1); !day.isAfter(LocalDate.of(2026, 1, 1)); day = day.plusMonths(1))
            series.put(day, BigDecimal.valueOf(100 * Math.pow(1.05, (day.toEpochDay() - 16801) / 365.25)));
        var range = StrategyCheck.range(new BenchmarkPrices(series, "EUR", "EUR", Map.of())).orElseThrow();
        assertEquals(0.05, range.middle(), 0.001);
        assertEquals(10, range.historyYears());
        assertEquals(5, range.window());
        var fund = item("f-1", "10000", "0", "0", "0");
        var drags = StrategyCheck.drags(input(List.of(fund), List.of(), Map.of("f-1", Optional.of(d("0.01"))), "10000"),
                        Optional.of(range));
        assertNumber("100", drags.get(0).yearly());
        // 10,000 x (1.05^5 - 1.04^5)
        var expected = 10000 * (Math.pow(1 + range.middle(), 5) - Math.pow(1 + range.middle() - 0.01, 5));
        assertEquals(expected, drags.get(0).byHorizon().get(5).get(1).doubleValue(), 0.01);
    }
}
