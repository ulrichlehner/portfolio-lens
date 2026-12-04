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
    public void testAlphaConsistentWithLuck()
    {
        // spec "Alpha consistent with luck": 60 months, alpha +0.6 % a year, residual risk 2 %
        var alpha = 0.006 / 12;
        var swing = 0.02 / Math.sqrt(12) * Math.sqrt(58.0 / 60.0);
        var risk = MonthlyReturns.risk(months(60, i -> 0.01 + (i % 3) * 0.005 + alpha + (i % 2 == 0 ? swing : -swing),
                        i -> 0.01 + (i % 3) * 0.005)).orElseThrow();
        assertEquals(1.0, risk.beta(), 1e-9);
        assertEquals(0.006, risk.alpha(), 1e-9);
        assertEquals(0.02, risk.residualRisk(), 1e-9);
        assertEquals(0.3, risk.appraisalRatio().orElseThrow(), 1e-9);
        assertEquals(43, Math.round(risk.alphaYearsNeeded().orElseThrow()));
        assertFalse(risk.alphaDistinguishable());
    }

    @Test
    public void testExcessFromExposureOnly()
    {
        // spec "Excess from exposure only": 20 % cash at zero return, 80 % benchmark
        var risk = MonthlyReturns.risk(months(60, i -> 0.8 * (0.01 + (i % 4) * 0.01 - 0.012), i -> 0.01 + (i % 4) * 0.01 - 0.012))
                        .orElseThrow();
        assertEquals(0.8, risk.beta(), 1e-9);
        assertEquals(0.0, risk.alpha(), 1e-9);
        assertEquals(0.0, risk.residualRisk());
        assertTrue(risk.appraisalRatio().isEmpty());
        assertTrue(risk.alphaYearsNeeded().isEmpty());
        assertFalse(risk.alphaDistinguishable());
    }

    @Test
    public void testAlphaZeroNeedsInfiniteYears()
    {
        var swing = 0.01;
        var risk = MonthlyReturns.risk(months(60, i -> 0.01 + (i % 3) * 0.005 + (i % 2 == 0 ? swing : -swing),
                        i -> 0.01 + (i % 3) * 0.005)).orElseThrow();
        assertEquals(0.0, risk.alpha(), 1e-12);
        assertTrue(risk.residualRisk() > 0);
        assertTrue(risk.alphaYearsNeeded().orElseThrow() > 999);
    }

    @Test
    public void testAlphaDistinguishable()
    {
        // alpha +6 % a year with residual risk 2 %: appraisal ratio 3, about 0.4 years needed
        var alpha = 0.06 / 12;
        var swing = 0.02 / Math.sqrt(12) * Math.sqrt(58.0 / 60.0);
        var risk = MonthlyReturns.risk(months(60, i -> 0.01 + (i % 3) * 0.005 + alpha + (i % 2 == 0 ? swing : -swing),
                        i -> 0.01 + (i % 3) * 0.005)).orElseThrow();
        assertTrue(risk.alphaDistinguishable());
    }

    @Test
    public void testShortHistory()
    {
        // spec "Short history": fewer than 36 months give no figures
        assertTrue(MonthlyReturns.risk(months(35, i -> 0.01, i -> 0.005)).isEmpty());
    }

    private static BenchmarkPrices prices(String... dayAndPrice)
    {
        var map = new java.util.HashMap<LocalDate, BigDecimal>();
        for (int i = 0; i < dayAndPrice.length; i += 2)
            map.put(LocalDate.parse(dayAndPrice[i]), d(dayAndPrice[i + 1]));
        return new BenchmarkPrices(map, "EUR", "EUR", java.util.Map.of());
    }

    @Test
    public void testGrowthOf100()
    {
        // change lead-chart-and-gold, D1: +1.5 % and -0.5 % before taxes; benchmark and gold as price returns
        var m = new MonthlyReturns(LocalDate.of(2026, 1, 20), LocalDate.of(2026, 3, 20),
                        List.of(interval("2026-01-20", "2026-02-20", "0.01", "10000", "-50"),
                                        interval("2026-02-20", "2026-03-20", "-0.005", "10000", "0")));
        var bench = prices("2026-01-20", "50", "2026-02-20", "51", "2026-03-20", "52");
        var gold = prices("2026-01-20", "80", "2026-02-20", "72", "2026-03-20", "88");
        var points = m.growth(LocalDate.of(2026, 1, 20), LocalDate.of(2026, 3, 20), bench, Optional.of(gold));
        assertEquals(3, points.size());
        assertEquals(100, points.get(0).portfolio(), 1e-9);
        assertEquals(101.5, points.get(1).portfolio(), 1e-9);
        assertEquals(100.9925, points.get(2).portfolio(), 1e-9);
        assertEquals(104, points.get(2).benchmark(), 1e-9);
        assertEquals(90, points.get(1).gold().orElseThrow(), 1e-9);
        assertEquals(110, points.get(2).gold().orElseThrow(), 1e-9);

        // a missing gold price drops gold from every point, the rest stays
        var gap = prices("2026-01-20", "80", "2026-03-20", "88");
        var without = m.growth(LocalDate.of(2026, 1, 20), LocalDate.of(2026, 3, 20), bench, Optional.of(gap));
        assertEquals(3, without.size());
        assertTrue(without.stream().allMatch(p -> p.gold().isEmpty()));

        // a period that opens before the first benchmark price starts at the first boundary with one
        var late = new MonthlyReturns(LocalDate.of(2026, 1, 20), LocalDate.of(2026, 4, 20),
                        List.of(interval("2026-01-20", "2026-02-20", "0.01", "10000", "0"),
                                        interval("2026-02-20", "2026-03-20", "0.02", "10000", "0"),
                                        interval("2026-03-20", "2026-04-20", "0.01", "10000", "0")));
        var clipped = late.growth(LocalDate.of(2026, 1, 20), LocalDate.of(2026, 4, 20),
                        prices("2026-02-20", "50", "2026-03-20", "51", "2026-04-20", "52"), Optional.empty());
        assertEquals(LocalDate.of(2026, 2, 20), clipped.get(0).date());
        assertEquals(102, clipped.get(1).portfolio(), 1e-9);

        // one interval is too short for a line
        assertTrue(m.growth(LocalDate.of(2026, 2, 20), LocalDate.of(2026, 3, 20), bench, Optional.empty()).isEmpty());
    }
}
