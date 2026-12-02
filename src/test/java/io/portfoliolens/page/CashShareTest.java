package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.BenchmarkState;
import io.portfoliolens.core.ReviewSignals;

/** The cash share next to a comparison (change benchmark-best-practice, spec "Benchmark fit"). */
public class CashShareTest
{
    private static PerformanceSection section(Optional<BigDecimal> share)
    {
        var input = PerformanceInput.without(PerformanceInput.State.NO_TRADES, Optional.empty(), "EUR",
                        BenchmarkState.NOT_CONFIGURED, Optional.empty(), Optional.empty(), Optional.empty());
        return new PerformanceSection(input, new ReviewSignals.Result(List.of(), Map.of()), share);
    }

    @Test
    public void testCashHeld()
    {
        // spec "Cash held": 8 % of the value is cash
        assertEquals(" · cash 8% of the value, the benchmark holds none", section(Optional.of(new BigDecimal("0.08"))).cashNote());
    }

    @Test
    public void testLittleCashIsNotNamed()
    {
        assertEquals("", section(Optional.of(new BigDecimal("0.049"))).cashNote());
        assertEquals("", section(Optional.empty()).cashNote());
    }
}
