package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.BenchmarkAccount.Flow;
import io.portfoliolens.core.PerformanceAnalysis.InstrumentResult;
import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;
import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.core.TradeMirror.Dividend;
import io.portfoliolens.core.TradeMirror.Exclusion;
import io.portfoliolens.source.PpModel.InstrumentPerformance;
import io.portfoliolens.source.PpModel.InstrumentValuation;
import io.portfoliolens.source.PpModel.Trade;

/** The flows and exclusions of the trade-mirror change on invented values. */
public class TradeMirrorTest
{
    private static final LocalDate OPENING = LocalDate.of(2025, 12, 31);
    private static final LocalDate MIDDLE = LocalDate.of(2026, 3, 2);
    private static final LocalDate CLOSING = LocalDate.of(2026, 5, 20);
    private static final Period YTD = new Period(Kind.YEAR_TO_DATE, OPENING, CLOSING, true);

    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static void assertNumber(String expected, BigDecimal actual)
    {
        assertEquals(0, d(expected).compareTo(actual.setScale(2, RoundingMode.HALF_UP)), actual.toPlainString());
    }

    private static Trade lot(String direction, String start, String end, String entry, String exit)
    {
        return new Trade(end == null ? "open" : "closed", direction, "u-1", "Name u-1",
                        LocalDate.parse(start).atStartOfDay(),
                        Optional.ofNullable(end).map(e -> LocalDate.parse(e).atStartOfDay()), d("10"),
                        Optional.ofNullable(entry).map(BigDecimal::new), Optional.ofNullable(exit).map(BigDecimal::new),
                        Optional.empty(), Optional.empty(), 0);
    }

    private static Trade lot(String start, String end, String entry, String exit)
    {
        return lot("long", start, end, entry, exit);
    }

    private static InstrumentResult instrument(String uuid, String opening, String closing, boolean incomplete,
                    Trade... trades)
    {
        var valuation = opening == null ? Optional.<InstrumentValuation>empty()
                        : Optional.of(new InstrumentValuation(d("10"), d(opening), d(closing), d("0")));
        var performance = new InstrumentPerformance(uuid, "Name " + uuid, "EUR", valuation, Optional.empty(),
                        Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty());
        return new InstrumentResult(performance, InstrumentKind.OTHER, d("0"), d("0"), Optional.empty(),
                        Optional.empty(), false, incomplete, List.of(), List.of(trades));
    }

    private static PeriodResult period(InstrumentResult... instruments)
    {
        return new PeriodResult(YTD, null, List.of(instruments), d("0"), d("0"), List.of());
    }

    private static BigDecimal sum(List<Flow> flows, LocalDate day)
    {
        return flows.stream().filter(f -> f.date().equals(day)).map(Flow::amount).reduce(BigDecimal.ZERO,
                        BigDecimal::add);
    }

    @Test
    public void testOpeningValueAndPartialSale()
    {
        // two lots carried in worth 10,000 together; one of them is sold for 3,000 in March
        var flows = TradeMirror.flows(YTD, instrument("u-1", "10000", "7700", false,
                        lot("2024-05-02", "2026-03-02", "2500", "3000"), lot("2024-05-02", null, "6000", null)),
                        List.of());
        assertTrue(flows.exclusion().isEmpty());
        assertNumber("10000", sum(flows.flows(), OPENING));
        assertNumber("-3000", sum(flows.flows(), MIDDLE));
        assertEquals(2, flows.flows().size());
    }

    @Test
    public void testBuyInsideThePeriod()
    {
        var flows = TradeMirror.flows(YTD, instrument("u-1", "0", "5300", false,
                        lot("2026-02-10", null, "5000", null)), List.of());
        assertEquals(List.of(new Flow(LocalDate.of(2026, 2, 10), d("5000"))), flows.flows());
    }

    @Test
    public void testTransferChangesNothing()
    {
        // a transfer ends a lot and starts a new one at the same value on the same day
        var prices = new BenchmarkPrices(Map.of(OPENING, d("100"), MIDDLE, d("110"), CLOSING, d("121")), "EUR", "EUR",
                        Map.of());
        var moved = TradeMirror.flows(YTD, instrument("u-1", "10000", "12000", false,
                        lot("2024-05-02", "2026-03-02", "8000", "11000"), lot("2026-03-02", null, "11000", null)),
                        List.of());
        var kept = TradeMirror.flows(YTD, instrument("u-1", "10000", "12000", false,
                        lot("2024-05-02", null, "8000", null)), List.of());
        var a = BenchmarkAccount.of(OPENING, CLOSING, moved.flows(), prices).orElseThrow();
        var b = BenchmarkAccount.of(OPENING, CLOSING, kept.flows(), prices).orElseThrow();
        assertNumber(b.earnings().toPlainString(), a.earnings());
        assertNumber(b.averageCapital().toPlainString(), a.averageCapital());
    }

    @Test
    public void testLotBoughtBeforeTheBenchmarkHistory()
    {
        // spec "Lot bought before the benchmark history": the fund enters with its value at the comparison start
        var start = LocalDate.of(2020, 1, 2);
        var end = LocalDate.of(2020, 12, 30);
        var period = new Period(Kind.SINCE_FIRST_TRADE, start, end, true);
        var prices = new BenchmarkPrices(Map.of(start, d("100"), end, d("110")), "EUR", "EUR", Map.of());
        var fund = instrument("u-1", "8000", "8800", false, lot("2018-04-03", null, "5000", null));
        var result = new PeriodResult(period, null, List.of(fund), d("0"), d("0"), List.of());
        var mirror = TradeMirror.of(result, Map.of(), prices);
        assertEquals(1, mirror.compared().size());
        assertNumber("800", mirror.account().earnings());
        assertNumber("1", mirror.comparedWeight().divide(mirror.totalWeight()));
    }

