package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.MonthlyReturns.Interval;
import io.portfoliolens.core.MonthlyReturns.Month;

/** The scenarios of the benchmark-best-practice spec for returns before taxes and the risk figures, on invented figures. */
public class MonthlyReturnsTest
{
    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static Interval interval(String from, String to, String ttwror, String opening, String taxes)
    {
        return new Interval(LocalDate.parse(from), LocalDate.parse(to), Optional.of(d(ttwror)), d(opening), d("0"),
                        d(taxes));
    }

    @Test
    public void testTaxesAddedBack()
    {
        // spec "Taxes added back": +1.0 %, taxes of 50 (PP signs them negative) on an opening value of 10,000
        var i = interval("2026-01-20", "2026-02-20", "0.01", "10000", "-50");
        assertEquals(0, d("0.015").compareTo(i.beforeTax().orElseThrow()));
    }

    @Test
    public void testDepositsCountHalf()
    {
        var i = new Interval(LocalDate.of(2026, 1, 20), LocalDate.of(2026, 2, 20), Optional.of(d("0.01")), d("8000"),
                        d("4000"), d("-50"));
        assertEquals(0, d("0.015").compareTo(i.beforeTax().orElseThrow()));
    }

    @Test
    public void testNoCapitalNoReturn()
    {
        assertTrue(interval("2026-01-20", "2026-02-20", "0.01", "0", "-50").beforeTax().isEmpty());
        // without taxes PP's return stands as it is
        assertEquals(0, d("0.01").compareTo(interval("2026-01-20", "2026-02-20", "0.01", "0", "0").beforeTax().orElseThrow()));
    }

    @Test
    public void testLinkedPeriod()
    {
        // spec "Linked period": +1.5 % and -0.5 % before taxes give +0.99 %
        var m = new MonthlyReturns(LocalDate.of(2026, 1, 20), LocalDate.of(2026, 3, 20),
                        List.of(interval("2026-01-20", "2026-02-20", "0.01", "10000", "-50"),
                                        interval("2026-02-20", "2026-03-20", "-0.005", "10000", "0")));
        var linked = m.beforeTax(LocalDate.of(2026, 1, 20), LocalDate.of(2026, 3, 20)).orElseThrow();
        assertEquals("0.0099", linked.setScale(4, RoundingMode.HALF_UP).toPlainString());
        // a period that needs a missing interval has no return
        assertTrue(m.beforeTax(LocalDate.of(2026, 1, 10), LocalDate.of(2026, 3, 20)).isEmpty());
    }

    @Test
    public void testBoundariesCoverMonthsYearEndsAndOpenings()
    {
        var first = LocalDate.of(2024, 11, 5);
        var valuation = LocalDate.of(2026, 5, 20);
        var b = MonthlyReturns.boundaries(first, valuation, List.of(LocalDate.of(2025, 12, 31), LocalDate.of(2025, 5, 20),
                        first, LocalDate.of(2024, 5, 20)));
        assertEquals(first, b.get(0));
        assertEquals(LocalDate.of(2024, 11, 20), b.get(1));
        assertTrue(b.contains(LocalDate.of(2024, 12, 31)));
        assertTrue(b.contains(LocalDate.of(2025, 12, 31)));
        assertTrue(b.contains(LocalDate.of(2025, 5, 20)));
        // an opening before the first trade is not a boundary
        assertFalse(b.contains(LocalDate.of(2024, 5, 20)));
        assertEquals(valuation, b.get(b.size() - 1));
        // 19 month ends after the first trade, two year ends, the first trade: 22 dates, 21 requests
        assertEquals(22, b.size());
    }

    @Test
    public void testMonthEndClampsToTheLastDay()
    {
        var b = MonthlyReturns.boundaries(LocalDate.of(2026, 1, 15), LocalDate.of(2026, 3, 31), List.of());
        assertTrue(b.contains(LocalDate.of(2026, 2, 28)));
        assertTrue(b.contains(LocalDate.of(2026, 1, 31)));
    }

    private static List<Month> months(int n, java.util.function.IntToDoubleFunction portfolio,
                    java.util.function.IntToDoubleFunction benchmark)
    {
        var out = new ArrayList<Month>();
        var start = LocalDate.of(2020, 1, 20);
        for (int i = 0; i < n; i++)
            out.add(new Month(start.plusMonths(i), start.plusMonths(i + 1), portfolio.applyAsDouble(i),
                            benchmark.applyAsDouble(i)));
        return out;
    }

    @Test
    public void testSmallSteadyExcessIsConsistentWithLuck()
    {
        // spec "Small steady excess": 60 months, annualized mean excess +0.4 %, tracking error 3 %
        var mean = 0.004 / 12;
        var swing = 0.03 / Math.sqrt(12) * Math.sqrt(59.0 / 60.0);
        var risk = MonthlyReturns.risk(months(60, i -> 0.01 + (i % 3) * 0.005 + mean + (i % 2 == 0 ? swing : -swing),
                        i -> 0.01 + (i % 3) * 0.005)).orElseThrow();
        assertEquals(0.004, risk.meanExcess(), 1e-9);
        assertEquals(0.03, risk.trackingError(), 1e-9);
        assertEquals(0.13, risk.informationRatio().orElseThrow(), 0.005);
        assertEquals(216, Math.round(risk.yearsNeeded().orElseThrow()));
        assertFalse(risk.distinguishable());
    }

    @Test
    public void testExcessFromMoreMarketRisk()
    {
        // spec "Excess from more market risk": every month 1.2 times the benchmark, which rose
        var risk = MonthlyReturns.risk(months(48, i -> 1.2 * (0.01 + (i % 4) * 0.01 - 0.012), i -> 0.01 + (i % 4) * 0.01 - 0.012))
                        .orElseThrow();
        assertEquals(1.2, risk.beta(), 1e-9);
        assertEquals(0.0, risk.alpha(), 1e-9);
        assertTrue(risk.meanExcess() > 0);
        // the whole excess is the market exposure
        assertEquals(risk.meanExcess(), risk.exposure(), 1e-9);
    }

    @Test
    public void testShortHistory()
    {
        // spec "Short history": fewer than 36 months give no figures
        assertTrue(MonthlyReturns.risk(months(35, i -> 0.01, i -> 0.005)).isEmpty());
    }
}
