package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.source.PpModel.InstrumentGains;
import io.portfoliolens.source.PpModel.InstrumentPerformance;
import io.portfoliolens.source.PpModel.InstrumentPerformances;
import io.portfoliolens.source.PpModel.InstrumentTimeWeighted;
import io.portfoliolens.source.PpModel.InstrumentValuation;
import io.portfoliolens.source.PpModel.Performance;
import io.portfoliolens.source.PpModel.PerformanceBreakdown;
import io.portfoliolens.source.PpModel.Trade;
import io.portfoliolens.source.PpModel.Trades;

/** The scenarios of the benchmark-comparison spec on invented figures. */
public class BenchmarkComparisonTest
{
    private static final LocalDate OPENING = LocalDate.of(2025, 12, 31);
    private static final LocalDate CLOSING = LocalDate.of(2026, 5, 20);
    private static final Period YTD = new Period(Kind.YEAR_TO_DATE, OPENING, CLOSING, true);

    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static void assertNumber(String expected, Optional<BigDecimal> actual)
    {
        assertTrue(actual.isPresent());
        assertEquals(0, d(expected).compareTo(actual.get()), actual.get().toPlainString());
    }

    private static BenchmarkPrices prices(Map<LocalDate, BigDecimal> series)
    {
        return new BenchmarkPrices(series, "EUR", "EUR", Map.of());
    }

    private static Performance performance(String ttwror)
    {
        var zero = d("0");
        return new Performance(OPENING, CLOSING, "EUR", Optional.of(d(ttwror)), Optional.empty(),
                        new PerformanceBreakdown(d("10000"), zero, zero, zero, zero, zero, zero, zero, d("10000")));
    }

    private static InstrumentPerformance item(String uuid, String unrealized, String ttwror)
    {
        var zero = d("0");
        return new InstrumentPerformance(uuid, "Name " + uuid, "EUR",
                        Optional.of(new InstrumentValuation(d("50"), zero, d("5300"), zero)),
                        Optional.of(new InstrumentGains(zero, zero, d(unrealized), zero)), Optional.empty(),
                        Optional.empty(), Optional.empty(),
                        Optional.of(new InstrumentTimeWeighted(Optional.of(d(ttwror)), Optional.empty())),
                        Optional.empty());
    }

    private static Trade lot(String uuid, String start, String entry, String exit)
    {
        return new Trade("open", "long", uuid, "Name " + uuid, LocalDate.parse(start).atStartOfDay(),
                        Optional.empty(), d("50"), Optional.ofNullable(entry).map(BigDecimal::new),
                        Optional.ofNullable(exit).map(BigDecimal::new), Optional.empty(), Optional.empty(), 0);
    }

    private static PerformanceAnalysis.PeriodResult analyse(String ttwror, InstrumentPerformance item, Trade... lots)
    {
        return PerformanceAnalysis.analyse(YTD, performance(ttwror),
                        new InstrumentPerformances(OPENING, CLOSING, "EUR", List.of(item)),
                        new Trades("EUR", CLOSING, List.of(lots), List.of()), uuid -> InstrumentKind.OTHER);
    }

    @Test
    public void testPortfolioAheadBy1Point5Points()
    {
        var series = prices(Map.of(OPENING, d("100"), CLOSING, d("107.5")));
        var result = BenchmarkComparison.compare(analyse("0.09", item("u-1", "0", "0.09"),
                        lot("u-1", "2026-02-10", "5000", "5300")), series);
        assertNumber("0.075", result.benchmarkReturn());
        assertNumber("0.015", result.excess());
    }

    @Test
    public void testPositionBoughtDuringThePeriodUsesTheDayBeforeThePurchase()
    {
        var series = prices(Map.of(OPENING, d("50"), LocalDate.of(2026, 2, 9), d("100"),
                        LocalDate.of(2026, 2, 10), d("101"), CLOSING, d("109")));
        var result = BenchmarkComparison.compare(analyse("0.05", item("u-1", "300", "0.06"),
                        lot("u-1", "2026-02-10", "5000", "5300")), series);
        var instrument = result.instruments().get(0);
        // from 2026-02-09, not from the start of the year
        assertNumber("0.09", instrument.benchmarkReturn());
        assertNumber("-0.03", instrument.excessReturn());
        // 300 earned, 5000 x 9 % = 450 in the benchmark
        assertNumber("-150", instrument.moneyExcess());
        assertFalse(instrument.partial());
    }