    @Test
    public void testDividendsLeaveOnTheirDates()
    {
        var flows = TradeMirror.flows(YTD, instrument("u-1", "10000", "10500", false,
                        lot("2024-05-02", null, "8000", null)),
                        List.of(new Dividend(MIDDLE, d("200")), new Dividend(OPENING, d("50")),
                                        new Dividend(CLOSING.plusDays(1), d("70"))));
        assertNumber("-200", sum(flows.flows(), MIDDLE));
        assertNumber("10000", sum(flows.flows(), OPENING));
        assertEquals(2, flows.flows().size());
    }

    private static InstrumentPerformance income(String uuid, String dividends, int count, LocalDate last)
    {
        return new InstrumentPerformance(uuid, "Name " + uuid, "EUR", Optional.empty(), Optional.empty(),
                        Optional.of(new io.portfoliolens.source.PpModel.InstrumentIncome(d(dividends), count,
                                        Optional.ofNullable(last))),
                        Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty());
    }

    @Test
    public void testOneDividendInAMonthLeavesOnItsDate()
    {
        var day = LocalDate.of(2026, 3, 12);
        var dated = TradeMirror.dividends(new io.portfoliolens.source.PpModel.InstrumentPerformances(MIDDLE.minusMonths(1),
                        MIDDLE, "EUR", List.of(income("u-1", "120", 1, day), income("u-2", "0", 0, null))), MIDDLE);
        assertEquals(Map.of("u-1", new Dividend(day, d("120"))), dated);
    }

    @Test
    public void testSeveralDividendsInAMonthLeaveOnItsClosing()
    {
        var dated = TradeMirror.dividends(new io.portfoliolens.source.PpModel.InstrumentPerformances(MIDDLE.minusMonths(1),
                        MIDDLE, "EUR", List.of(income("u-1", "90", 3, LocalDate.of(2026, 2, 27)))), MIDDLE);
        assertEquals(Map.of("u-1", new Dividend(MIDDLE, d("90"))), dated);
    }

    @Test
    public void testReasonsToLeaveOut()
    {
        assertEquals(Optional.of(Exclusion.SHORT), TradeMirror.flows(YTD,
                        instrument("u-1", "0", "100", false, lot("short", "2026-02-10", null, "100", null)), List.of())
                        .exclusion());
        assertEquals(Optional.of(Exclusion.UNKNOWN_DIRECTION), TradeMirror.flows(YTD,
                        instrument("u-1", "0", "100", false, lot("sideways", "2026-02-10", null, "100", null)),
                        List.of()).exclusion());
        assertEquals(Optional.of(Exclusion.NO_VALUE), TradeMirror.flows(YTD,
                        instrument("u-1", "0", "100", false, lot("2026-02-10", null, null, null)), List.of())
                        .exclusion());
        assertEquals(Optional.of(Exclusion.NO_VALUE), TradeMirror.flows(YTD,
                        instrument("u-1", "100", "0", false, lot("2024-02-10", "2026-02-10", "90", null)), List.of())
                        .exclusion());
        assertEquals(Optional.of(Exclusion.NO_OPENING_VALUE), TradeMirror.flows(YTD,
                        instrument("u-1", null, null, false, lot("2024-02-10", null, "90", null)), List.of())
                        .exclusion());
        // a lot that ended before the period is not part of it
        assertTrue(TradeMirror.flows(YTD, instrument("u-1", "0", "0", false,
                        lot("short", "2024-02-10", "2025-06-10", "90", "80")), List.of()).exclusion().isEmpty());
    }

    @Test
    public void testInstrumentWithATradeWarning()
    {
        // spec "Instrument with a trade warning": 5,000 left out of 50,000
        var prices = new BenchmarkPrices(Map.of(OPENING, d("100"), CLOSING, d("110")), "EUR", "EUR", Map.of());
        var mirror = TradeMirror.of(period(instrument("u-1", "0", "5000", true),
                        instrument("u-2", "40000", "45000", false, lot("2024-05-02", null, "30000", null))), Map.of(),
                        prices);
        assertEquals(1, mirror.compared().size());
        assertNumber("0.90", mirror.comparedWeight().divide(mirror.totalWeight()));
        assertEquals(Map.of(Exclusion.INCOMPLETE_TRADES, 1), mirror.leftOut());
    }

    @Test
    public void testSoldInstrumentWithAWarning()
    {
        // spec "Sold instrument with a warning": no weight, still counted
        var prices = new BenchmarkPrices(Map.of(OPENING, d("100"), CLOSING, d("110")), "EUR", "EUR", Map.of());
        var mirror = TradeMirror.of(period(instrument("u-1", "0", "0", true),
                        instrument("u-2", "40000", "45000", false, lot("2024-05-02", null, "30000", null))), Map.of(),
                        prices);
        assertNumber("1", mirror.comparedWeight().divide(mirror.totalWeight()));
        assertEquals(Map.of(Exclusion.INCOMPLETE_TRADES, 1), mirror.leftOut());
    }

    @Test
    public void testFlowWithoutPrice()
    {
        var prices = new BenchmarkPrices(Map.of(MIDDLE, d("100"), CLOSING, d("110")), "EUR", "EUR", Map.of());
        var mirror = TradeMirror.of(period(instrument("u-1", "0", "5000", false,
                        lot("2026-02-10", null, "4000", null))), Map.of(), prices);
        assertTrue(mirror.compared().isEmpty());
        assertEquals(Map.of(Exclusion.NO_PRICE, 1), mirror.leftOut());
    }
}
