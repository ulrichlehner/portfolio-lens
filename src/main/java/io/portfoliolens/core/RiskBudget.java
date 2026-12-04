package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Optional;

/**
 * The risk budget of the Strategy view (change risk-budget): the largest drop, the tracking error and the largest single
 * company, each for the portfolio and the benchmark, against the limits the user set. Fractions, 0.15 is 15%. Pure
 * calculation, no I/O.
 */
public final class RiskBudget
{
    private RiskBudget()
    {
    }

    /** The user's limits as fractions; empty when not set. There are no defaults (design D5). */
    public record Limits(Optional<BigDecimal> drawdown, Optional<BigDecimal> trackingError, Optional<BigDecimal> company)
    {
        public static final Limits NONE = new Limits(Optional.empty(), Optional.empty(), Optional.empty());
    }

    /** A company and its share. */
    public record Company(String name, BigDecimal share)
    {
    }

    /**
     * One row of the budget.
     *
     * @param portfolio
     *            the portfolio's value; empty when it cannot be measured
     * @param benchmark
     *            the benchmark's value; empty when it cannot be measured
     */
    public record Measure(Optional<BigDecimal> portfolio, Optional<BigDecimal> benchmark, Optional<BigDecimal> limit)
    {
        /** The portfolio's value is above the limit, compared at two decimals of a percent as the page shows them. */
        public boolean above()
        {
            return portfolio.isPresent() && limit.isPresent()
                            && shown(portfolio.get()).compareTo(shown(limit.get())) > 0;
        }

        private static BigDecimal shown(BigDecimal fraction)
        {
            return fraction.setScale(4, RoundingMode.HALF_UP);
        }
    }

    /**
     * @param portfolioCompany
     *            the portfolio's largest company through the look-through
     * @param benchmarkCompany
     *            the largest constituent of the benchmark fund; empty without its composition
     */
    public record Budget(Measure drawdown, Measure trackingError, Measure company, Optional<Company> portfolioCompany,
                    Optional<Company> benchmarkCompany)
    {
    }

    /**
     * @param growth
     *            the growth points of the period since the first trade, the portfolio before taxes and the benchmark on
     *            the same dates
     * @param risk
     *            the risk-adjusted comparison; empty below 36 monthly returns
     */
    public static Budget of(List<MonthlyReturns.GrowthPoint> growth, Optional<MonthlyReturns.Risk> risk,
                    Optional<Company> portfolioCompany, Optional<Company> benchmarkCompany, Limits limits)
    {
        var drawdown = new Measure(drop(growth.stream().map(MonthlyReturns.GrowthPoint::portfolio).toList()),
                        drop(growth.stream().map(MonthlyReturns.GrowthPoint::benchmark).toList()), limits.drawdown());
        // the benchmark is the reference of the tracking error, so its own is zero by definition (design D2)
        var tracking = new Measure(risk.map(r -> BigDecimal.valueOf(r.trackingError())),
                        risk.map(r -> BigDecimal.ZERO), limits.trackingError());
        var company = new Measure(portfolioCompany.map(Company::share), benchmarkCompany.map(Company::share),
                        limits.company());
        return new Budget(drawdown, tracking, company, portfolioCompany, benchmarkCompany);
    }

    /**
     * The largest fall from a previous high along the values, as a positive fraction (design D1); zero when the values
     * never fall, empty with fewer than two values.
     */
    static Optional<BigDecimal> drop(List<Double> values)
    {
        if (values.size() < 2)
            return Optional.empty();
        double peak = values.get(0);
        double worst = 0;
        for (var v : values)
        {
            peak = Math.max(peak, v);
            if (peak > 0)
                worst = Math.max(worst, 1 - v / peak);
        }
        return Optional.of(BigDecimal.valueOf(worst));
    }

    /**
     * The largest constituent of a fund's composition by weight, named by its label; empty without a constituent with a
     * positive weight. Malformed weights are skipped.
     */
    public static Optional<Company> largest(FundComposition composition)
    {
        Company best = null;
        for (var c : composition.constituents())
        {
            if (c.weight().isEmpty())
                continue;
            BigDecimal w;
            try
            {
                w = new BigDecimal(c.weight().get().trim());
            }
            catch (NumberFormatException e)
            {
                continue;
            }
            if (w.signum() > 0 && (best == null || w.compareTo(best.share()) > 0))
                best = new Company(c.instrument().label(), w);
        }
        return Optional.ofNullable(best);
    }
}