    @Test
    public void testLotCarriedIntoThePeriodStartsAtTheOpeningDate()
    {
        var series = prices(Map.of(OPENING, d("100"), CLOSING, d("110")));
        var carried = new Trade("open", "long", "u-1", "n", LocalDateTime.of(2025, 6, 1, 0, 0), Optional.empty(),
                        d("50"), Optional.of(d("4000")), Optional.of(d("5300")), Optional.empty(), Optional.empty(), 0);
        var instrument = item("u-1", "300", "0.06");
        var result = BenchmarkComparison.compare(analyse("0.05", instrument, carried), series);
        assertNumber("0.1", result.instruments().get(0).benchmarkReturn());
        // capital is the opening value, which the invented item reports as 0: 300 - 0 x 10 %
        assertNumber("300", result.instruments().get(0).moneyExcess());
    }

    @Test
    public void testWindowBeforeHistoryIsNotAvailableAndNeverZero()
    {
        var series = prices(Map.of(LocalDate.of(2026, 3, 2), d("100"), CLOSING, d("110")));
        var result = BenchmarkComparison.compare(analyse("0.05", item("u-1", "300", "0.06"),
                        lot("u-1", "2026-02-10", "5000", "5300")), series);
        assertEquals(Optional.empty(), result.benchmarkReturn());
        assertEquals(Optional.empty(), result.excess());
        assertEquals(Optional.empty(), result.instruments().get(0).benchmarkReturn());
        assertEquals(Optional.empty(), result.instruments().get(0).moneyExcess());
    }

    @Test
    public void testOneUndefinedLotMakesTheMoneyExcessPartial()
    {
        // the first lot starts before the history, the second inside it
        var series = prices(Map.of(LocalDate.of(2026, 2, 20), d("100"), CLOSING, d("110")));
        var result = BenchmarkComparison.compare(analyse("0.05", item("u-1", "300", "0.06"),
                        lot("u-1", "2026-02-10", "5000", "5300"), lot("u-1", "2026-02-25", "1000", "1100")), series);
        var instrument = result.instruments().get(0);
        assertTrue(instrument.partial());
        // only the second lot is compared: 300 - 1000 x 10 %
        assertNumber("200", instrument.moneyExcess());
    }

    @Test
    public void testOpenLotBehindTheBenchmark()
    {
        var series = prices(Map.of(LocalDate.of(2026, 1, 1), d("100"), CLOSING, d("131")));
        var lots = BenchmarkComparison.openLots(
                        new Trades("EUR", CLOSING, List.of(lot("u-1", "2026-01-02", "1000", "1140")), List.of()),
                        series, CLOSING);
        assertEquals(1, lots.size());
        var lot = lots.get(0);
        assertNumber("0.14", Optional.of(lot.lotReturn()));
        assertNumber("0.31", lot.benchmarkReturn());
        assertNumber("-0.17", lot.excessReturn());
        assertNumber("-170", lot.moneyDifference());
        assertFalse(lot.shortHolding());
    }

    @Test
    public void testShortHoldingAndLeftOutLots()
    {
        var series = prices(Map.of(LocalDate.of(2026, 5, 1), d("100"), CLOSING, d("101")));
        var closed = new Trade("closed", "long", "u-2", "n", LocalDateTime.of(2026, 1, 5, 0, 0),
                        Optional.of(LocalDateTime.of(2026, 3, 5, 0, 0)), d("1"), Optional.of(d("10")),
                        Optional.of(d("11")), Optional.empty(), Optional.empty(), 0);
        var shortTrade = new Trade("open", "short", "u-3", "n", LocalDateTime.of(2026, 5, 5, 0, 0), Optional.empty(),
                        d("1"), Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty(), 0);
        var noEntry = lot("u-4", "2026-05-05", null, "100");
        var recent = lot("u-1", "2026-05-10", "1000", "1010");
        var lots = BenchmarkComparison.openLots(
                        new Trades("EUR", CLOSING, List.of(closed, shortTrade, noEntry, recent), List.of()), series,
                        CLOSING);
        assertEquals(1, lots.size());
        assertTrue(lots.get(0).shortHolding());
    }

