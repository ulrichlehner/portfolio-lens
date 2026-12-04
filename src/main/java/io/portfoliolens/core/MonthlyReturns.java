package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.MathContext;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.TreeSet;

/**
 * The portfolio's returns before investor taxes, linked from short intervals (change benchmark-best-practice, design
 * D2, D3). The intervals end on the valuation date's day of month, on every 31 December and on every period's opening,
 * so each period, each calendar year and each month consists of whole intervals.
 */
public final class MonthlyReturns
{
    private static final MathContext MC = MathContext.DECIMAL64;

    /** Months of excess needed for the risk-adjusted figures (design D5). */
    public static final int MIN_MONTHS = 36;

    /**
     * One interval as PP reports it.
     *
     * @param ttwror
     *            PP's time-weighted return after taxes and fees
     * @param taxes
     *            the taxes of the interval as PP's breakdown signs them: negative when paid
     */
    public record Interval(LocalDate opening, LocalDate closing, Optional<BigDecimal> ttwror, BigDecimal openingValue,
                    BigDecimal netDeposits, BigDecimal taxes)
    {
        public Interval
        {
            Objects.requireNonNull(opening);
            Objects.requireNonNull(closing);
            Objects.requireNonNull(ttwror);
        }

        /** The return with the taxes added back over the average capital; empty without a return or capital. */
        public Optional<BigDecimal> beforeTax()
        {
            var capital = openingValue.add(netDeposits.divide(BigDecimal.TWO, MC));
            if (ttwror.isEmpty())
                return Optional.empty();
            if (taxes.signum() == 0)
                return ttwror;
            if (capital.signum() <= 0)
                return Optional.empty();
            return Optional.of(ttwror.get().subtract(taxes.divide(capital, MC)));
        }
    }

    /**
     * The dates that bound the intervals from {@code first} to {@code valuation}: the valuation date stepped back by
     * whole months, every 31 December in between and the given period openings, each from {@code first} on.
     */
    public static List<LocalDate> boundaries(LocalDate first, LocalDate valuation, Collection<LocalDate> openings)
    {
        var out = new TreeSet<LocalDate>();
        out.add(first);
        out.add(valuation);
        for (int k = 1;; k++)
        {
            var d = valuation.minusMonths(k);
            if (!d.isAfter(first))
                break;
            out.add(d);
        }
        for (int y = first.getYear(); y < valuation.getYear(); y++)
        {
            var d = LocalDate.of(y, 12, 31);
            if (d.isAfter(first))
                out.add(d);
        }
        for (var d : openings)
            if (d.isAfter(first) && d.isBefore(valuation))
                out.add(d);
        return List.copyOf(out);
    }

    /** The month ends of the grid, oldest first: the valuation date stepped back by whole months, from {@code first} on. */
    static List<LocalDate> grid(LocalDate first, LocalDate valuation)
    {
        var out = new ArrayList<LocalDate>();
        for (int k = 0;; k++)
        {
            var d = valuation.minusMonths(k);
            if (d.isBefore(first))
                break;
            out.add(0, d);
        }
        return out;
    }

    private final Map<LocalDate, Interval> byOpening = new HashMap<>();
    private final LocalDate first;
    private final LocalDate valuation;

    public MonthlyReturns(LocalDate first, LocalDate valuation, List<Interval> intervals)
    {
        this.first = first;
        this.valuation = valuation;
        for (var i : intervals)
            byOpening.put(i.opening(), i);
    }

    public LocalDate first()
    {
        return first;
    }

    public LocalDate valuation()
    {
        return valuation;
    }

    /** The linked return before taxes from one boundary to another; empty when an interval or its return is missing. */
    public Optional<BigDecimal> beforeTax(LocalDate from, LocalDate to)
    {
        if (!from.isBefore(to))
            return Optional.empty();
        var growth = BigDecimal.ONE;
        var at = from;
        while (at.isBefore(to))
        {
            var interval = byOpening.get(at);
            if (interval == null || interval.closing().isAfter(to))
                return Optional.empty();
            var r = interval.beforeTax();
            if (r.isEmpty())
                return Optional.empty();
            growth = growth.multiply(BigDecimal.ONE.add(r.get()), MC);
            at = interval.closing();
        }
        return Optional.of(growth.subtract(BigDecimal.ONE));
    }

