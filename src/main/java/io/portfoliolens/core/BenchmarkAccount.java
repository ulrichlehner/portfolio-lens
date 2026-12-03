package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.MathContext;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.TreeMap;

/**
 * A benchmark account that mirrors cash flows (change trade-mirror, design D2, D3): each flow buys or sells benchmark
 * units at the price standing for its day, and the account is valued at the closing price. The balance may fall below
 * zero when an outflow exceeds it. Pure calculation, no I/O.
 */
public final class BenchmarkAccount
{
    private static final MathContext MC = MathContext.DECIMAL64;

    private BenchmarkAccount()
    {
    }

    /**
     * One cash flow into or out of the account.
     *
     * @param amount
     *            positive when money goes in (a buy, an opening position), negative when it comes out (a sale, a
     *            dividend)
     */
    public record Flow(LocalDate date, BigDecimal amount)
    {
        public Flow
        {
            Objects.requireNonNull(date);
            Objects.requireNonNull(amount);
        }
    }

    /**
     * The account over one window.
     *
     * @param closingValue
     *            the units held at the closing date times the closing price; negative when the balance is
     * @param inflows
     *            the sum of the positive flows
     * @param outflows
     *            the sum of the negative flows, as a positive amount
     * @param averageCapital
     *            the modified Dietz denominator of the flows: each flow weighted by the share of the window it stays
     *            in, the same for every account that mirrors these flows
     */
    public record Result(BigDecimal closingValue, BigDecimal inflows, BigDecimal outflows, BigDecimal averageCapital)
    {
        /** What the account earned: its closing value plus what came out less what went in. */
        public BigDecimal earnings()
        {
            return closingValue.add(outflows).subtract(inflows);
        }

        /** The sum of two accounts over the same window; the account is linear in its flows. */
        public Result plus(Result other)
        {
            return new Result(closingValue.add(other.closingValue), inflows.add(other.inflows),
                            outflows.add(other.outflows), averageCapital.add(other.averageCapital));
        }

        public static final Result EMPTY = new Result(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO);
    }

    /**
     * Mirrors the flows from {@code opening} to {@code closing}. Flows of the same day are netted first. A flow dated on
     * the opening date stays in the window for its whole length.
     *
     * @return empty when a day with a flow or the closing date has no price
     */
    public static Optional<Result> of(LocalDate opening, LocalDate closing, List<Flow> flows, BenchmarkPrices prices)
    {
        var byDay = new TreeMap<LocalDate, BigDecimal>();
        for (var flow : flows)
            byDay.merge(flow.date(), flow.amount(), BigDecimal::add);
        var length = Math.max(ChronoUnit.DAYS.between(opening, closing), 1);
        var units = BigDecimal.ZERO;
        var inflows = BigDecimal.ZERO;
        var outflows = BigDecimal.ZERO;
        var capital = BigDecimal.ZERO;
        for (var day : byDay.entrySet())
        {
            var amount = day.getValue();
            if (amount.signum() == 0)
                continue;
            var price = prices.priceOn(day.getKey());
            if (price.isEmpty() || price.get().signum() <= 0)
                return Optional.empty();
            units = units.add(amount.divide(price.get(), MC));
            if (amount.signum() > 0)
                inflows = inflows.add(amount);
            else
                outflows = outflows.subtract(amount);
            var remaining = Math.max(ChronoUnit.DAYS.between(day.getKey(), closing), 0);
            capital = capital.add(amount.multiply(BigDecimal.valueOf(remaining)).divide(BigDecimal.valueOf(length), MC));
        }
        var closingPrice = prices.priceOn(closing);
        if (closingPrice.isEmpty())
            return Optional.empty();
        return Optional.of(new Result(units.multiply(closingPrice.get(), MC), inflows, outflows, capital));
    }
}