    @Test
    public void testOpenLotWithoutBenchmarkReturn()
    {
        var series = prices(Map.of());
        var lot = BenchmarkComparison.openLots(
                        new Trades("EUR", CLOSING, List.of(lot("u-1", "2026-01-02", "1000", "1140")), List.of()),
                        series, CLOSING).get(0);
        assertEquals(Optional.empty(), lot.benchmarkReturn());
        assertEquals(Optional.empty(), lot.moneyDifference());
    }

    /** An instrument with gains and taxes; its contribution is gains less taxes. */
    private static InstrumentPerformance taxed(String uuid, String unrealized, String taxes)
    {
        var zero = d("0");
        return new InstrumentPerformance(uuid, "Name " + uuid, "EUR",
                        Optional.of(new InstrumentValuation(d("50"), zero, d("5300"), zero)),
                        Optional.of(new InstrumentGains(zero, zero, d(unrealized), zero)), Optional.empty(),
                        Optional.of(new io.portfoliolens.source.PpModel.InstrumentExpenses(zero, d(taxes))),
                        Optional.empty(), Optional.of(new InstrumentTimeWeighted(Optional.of(d("0.06")), Optional.empty())),
                        Optional.empty());
    }

    private static PerformanceAnalysis.PeriodResult analyseAll(List<InstrumentPerformance> items, Trade... lots)
    {
        return PerformanceAnalysis.analyse(YTD, performance("0.05"), new InstrumentPerformances(OPENING, CLOSING, "EUR", items),
                        new Trades("EUR", CLOSING, List.of(lots), List.of()), uuid -> InstrumentKind.OTHER);
    }

    @Test
    public void testMoneyExcessIsBeforeTaxes()
    {
        // spec scenario "Money excess": contribution 300 after taxes of 40, the benchmark would have earned 450
        var series = prices(Map.of(LocalDate.of(2026, 2, 9), d("100"), CLOSING, d("109")));
        var result = BenchmarkComparison.compare(analyseAll(List.of(taxed("u-1", "340", "40")),
                        lot("u-1", "2026-02-10", "5000", "5300")), series);
        var instrument = result.instruments().get(0);
        assertNumber("340", Optional.of(instrument.beforeTax()));
        assertNumber("450", Optional.of(instrument.earned()));
        assertNumber("-110", instrument.moneyExcess());
        assertTrue(instrument.comparedInFull());
    }

    /** An instrument held at the opening with the given values, gains, dividends and taxes. */
    private static InstrumentPerformance held(String uuid, String opening, String closing, String unrealized,
                    String dividends, String taxes)
    {
        var zero = d("0");
        return new InstrumentPerformance(uuid, "Name " + uuid, "EUR",
                        Optional.of(new InstrumentValuation(d("50"), d(opening), d(closing), zero)),
                        Optional.of(new InstrumentGains(zero, zero, d(unrealized), zero)),
                        Optional.of(new io.portfoliolens.source.PpModel.InstrumentIncome(d(dividends), 1, Optional.empty())),
                        Optional.of(new io.portfoliolens.source.PpModel.InstrumentExpenses(zero, d(taxes))),
                        Optional.empty(), Optional.of(new InstrumentTimeWeighted(Optional.of(d("0.06")), Optional.empty())),
                        Optional.empty());
    }

    @Test
    public void testPortfolioBeforeTaxesAgainstTheMirroredAccount()
    {
        // spec scenario "Behind before taxes": worth 70,000 at the opening, 6,000 earned after taxes of 900, the
        // account would have earned 7,400
        var series = prices(Map.of(OPENING, d("100"), CLOSING, d("110.5714285714")));
        var result = BenchmarkComparison.compare(analyseAll(List.of(held("u-1", "50000", "54500", "4500", "0", "600"),
                        held("u-2", "20000", "22400", "2400", "0", "300")), lot("u-1", "2025-05-02", "45000", "54500"),
                        lot("u-2", "2025-05-02", "18000", "22400")), series);
        var b = result.beforeTax().orElseThrow();
        assertNumber("6900", Optional.of(b.beforeTax()));
        assertNumber("70000", Optional.of(b.capital()));
        assertEquals(-500, b.difference().doubleValue(), 0.01);
        assertEquals(0.0986, b.portfolioReturn().doubleValue(), 0.00005);
        assertEquals(0.1057, b.benchmarkReturn().doubleValue(), 0.00005);
        assertNumber("1", Optional.of(b.coverage()));
        assertTrue(b.leftOut().isEmpty());
    }