    /** A point of the growth of 100: the portfolio before taxes, the benchmark and gold at a boundary. */
    public record GrowthPoint(LocalDate date, double portfolio, double benchmark, java.util.OptionalDouble gold)
    {
    }

    /**
     * Growth of 100 from {@code opening} to {@code closing} along the intervals (change lead-chart-and-gold, D1):
     * the portfolio's linked returns before taxes, the benchmark's and gold's price returns from the opening. Empty
     * with fewer than two intervals or when a portfolio or benchmark value is missing; gold is left out of every
     * point when one of its values is missing. A period that opens before the first benchmark price starts at the
     * first boundary that has one.
     */
    public List<GrowthPoint> growth(LocalDate opening, LocalDate closing, BenchmarkPrices benchmark,
                    Optional<BenchmarkPrices> gold)
    {
        // a period that opens before the first benchmark price starts at the first boundary with one
        while (benchmark.priceOn(opening).isEmpty() && opening.isBefore(closing))
        {
            var first = byOpening.get(opening);
            if (first == null)
                return List.of();
            opening = first.closing();
        }
        var dates = new ArrayList<LocalDate>();
        var portfolio = new ArrayList<Double>();
        var at = opening;
        var value = 100.0;
        dates.add(at);
        portfolio.add(value);
        while (at.isBefore(closing))
        {
            var interval = byOpening.get(at);
            if (interval == null || interval.closing().isAfter(closing))
                return List.of();
            var r = interval.beforeTax();
            if (r.isEmpty())
                return List.of();
            value *= 1 + r.get().doubleValue();
            at = interval.closing();
            dates.add(at);
            portfolio.add(value);
        }
        if (dates.size() < 3)
            return List.of();
        var out = new ArrayList<GrowthPoint>();
        var withGold = gold.isPresent();
        var goldValues = new double[dates.size()];
        for (int i = 0; i < dates.size(); i++)
        {
            var d = dates.get(i);
            if (withGold)
            {
                var g = i == 0 ? Optional.of(BigDecimal.ZERO) : gold.get().returnBetween(opening, d);
                if (g.isEmpty())
                    withGold = false;
                else
                    goldValues[i] = 100 * (1 + g.get().doubleValue());
            }
        }
        for (int i = 0; i < dates.size(); i++)
        {
            var d = dates.get(i);
            var b = i == 0 ? Optional.of(BigDecimal.ZERO) : benchmark.returnBetween(opening, d);
            if (b.isEmpty())
                return List.of();
            out.add(new GrowthPoint(d, portfolio.get(i), 100 * (1 + b.get().doubleValue()),
                            withGold ? java.util.OptionalDouble.of(goldValues[i]) : java.util.OptionalDouble.empty()));
        }
        return List.copyOf(out);
    }

    /** One month of the grid with the portfolio before taxes and the benchmark over the same dates. */
    public record Month(LocalDate opening, LocalDate closing, double portfolio, double benchmark)
    {
    }

    /** The complete months of the grid that have both returns, oldest first. */
    public List<Month> months(BenchmarkPrices prices)
    {
        var out = new ArrayList<Month>();
        var grid = grid(first, valuation);
        for (int i = 1; i < grid.size(); i++)
        {
            var from = grid.get(i - 1);
            var to = grid.get(i);
            var p = beforeTax(from, to);
            var b = prices.returnBetween(from, to);
            if (p.isPresent() && b.isPresent())
                out.add(new Month(from, to, p.get().doubleValue(), b.get().doubleValue()));
        }
        return out;
    }

