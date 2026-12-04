package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalDouble;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.MonthlyReturns.GrowthPoint;
import io.portfoliolens.core.RiskBudget.Company;
import io.portfoliolens.core.RiskBudget.Limits;

/** The risk budget scenarios of the risk-budget change on invented values. */
public class RiskBudgetTest
{
    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static String pct(Optional<BigDecimal> fraction)
    {
        return fraction.orElseThrow().movePointRight(2).setScale(2, RoundingMode.HALF_UP).toPlainString();
    }

    private static List<GrowthPoint> growth(double[] portfolio, double[] benchmark)
    {
        var out = new java.util.ArrayList<GrowthPoint>();
        for (int i = 0; i < portfolio.length; i++)
            out.add(new GrowthPoint(LocalDate.of(2025, 1 + i, 2), portfolio[i], benchmark[i], OptionalDouble.empty()));
        return out;
    }

    private static MonthlyReturns.Risk risk(double trackingError)
    {
        return new MonthlyReturns.Risk(48, 0.004, trackingError, Optional.of(0.13), 1.0, 0.004, 0, Optional.empty(), 0, Optional.empty());
    }

    private static final List<GrowthPoint> DROP = growth(new double[] { 100, 110, 88, 95 },
                    new double[] { 100, 105, 90, 98 });

    @Test
    public void testLargestDropOnTheSameDates()
    {
        // spec "Largest drop on the same dates"
        var budget = RiskBudget.of(DROP, Optional.empty(), Optional.empty(), Optional.empty(), Limits.NONE);
        assertEquals("20.00", pct(budget.drawdown().portfolio()));
        assertEquals("14.29", pct(budget.drawdown().benchmark()));
    }

    @Test
    public void testDropIsZeroWithoutAFallAndEmptyWithoutPoints()
    {
        assertEquals(0, RiskBudget.drop(List.of(100.0, 101.0, 105.0)).orElseThrow().signum());
        assertTrue(RiskBudget.drop(List.of(100.0)).isEmpty());
    }

    @Test
    public void testAboveTheLimit()
    {
        // spec "Above the limit": 20.00% against 15
        var budget = RiskBudget.of(DROP, Optional.empty(), Optional.empty(), Optional.empty(),
                        new Limits(Optional.of(d("0.15")), Optional.empty(), Optional.empty()));
        assertTrue(budget.drawdown().above());
        // equal at two decimals of a percent is not above
        assertFalse(new RiskBudget.Measure(Optional.of(d("0.150004")), Optional.empty(), Optional.of(d("0.15"))).above());
    }

    @Test
    public void testWithinTheLimit()
    {
        // spec "Within the limit": 3.10% against 5
        var budget = RiskBudget.of(DROP, Optional.of(risk(0.031)), Optional.empty(), Optional.empty(),
                        new Limits(Optional.empty(), Optional.of(d("0.05")), Optional.empty()));
        assertEquals("3.10", pct(budget.trackingError().portfolio()));
        assertEquals("0.00", pct(budget.trackingError().benchmark()));
        assertFalse(budget.trackingError().above());
    }

    @Test
    public void testNoLimitSet()
    {
        // spec "No limit set": the company row without a limit
        var budget = RiskBudget.of(DROP, Optional.empty(), Optional.of(new Company("Company A", d("0.062"))),
                        Optional.of(new Company("Company B", d("0.048"))), Limits.NONE);
        assertEquals("6.20", pct(budget.company().portfolio()));
        assertEquals("4.80", pct(budget.company().benchmark()));
        assertTrue(budget.company().limit().isEmpty());
        assertFalse(budget.company().above());
        assertEquals("Company A", budget.portfolioCompany().orElseThrow().name());
    }

    @Test
    public void testShortHistory()
    {
        // spec "Short history": no risk comparison below 36 months, the other rows still measured
        var budget = RiskBudget.of(DROP, Optional.empty(), Optional.empty(), Optional.empty(), Limits.NONE);
        assertTrue(budget.trackingError().portfolio().isEmpty());
        assertTrue(budget.drawdown().portfolio().isPresent());
    }

    @Test
    public void testLargestConstituent()
    {
        var provenance = new CompositionProvenance(new ProviderAccount("synthetic", "test"),
                        new CompositionInstrument("Benchmark fund", Map.of()), java.time.Instant.parse("2026-01-16T12:00:00Z"),
                        Optional.empty(), Optional.empty());
        var composition = new FundComposition(provenance, FundComposition.Denominator.TOTAL_FUND_NAV,
                        FundComposition.ExposureBasis.PHYSICAL_HOLDINGS, FundComposition.Completeness.COMPLETE,
                        List.of(constituent("Company B", "0.031"), constituent("Company A", "0.048"),
                                        constituent("Broken", "x"), constituent("Missing", null)));
        assertEquals(new Company("Company A", d("0.048")), RiskBudget.largest(composition).orElseThrow());
    }

    private static FundComposition.Constituent constituent(String name, String weight)
    {
        return new FundComposition.Constituent(new CompositionInstrument(name, Map.of()), Optional.ofNullable(weight));
    }
}