    @Test
    public void testInstrumentWithAPurchaseWithoutValueDoesNotCount()
    {
        // spec scenario "Instrument with a lot that cannot be compared": u-2 has a purchase without a value
        var series = prices(Map.of(OPENING, d("100"), LocalDate.of(2026, 2, 25), d("104"), CLOSING, d("110")));
        var result = BenchmarkComparison.compare(analyseAll(List.of(held("u-1", "1000", "1300", "300", "0", "0"),
                        held("u-2", "5000", "5300", "300", "0", "0")), lot("u-1", "2025-05-02", "900", "1300"),
                        lot("u-2", "2025-05-02", "4000", "4400"), lot("u-2", "2026-02-25", null, "900")), series);
        var b = result.beforeTax().orElseThrow();
        // only u-1 counts: 300 against 1,000 x 10 %
        assertNumber("1000", Optional.of(b.capital()));
        assertEquals(200, b.difference().doubleValue(), 0.01);
        assertTrue(b.coverage().doubleValue() < 1);
        assertEquals(Map.of(TradeMirror.Exclusion.NO_VALUE, 1), b.leftOut());
    }

    @Test
    public void testDividendTakenOut()
    {
        // spec scenario "Dividend taken out": bought for 10,000 at 100, 200 paid out at 110, worth 10,500 at 121
        var bought = LocalDate.of(2026, 2, 10);
        var paid = LocalDate.of(2026, 4, 1);
        var series = prices(Map.of(OPENING, d("98"), bought, d("100"), paid, d("110"), CLOSING, d("121")));
        var result = BenchmarkComparison.compare(analyseAll(List.of(held("u-1", "0", "10500", "500", "200", "0")),
                        lot("u-1", "2026-02-10", "10000", "10500")), series, Optional.empty(),
                        Map.of("u-1", List.of(new TradeMirror.Dividend(paid, d("200")))));
        var b = result.beforeTax().orElseThrow();
        assertNumber("700", Optional.of(b.beforeTax()));
        assertEquals(2080, b.earned().doubleValue(), 0.01);
        assertEquals(-1380, b.difference().doubleValue(), 0.01);
    }

    @Test
    public void testDepositKeptInCashChangesNothing()
    {
        // spec scenario "Deposit kept in cash": the portfolio's cash is not part of either side
        var series = prices(Map.of(OPENING, d("100"), CLOSING, d("110")));
        var instruments = List.of(held("u-1", "10000", "10600", "600", "0", "0"));
        var lots = new Trade[] { lot("u-1", "2025-05-02", "9000", "10600") };
        var withoutCash = BenchmarkComparison.compare(analyseAll(instruments, lots), series).beforeTax().orElseThrow();
        var withCash = BenchmarkComparison.compare(PerformanceAnalysis.analyse(YTD, cash("50000"),
                        new InstrumentPerformances(OPENING, CLOSING, "EUR", instruments),
                        new Trades("EUR", CLOSING, List.of(lots), List.of()), uuid -> InstrumentKind.OTHER), series)
                        .beforeTax().orElseThrow();
        assertEquals(0, withoutCash.difference().compareTo(withCash.difference()));
        assertEquals(0, withoutCash.capital().compareTo(withCash.capital()));
    }

    /** A portfolio with a deposit of {@code deposit} kept in cash for the whole period. */
    private static Performance cash(String deposit)
    {
        var zero = d("0");
        return new Performance(OPENING, CLOSING, "EUR", Optional.of(d("0.01")), Optional.empty(),
                        new PerformanceBreakdown(d("10000").add(d(deposit)), zero, zero, zero, zero, zero, zero, zero,
                                        d("10600").add(d(deposit))));
    }

    @Test
    public void testNoInstrumentComparedHasNoPortfolioComparison()
    {
        var series = prices(Map.of(LocalDate.of(2026, 3, 2), d("100"), CLOSING, d("110")));
        var result = BenchmarkComparison.compare(analyseAll(List.of(taxed("u-1", "300", "0")),
                        lot("u-1", "2026-02-10", "5000", "5300")), series);
        assertEquals(Optional.empty(), result.beforeTax());
    }

