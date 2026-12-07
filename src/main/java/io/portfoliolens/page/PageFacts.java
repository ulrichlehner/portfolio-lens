package io.portfoliolens.page;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import io.portfoliolens.core.BenchmarkComparison;
import io.portfoliolens.core.PerformancePeriods.Kind;

/**
 * The figures the page sections compute from the page input, as facts for the page data (change
 * add-page-data-contract): the same section objects compute them, so the page and the page data cannot drift apart.
 */
public final class PageFacts
{
    /**
     * One period of the Overview and the Performance view.
     *
     * @param valueChange
     *            the change in value of the value bridge: performance-driven change and net deposits
     * @param kinds
     *            the money excess of each kind of instrument, as the kinds table shows it; empty without a benchmark
     */
    public record Period(Kind kind, String label, PerformanceSection.Compare compare, Optional<Money> beforeTax,
                    Optional<Money> gold, Optional<BigDecimal> valueChange, List<PerformanceSection.KindExcess> kinds)
    {
    }

    /**
     * The money comparison of a period, with the figures the lead card derives from it.
     *
     * @param points
     *            the difference of the two returns, which the lead card shows in percentage points
     * @param afterTax
     *            after taxes, on the basis the lead card uses for this period; empty without a tax rate
     */
    public record Money(BigDecimal difference, BigDecimal portfolioReturn, BigDecimal benchmarkReturn, BigDecimal points,
                    BigDecimal coverage, Optional<AfterTax> afterTax)
    {
    }

    public record AfterTax(BigDecimal portfolio, BigDecimal benchmark, BigDecimal capital, BigDecimal difference,
                    BigDecimal portfolioReturn, BigDecimal benchmarkReturn, BigDecimal points, boolean wholeHistory)
    {
    }

    private PageFacts()
    {
    }

    /** The periods in the order of the page. */
    public static List<Period> periods(PageInput input)
    {
        var performance = new PerformanceSection(input.performance(), input.signals(), PageWriter.cashShare(input));
        var periods = new ArrayList<Period>();
        for (var panel : performance.panels())
        {
            var whole = panel.kind() == Kind.SINCE_FIRST_TRADE && input.performance().comparisonStart().isEmpty();
            var rate = input.performance().taxRate();
            var c = panel.compare();
            var result = input.performance().results().stream().filter(r -> r.period().kind() == panel.kind())
                            .findFirst();
            periods.add(new Period(panel.kind(), panel.label(), c,
                            c.beforeTax().map(b -> money(b, rate.map(r -> r.rate()), whole)),
                            c.gold().map(b -> money(b, rate.map(r -> r.rate()), whole)),
                            result.map(PerformanceSection::valueChange),
                            result.map(r -> PerformanceSection.kindExcesses(r, performance.benchmarkOf(r)))
                                            .orElse(List.of())));
        }
        return periods;
    }

    private static Money money(BenchmarkComparison.BeforeTax b, Optional<BigDecimal> rate, boolean whole)
    {
        return new Money(b.difference(), b.portfolioReturn(), b.benchmarkReturn(),
                        b.portfolioReturn().subtract(b.benchmarkReturn()), b.coverage(), rate.map(r -> {
            var after = b.afterTax(r, whole);
            return new AfterTax(after.portfolio(), after.benchmark(), after.capital(), after.difference(),
                            after.portfolioReturn(), after.benchmarkReturn(),
                            after.portfolioReturn().subtract(after.benchmarkReturn()), whole);
        }));
    }
}
