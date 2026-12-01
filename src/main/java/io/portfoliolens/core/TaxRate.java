package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.MathContext;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;

/**
 * The tax rate of the comparison after taxes (change after-tax-comparison, design D2): set with
 * {@code LENS_TAX_RATE}, or inferred from the portfolio's own bookings. One rate for gains and dividends, as a
 * fraction.
 * <p>
 * The inference takes, per instrument, the taxes over the realized gains and dividends they stand against, and the
 * median of these ratios over the instruments that have both. Taxes on deemed income of accumulating funds, booked
 * without a sale or dividend, and foreign withholding that is not booked as tax move single instruments away from
 * the rate, but not the median. When the median is within two percentage points of a known flat rate, that rate is
 * used and named.
 *
 * @param rate
 *            the rate as a fraction, 0.275 for 27.5 %
 * @param set
 *            true when it comes from the setting, false when inferred
 * @param name
 *            the name of the matched flat rate, such as "Austrian capital gains tax", or empty
 */
public record TaxRate(BigDecimal rate, boolean set, Optional<String> name)
{
    /** The highest inferred rate. */
    static final BigDecimal MAX_INFERRED = new BigDecimal("0.5");
    /** How close the median must be to a known flat rate to take that rate. */
    static final BigDecimal MATCH = new BigDecimal("0.02");

    /** Known flat rates on capital income, with their names. */
    record Flat(BigDecimal rate, String name)
    {
    }

    static final List<Flat> FLAT_RATES = List.of(new Flat(new BigDecimal("0.275"), "Austrian capital gains tax"),
                    new Flat(new BigDecimal("0.26375"), "German flat tax with solidarity surcharge"),
                    new Flat(new BigDecimal("0.2799"), "German flat tax with solidarity surcharge and 9% church tax"));

    public TaxRate
    {
        Objects.requireNonNull(rate);
        Objects.requireNonNull(name);
    }

    public TaxRate(BigDecimal rate, boolean set)
    {
        this(rate, set, Optional.empty());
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

    /** The median ratio of taxes to realized gains and dividends over the instruments that have both. */
    static Optional<TaxRate> infer(PeriodResult history)
    {
        var ratios = new ArrayList<BigDecimal>();
        for (var item : history.instruments())
        {
            var perf = item.performance();
            var taxes = perf.expenses().map(e -> e.taxes()).orElse(BigDecimal.ZERO);
            var base = perf.gains().map(g -> g.realizedCapitalGains()).orElse(BigDecimal.ZERO)
                            .add(perf.income().map(i -> i.dividends()).orElse(BigDecimal.ZERO));
            if (taxes.signum() > 0 && base.signum() > 0)
                ratios.add(taxes.divide(base, MathContext.DECIMAL64));
        }
        if (ratios.isEmpty())
            return Optional.empty();
        ratios.sort(null);
        int n = ratios.size();
        var median = n % 2 == 1 ? ratios.get(n / 2)
                        : ratios.get(n / 2 - 1).add(ratios.get(n / 2)).divide(BigDecimal.TWO, MathContext.DECIMAL64);
        var nearest = FLAT_RATES.stream().min((a, b) -> a.rate().subtract(median).abs()
                        .compareTo(b.rate().subtract(median).abs())).orElseThrow();
        if (nearest.rate().subtract(median).abs().compareTo(MATCH) <= 0)
            return Optional.of(new TaxRate(nearest.rate(), false, Optional.of(nearest.name())));
        return Optional.of(new TaxRate(median.min(MAX_INFERRED), false));
    }
}