    @Test
    public void testAfterTaxesOnTheLiquidationBasis()
    {
        // spec "Behind after taxes": 6,900 before taxes on 70,000, taxes of 900 paid on realized gains and dividends of
        // 3,600, unrealized 3,000, benchmark 7,400, 25 %
        var b = new BenchmarkComparison.BeforeTax(d("6900"), d("7400"), d("70000"), d("70000"), d("900"), d("3000"),
                        List.of(new BenchmarkComparison.TaxItem(d("900"), d("3600"), d("3000"))));
        var a = b.afterTax(d("0.25"));
        assertNumber("5250", Optional.of(a.portfolio()));
        assertNumber("5550", Optional.of(a.benchmark()));
        assertNumber("-300", Optional.of(a.difference()));
        assertEquals(0.0750, a.portfolioReturn().doubleValue(), 0.00005);
        assertEquals(0.0793, a.benchmarkReturn().doubleValue(), 0.00005);
        // spec "Benchmark at a loss": no tax on its side
        var loss = new BenchmarkComparison.BeforeTax(d("6900"), d("-200"), d("70000"), d("70000"), d("900"), d("3000"),
                        List.of(new BenchmarkComparison.TaxItem(d("900"), d("3600"), d("3000")))).afterTax(d("0.25"));
        assertNumber("-200", Optional.of(loss.benchmark()));
        // spec "Fund tax paid in advance": 150 paid on deemed income, no sale or dividend, unrealized 1,000 at 27.5 %
        var fund = new BenchmarkComparison.BeforeTax(d("1000"), d("1000"), d("10000"), d("10000"), d("150"), d("1000"),
                        List.of(new BenchmarkComparison.TaxItem(d("150"), d("0"), d("1000")))).afterTax(d("0.275"));
        // a sale today costs 275 less the 150 already paid; the portfolio nets 1,000 - 150 - 125 = 725, the benchmark 725
        assertNumber("725", Optional.of(fund.portfolio()));
        assertNumber("725", Optional.of(fund.benchmark()));
        // spec "Sale of an old gain": in a shorter period the fund is taxed on its 500 of the period, not on the tax paid
        var shortPeriod = new BenchmarkComparison.BeforeTax(d("500"), d("400"), d("10000"), d("10000"), d("2750"), d("0"),
                        List.of(new BenchmarkComparison.TaxItem(d("2750"), d("500"), d("0")))).afterTax(d("0.275"), false);
        assertNumber("362.5", Optional.of(shortPeriod.portfolio()));
        assertNumber("290", Optional.of(shortPeriod.benchmark()));
    }

    @Test
    public void testTaxRateFromBookingsSetOrNone()
    {
        // spec "Rate from the bookings": ratios 27.5 %, 29 % and 13 % (withholding abroad) have the median 27.5 %,
        // which is the Austrian flat rate; a fund with taxes but no sale or dividend does not count
        var history = Optional.of(analyseAll(List.of(booked("u-1", "1000", "275"), booked("u-2", "1000", "290"),
                        booked("u-3", "1000", "130"), booked("u-4", "0", "150"))));
        var inferred = TaxRate.of(Optional.empty(), history).orElseThrow();
        assertNumber("0.275", Optional.of(inferred.rate()));
        assertEquals(Optional.of("Austrian capital gains tax"), inferred.name());
        assertFalse(inferred.set());
        // far from every known flat rate: the median itself
        var other = TaxRate.of(Optional.empty(), Optional.of(analyseAll(List.of(booked("u-1", "1000", "150"))))).orElseThrow();
        assertNumber("0.15", Optional.of(other.rate()));
        assertEquals(Optional.empty(), other.name());
        // spec "Rate set"
        var set = TaxRate.of(Optional.of(d("0.185")), history).orElseThrow();
        assertNumber("0.185", Optional.of(set.rate()));
        assertTrue(set.set());
        // spec "No rate": nothing paid on positive gains
        var zero = d("0");
        var untaxed = new InstrumentPerformance("u-2", "Name u-2", "EUR", Optional.empty(),
                        Optional.of(new InstrumentGains(d("4000"), zero, zero, zero)), Optional.empty(), Optional.empty(),
                        Optional.empty(), Optional.empty(), Optional.empty());
        assertEquals(Optional.empty(), TaxRate.of(Optional.empty(), Optional.of(analyseAll(List.of(untaxed)))));
    }

