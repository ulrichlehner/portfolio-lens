package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.BenchmarkComparison.AfterTax;
import io.portfoliolens.core.BenchmarkComparison.BeforeTax;

/** The line against gold in the lead card (change lead-chart-and-gold, D3), on invented figures. */
public class GoldLineTest
{
    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static String line(BeforeTax gold, Optional<AfterTax> after, String benchmarkCoverage)
    {
        var out = new StringBuilder();
        OverviewSection.goldLine(out, gold, after, "EUR", d(benchmarkCoverage));
        return out.toString();
    }

    @Test
    public void testAheadAfterTaxes()
    {
        // the portfolio earned 1,200 on 10,000, gold 1,000; after taxes 900 against 750
        var html = line(new BeforeTax(d("1200"), d("1000"), d("10000"), d("10000")),
                        Optional.of(new AfterTax(d("900"), d("750"), d("10000"))), "1");
        assertTrue(html.contains("<span class=\"good up\">Ahead of gold by EUR 150.00 and 1.50 "), html);
        assertTrue(html.contains("after taxes</span>"), html);
        assertFalse(html.contains("lead-cov"), html);
    }

    @Test
    public void testBehindBeforeTaxesWithOtherCoverage()
    {
        // no tax rate: before taxes; gold prices cover 60% of the capital, the benchmark all of it
        var html = line(new BeforeTax(d("500"), d("800"), d("6000"), d("10000")), Optional.empty(), "1");
        assertTrue(html.contains("<span class=\"bad down\">Behind gold by EUR 300.00 and 5.00 "), html);
        assertTrue(html.contains("before taxes</span>"), html);
        assertTrue(html.contains("<span class=\"lead-cov\">compares 60% of the value in your instruments</span>"), html);
    }

    @Test
    public void testEven()
    {
        var html = line(new BeforeTax(d("500"), d("500"), d("10000"), d("10000")), Optional.empty(), "1");
        assertTrue(html.contains("<span class=\"even\">Even with gold before taxes</span>"), html);
    }
}
