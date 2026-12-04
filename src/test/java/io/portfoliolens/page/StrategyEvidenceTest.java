package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.MonthlyReturns;
import io.portfoliolens.core.StrategyCheck;

/** The verdicts on the excess and on alpha in the block "Luck and market exposure" (change alpha-luck-test). */
public class StrategyEvidenceTest
{
    private static String html(MonthlyReturns.Risk risk)
    {
        var cost = new StrategyCheck.Cost(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                        BigDecimal.ZERO, List.of(), 5);
        var result = new StrategyCheck.Result(cost, new StrategyCheck.Evidence(List.of(), risk.months(), Optional.of(risk)),
                        Optional.empty(), Optional.empty(), Optional.empty(), List.of(), List.of(), List.of());
        return new StrategySection(Optional.of(result), "EUR", "").html();
    }

    @Test
    public void testAlphaConsistentWithLuck()
    {
        // spec "Alpha consistent with luck": alpha +0.6 %, residual risk 2 %, about 43 years
        var html = html(new MonthlyReturns.Risk(60, 0.004, 0.03, Optional.of(0.13), 1.0, 0.006, 0, Optional.of(216.0),
                        0.02, Optional.of(42.68)));
        assertTrue(html.contains("the excess is consistent with luck."), html);
        assertTrue(html.contains("Measured against the residual risk of 2.00% a year"), html);
        assertTrue(html.contains("alpha is consistent with luck: telling it from zero at the 95% level takes about 43 years."),
                        html);
    }

    @Test
    public void testAlphaDistinguishable()
    {
        var html = html(new MonthlyReturns.Risk(60, 0.06, 0.02, Optional.of(3.0), 1.0, 0.06, 0, Optional.of(0.4), 0.02,
                        Optional.of(0.4)));
        assertTrue(html.contains("alpha is distinguishable from luck at the 95% level."), html);
    }

    @Test
    public void testExcessFromExposureOnly()
    {
        // spec "Excess from exposure only": no residual risk, no sentence on alpha
        var html = html(new MonthlyReturns.Risk(60, -0.02, 0.03, Optional.of(-0.67), 0.8, 0, -0.02, Optional.of(8.6), 0,
                        Optional.empty()));
        assertTrue(html.contains("the excess is consistent with luck."), html);
        assertFalse(html.contains("residual risk"), html);
    }
}