    /**
     * The risk-adjusted comparison (design D5), annualized; the risk-free rate is zero.
     *
     * @param exposure
     *            the part of the mean excess explained by a beta other than 1, {@code (beta - 1) * benchmark mean}
     * @param residualRisk
     *            the annualized spread of the monthly returns the benchmark does not explain at this beta (change
     *            alpha-luck-test, design D1)
     * @param alphaYearsNeeded
     *            the years needed to tell alpha from zero at 95 %, {@code (1.96 / appraisal ratio)^2}; empty without
     *            residual risk
     */
    public record Risk(int months, double meanExcess, double trackingError, Optional<Double> informationRatio,
                    double beta, double alpha, double exposure, Optional<Double> yearsNeeded, double residualRisk,
                    Optional<Double> alphaYearsNeeded)
    {
        /** Whether the measured history exceeds the years needed to tell the mean excess from zero at 95 %. */
        public boolean distinguishable()
        {
            return yearsNeeded.map(n -> n <= months / 12.0).orElse(false);
        }

        /** Alpha divided by the residual risk, or empty without residual risk. */
        public Optional<Double> appraisalRatio()
        {
            return residualRisk == 0 ? Optional.empty() : Optional.of(alpha / residualRisk);
        }

        /** Whether the measured history exceeds the years needed to tell alpha from zero at 95 %. */
        public boolean alphaDistinguishable()
        {
            return alphaYearsNeeded.map(n -> n <= months / 12.0).orElse(false);
        }
    }

    /** The risk-adjusted figures from at least {@value #MIN_MONTHS} months, else empty. */
    public static Optional<Risk> risk(List<Month> months)
    {
        int n = months.size();
        if (n < MIN_MONTHS)
            return Optional.empty();
        double mp = 0, mb = 0;
        for (var m : months)
        {
            mp += m.portfolio();
            mb += m.benchmark();
        }
        mp /= n;
        mb /= n;
        double me = mp - mb;
        double se = 0, cov = 0, vb = 0;
        for (var m : months)
        {
            var e = m.portfolio() - m.benchmark() - me;
            se += e * e;
            cov += (m.portfolio() - mp) * (m.benchmark() - mb);
            vb += (m.benchmark() - mb) * (m.benchmark() - mb);
        }
        var te = Math.sqrt(se / (n - 1)) * Math.sqrt(12);
        var beta = vb == 0 ? 1.0 : cov / vb;
        var alpha = 12 * (mp - beta * mb);
        double sr = 0;
        for (var m : months)
        {
            var r = m.portfolio() - mp - beta * (m.benchmark() - mb);
            sr += r * r;
        }
        // rounding leaves a tiny spread where the portfolio is an exact mix of the benchmark and cash (design D2)
        var residual = Math.sqrt(sr / (n - 2)) * Math.sqrt(12);
        if (residual < 1e-9)
            residual = 0;
        var appraisal = residual == 0 ? Optional.<Double>empty() : Optional.of(alpha / residual);
        var alphaNeeded = appraisal.map(r -> r == 0 ? Double.POSITIVE_INFINITY : Math.pow(1.96 / r, 2));
        var mean = 12 * me;
        var ir = te == 0 ? Optional.<Double>empty() : Optional.of(mean / te);
        var needed = ir.map(r -> r == 0 ? Double.POSITIVE_INFINITY : Math.pow(1.96 / r, 2));
        return Optional.of(new Risk(n, mean, te, ir, beta, alpha, 12 * (beta - 1) * mb, needed, residual,
                        alphaNeeded));
    }

    /** One complete calendar year before taxes against the benchmark. */
    public record Year(int year, BigDecimal portfolio, BigDecimal benchmark)
    {
        public BigDecimal excess()
        {
            return portfolio.subtract(benchmark);
        }
    }

    /** The complete calendar years since the first trade with both returns, oldest first. */
    public List<Year> years(BenchmarkPrices prices)
    {
        var out = new ArrayList<Year>();
        for (int y = first.getYear() + 1; !LocalDate.of(y, 12, 31).isAfter(valuation); y++)
        {
            var from = LocalDate.of(y - 1, 12, 31);
            if (from.isBefore(first))
                continue;
            var to = LocalDate.of(y, 12, 31);
            var p = beforeTax(from, to);
            var b = prices.returnBetween(from, to);
            if (p.isPresent() && b.isPresent())
                out.add(new Year(y, p.get(), b.get()));
        }
        return out;
    }
}
