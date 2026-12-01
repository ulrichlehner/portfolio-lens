package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.MathContext;
import java.util.Objects;
import java.util.Optional;

import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;

/**
 * The tax rate of the comparison after taxes (change after-tax-comparison, design D2): set with
 * {@code LENS_TAX_RATE}, or inferred from the portfolio's own bookings as the taxes paid divided by the realized
 * gains and dividends they were paid on. One rate for gains and dividends, as a fraction.
 *
 * @param rate
 *            the rate as a fraction, 0.264 for 26.4 %
 * @param set
 *            true when it comes from the setting, false when inferred
 */
public record TaxRate(BigDecimal rate, boolean set)
{
    /** The highest inferred rate; a higher quotient comes from refunds or late bookings, not from a real rate. */
    static final BigDecimal MAX_INFERRED = new BigDecimal("0.5");

    public TaxRate
    {
        Objects.requireNonNull(rate);
    }

    /**
     * The rate to use: the setting when present, else the rate inferred from the period that covers the whole
     * history, else none.
     */
    public static Optional<TaxRate> of(Optional<BigDecimal> setting, Optional<PeriodResult> history)
    {
        if (setting.isPresent())
            return Optional.of(new TaxRate(setting.get(), true));
        return history.flatMap(TaxRate::infer);
    }

    /**
     * Taxes over realized gains and dividends of every instrument of the period, when both are positive, bounded to
     * 0 to 50 %. Taxes not attributed to an instrument, such as on account interest, are not counted.
     */
    static Optional<TaxRate> infer(PeriodResult history)
    {
        var taxes = BigDecimal.ZERO;
        var base = BigDecimal.ZERO;
        for (var item : history.instruments())
        {
            var perf = item.performance();
            taxes = taxes.add(perf.expenses().map(e -> e.taxes()).orElse(BigDecimal.ZERO));
            base = base.add(perf.gains().map(g -> g.realizedCapitalGains()).orElse(BigDecimal.ZERO));
            base = base.add(perf.income().map(i -> i.dividends()).orElse(BigDecimal.ZERO));
        }
        if (taxes.signum() <= 0 || base.signum() <= 0)
            return Optional.empty();
        return Optional.of(new TaxRate(taxes.divide(base, MathContext.DECIMAL64).min(MAX_INFERRED), false));
    }
}