    /** An instrument with realized gains and the taxes booked on it. */
    private static InstrumentPerformance booked(String uuid, String realized, String taxes)
    {
        var zero = d("0");
        return new InstrumentPerformance(uuid, "Name " + uuid, "EUR", Optional.empty(),
                        Optional.of(new InstrumentGains(d(realized), zero, zero, zero)), Optional.empty(),
                        Optional.of(new io.portfoliolens.source.PpModel.InstrumentExpenses(zero, d(taxes))), Optional.empty(),
                        Optional.empty(), Optional.empty());
    }

    // ---- change benchmark-best-practice

    @Test
    public void testPeriodExcessIsBeforeTaxes()
    {
        // spec "Portfolio ahead": 8.2 % after taxes, taxes of 80 on 10,000 give 9.0 % before taxes; the benchmark 7.5 %
        var zero = d("0");
        var performance = new Performance(OPENING, CLOSING, "EUR", Optional.of(d("0.082")), Optional.empty(),
                        new PerformanceBreakdown(d("10000"), zero, zero, zero, zero, d("-80"), zero, zero, d("10820")));
        var result = PerformanceAnalysis.analyse(YTD, performance,
                        new InstrumentPerformances(OPENING, CLOSING, "EUR", List.of(item("u-1", "0", "0.09"))),
                        new Trades("EUR", CLOSING, List.of(lot("u-1", "2026-02-10", "5000", "5300")), List.of()),
                        uuid -> InstrumentKind.OTHER);
        var compared = BenchmarkComparison.compare(result, prices(Map.of(OPENING, d("100"), CLOSING, d("107.5"))));
        assertNumber("0.09", compared.portfolioBeforeTax());
        assertNumber("0.082", compared.portfolioReturn());
        assertNumber("0.015", compared.excess());
    }

    @Test
    public void testMonthlyReturnsDecideThePeriod()
    {
        // linked months take the place of the period's own add-back
        var monthly = new MonthlyReturns(OPENING, CLOSING, List.of(new MonthlyReturns.Interval(OPENING, CLOSING,
                        Optional.of(d("0.1")), d("10000"), d("0"), d("0"))));
        var compared = BenchmarkComparison.compare(analyse("0.09", item("u-1", "0", "0.09"),
                        lot("u-1", "2026-02-10", "5000", "5300")), prices(Map.of(OPENING, d("100"), CLOSING, d("107.5"))),
                        Optional.of(monthly));
        assertNumber("0.025", compared.excess());
    }

    @Test
    public void testInstrumentExcessIsBeforeTaxes()
    {
        // spec "Excess before taxes" (change instrument-return-basis): PP's +6.0 % is already before the taxes of
        // 40, so nothing is added back against the benchmark's +9.0 %
        var series = prices(Map.of(LocalDate.of(2026, 2, 9), d("100"), CLOSING, d("109")));
        var result = BenchmarkComparison.compare(analyseAll(List.of(taxed("u-1", "340", "40")),
                        lot("u-1", "2026-02-10", "5000", "5300")), series);
        assertNumber("-0.03", result.instruments().get(0).excessReturn());
        // the money excess still adds the taxes back, because the contribution is after them
        assertNumber("-110", result.instruments().get(0).moneyExcess());
    }

    @Test
    public void testTaxStepFromBeforeToAfterTaxes()
    {
        // spec "Benchmark gains from taxes": behind by 500 before taxes, paid 900, a sale adds 750, the benchmark
        // owes 1,850 at 25 %
        var before = new BenchmarkComparison.BeforeTax(d("6900"), d("7400"), d("70000"), d("70000"), d("900"), d("3000"),
                        List.of(new BenchmarkComparison.TaxItem(d("900"), d("3600"), d("3000"))));
        var step = before.taxStep(d("0.25"));
        assertNumber("-500", Optional.of(step.before()));
        assertNumber("750", Optional.of(step.sale()));
        assertNumber("1850", Optional.of(step.benchmark()));
        assertNumber("-200", Optional.of(step.extra()));
        assertNumber("-300", Optional.of(step.after()));
        assertNumber(before.afterTax(d("0.25")).difference().toPlainString(), Optional.of(step.after()));
    }
}
