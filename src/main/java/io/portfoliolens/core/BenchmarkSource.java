package io.portfoliolens.core;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;

/**
 * Where benchmark prices come from. One call is one provider request. A call that cannot deliver throws a
 * {@link BenchmarkFailure}; it never carries a payload, a key or an amount.
 */
public interface BenchmarkSource
{
    /** Why a source could not deliver. */
    enum Reason
    {
        NO_KEY, NOT_CONFIRMED, UNKNOWN_CURRENCY, BUDGET, AUTHENTICATION, RATE_LIMITED, HTTP, NETWORK, MALFORMED
    }

    final class BenchmarkFailure extends Exception
    {
        private static final long serialVersionUID = 1L;

        private final Reason reason;

        public BenchmarkFailure(Reason reason)
        {
            super(reason.name(), null, false, false);
            this.reason = reason;
        }

        public Reason reason()
        {
            return reason;
        }
    }

    /** Fx ranges the provider offers, shortest first. */
    enum FxRange
    {
        ONE_MONTH("1m", 31), THREE_MONTHS("3m", 92), SIX_MONTHS("6m", 183), ONE_YEAR("1y", 366), TWO_YEARS("2y", 731),
        FIVE_YEARS("5y", 1827), MAX("max", Integer.MAX_VALUE);

        private final String code;
        private final int days;

        FxRange(String code, int days)
        {
            this.code = code;
            this.days = days;
        }

        public String code()
        {
            return code;
        }

        /** The shortest range that covers the given number of days back from today. */
        public static FxRange covering(long daysBack)
        {
            for (var range : values())
                if (daysBack <= range.days)
                    return range;
            return MAX;
        }
    }

    /**
     * The currency of the benchmark's prices and, when the provider gives them, its name and its running cost (TER) as
     * a fraction.
     */
    record Profile(String currency, java.util.Optional<String> name, java.util.Optional<java.math.BigDecimal> ter)
    {
        public Profile(String currency, java.util.Optional<String> name)
        {
            this(currency, name, java.util.Optional.empty());
        }
    }

    /**
     * The profile of the ISIN: its price currency and, when present, its name (change more-periods, design D7). The
     * name is cut to 120 characters.
     */
    default Profile profile(String isin) throws BenchmarkFailure
    {
        return new Profile(priceCurrency(isin), java.util.Optional.empty(), java.util.Optional.empty());
    }

    /** The currency of the ISIN's price series. */
    String priceCurrency(String isin) throws BenchmarkFailure;

    /** Daily prices from the first to the last day, both included, keyed by the UTC date of the price. */
    Map<LocalDate, BigDecimal> quotes(String isin, LocalDate from, LocalDate to) throws BenchmarkFailure;

    /** Daily rates that convert one unit of {@code from} into {@code to}, keyed by date. */
    Map<LocalDate, BigDecimal> fx(String from, String to, FxRange range) throws BenchmarkFailure;
}
