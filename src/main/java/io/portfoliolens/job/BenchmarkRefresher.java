package io.portfoliolens.job;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.MathContext;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.TreeMap;
import java.util.logging.Logger;

import io.portfoliolens.core.BenchmarkPrices;
import io.portfoliolens.core.BenchmarkSource;
import io.portfoliolens.core.BenchmarkSource.BenchmarkFailure;
import io.portfoliolens.core.BenchmarkSource.FxRange;
import io.portfoliolens.core.BenchmarkState;

/**
 * Brings the benchmark prices up to date and says what the run can use (design D5, D8). A failure of any
 * kind never throws: the cached prices are used when there are some, otherwise the reason is returned.
 *
 * <ul>
 * <li>at most one request series per calendar day;</li>
 * <li>incremental: quotes from the last cached day, the exchange rates for the shortest range that covers the
 * missing days;</li>
 * <li>a full refetch of the history every {@value #FULL_REFETCH_DAYS} days and after a day-to-day price
 * change above 40 %, which suggests an adjustment by the provider.</li>
 * </ul>
 */
public final class BenchmarkRefresher
{
    private static final Logger LOG = Logger.getLogger(BenchmarkRefresher.class.getName());

    /**
     * The start of a full request (change comparison-start, design D5): early enough for any history the provider has,
     * which returns what it has. Its history of the default benchmark starts on 2020-01-02, of the default gold on
     * 2017-06-26.
     */
    static final LocalDate HISTORY_START = LocalDate.of(2000, 1, 1);
    static final int FULL_REFETCH_DAYS = 30;
    private static final BigDecimal MAX_DAILY_CHANGE = new BigDecimal("0.40");

    /**
     * @param prices
     *            present for {@code OK} and {@code STALE}
     * @param lastPriceDate
     *            the newest price day, for the page and the status
     */
    public record Outcome(BenchmarkState state, Optional<LocalDate> lastPriceDate, Optional<BenchmarkPrices> prices,
                    Optional<String> name)
    {
        static Outcome without(BenchmarkState state)
        {
            return new Outcome(state, Optional.empty(), Optional.empty(), Optional.empty());
        }

        public boolean hasPrices()
        {
            return prices.isPresent();
        }

        /** The oldest price day, for the status (change comparison-start, D6). */
        public Optional<LocalDate> firstPriceDate()
        {
            return prices.flatMap(BenchmarkPrices::firstPriceDate);
        }
    }

    private final BenchmarkSource source;
    private final BenchmarkCache cache;
    private final Clock clock;

    public BenchmarkRefresher(BenchmarkSource source, BenchmarkCache cache, Clock clock)
    {
        this.source = Objects.requireNonNull(source);
        this.cache = Objects.requireNonNull(cache);
        this.clock = Objects.requireNonNull(clock);
    }

    /**
     * @param isin
     *            the configured benchmark, empty when none
     * @param hasKey
     *            a provider key is configured
     * @param confirmed
     *            the local storage confirmation is set; without it the cached data is deleted
     */
    public Outcome refresh(Optional<String> isin, String reportingCurrency, boolean hasKey, boolean confirmed)
    {
        if (isin.isEmpty())
            return Outcome.without(BenchmarkState.NOT_CONFIGURED);
        if (!confirmed)
        {
            cache.delete();
            return Outcome.without(hasKey ? BenchmarkState.NOT_CONFIRMED : BenchmarkState.NO_KEY);
        }
        var cached = cache.load(isin.get(), reportingCurrency);
        var today = clock.instant().atZone(ZoneOffset.UTC).toLocalDate();
        if (cached.isPresent() && !cached.get().lastFetch().isBefore(today))
            return outcome(BenchmarkState.OK, cached.get());

        BenchmarkState reason;
        try
        {
            if (!hasKey)
                throw new BenchmarkFailure(BenchmarkSource.Reason.NO_KEY);
            var data = fetch(isin.get(), reportingCurrency, cached, today);
            cache.store(data);
            return outcome(BenchmarkState.OK, data);
        }
        catch (BenchmarkFailure e)
        {
            reason = switch (e.reason())
            {
                case NO_KEY -> BenchmarkState.NO_KEY;
                case NOT_CONFIRMED -> BenchmarkState.NOT_CONFIRMED;
                case UNKNOWN_CURRENCY -> BenchmarkState.UNKNOWN_CURRENCY;
                default -> BenchmarkState.UNAVAILABLE;
            };
        }
        catch (IOException | RuntimeException e)
        {
            // the cache could not be written; the fetched data is dropped, the next run asks again
            reason = BenchmarkState.UNAVAILABLE;
        }
        return cached.map(data -> outcome(BenchmarkState.STALE, data)).orElseGet(() -> Outcome.without(reason));
    }

    private static Outcome outcome(BenchmarkState state, BenchmarkCache.Data data)
    {
        return new Outcome(state, data.lastPriceDate(), Optional.of(data.toPrices()), data.name().filter(n -> !n.isEmpty()));
    }

    private BenchmarkCache.Data fetch(String isin, String reportingCurrency, Optional<BenchmarkCache.Data> cached,
                    LocalDate today) throws BenchmarkFailure
    {
        boolean full = cached.isEmpty() || ChronoUnit.DAYS.between(cached.get().fullFetch(), today) >= FULL_REFETCH_DAYS;
        boolean warned = false;
        if (!full)
        {
            var updated = incremental(cached.get(), today);
            if (updated.isPresent())
                return updated.get();
            LOG.warning("a benchmark price changed by more than 40 % between two days; "
                            + "the history is requested in full");
            warned = true;
        }
        return full(isin, reportingCurrency, today, warned);
    }

    private BenchmarkCache.Data full(String isin, String reportingCurrency, LocalDate today, boolean alreadyWarned)
                    throws BenchmarkFailure
    {
        var profile = source.profile(isin);
        var priceCurrency = profile.currency();
        var prices = new TreeMap<>(source.quotes(isin, HISTORY_START, today));
        if (prices.isEmpty())
            throw new BenchmarkFailure(BenchmarkSource.Reason.MALFORMED);
        var rates = new TreeMap<LocalDate, BigDecimal>();
        if (!priceCurrency.equals(reportingCurrency))
            rates.putAll(source.fx(priceCurrency, reportingCurrency, FxRange.MAX));
        if (!alreadyWarned && jumpAfter(prices, Optional.empty()))
            LOG.warning("a benchmark price changed by more than 40 % between two days in the provider's history");
        // an empty name records that the profile was asked and gave none, so it is not asked again daily
        return new BenchmarkCache.Data(isin, reportingCurrency, priceCurrency, prices, rates, today, today,
                        Optional.of(profile.name().orElse("")));
    }

    /** The updated data, or empty when a price jump asks for a full refetch. */
    private Optional<BenchmarkCache.Data> incremental(BenchmarkCache.Data cached, LocalDate today)
                    throws BenchmarkFailure
    {
        var from = cached.prices().lastKey();
        var prices = new TreeMap<>(cached.prices());
        prices.putAll(source.quotes(cached.isin(), from, today));
        if (jumpAfter(prices, Optional.of(from)))
            return Optional.empty();
        var rates = new TreeMap<>(cached.rates());
        if (cached.converted() && (rates.isEmpty() || prices.lastKey().isAfter(rates.lastKey())))
        {
            var missing = rates.isEmpty() ? Long.MAX_VALUE : ChronoUnit.DAYS.between(rates.lastKey(), today);
            rates.putAll(source.fx(cached.priceCurrency(), cached.reportingCurrency(), FxRange.covering(missing)));
        }
        // a cache of an earlier release has no name, or the profile had none: one profile request with the daily
        // update until a name arrives (change more-periods, design D7; change overview-lead-focus, D4)
        var name = cached.name();
        if (name.filter(n -> !n.isEmpty()).isEmpty())
        {
            try
            {
                name = Optional.of(source.profile(cached.isin()).name().orElse(""));
            }
            catch (BenchmarkFailure e)
            {
                name = Optional.empty();
            }
        }
        return Optional.of(new BenchmarkCache.Data(cached.isin(), cached.reportingCurrency(),
                        cached.priceCurrency(), prices, rates, cached.fullFetch(), today, name));
    }

    /** A change of more than 40 % between two neighbouring prices on or after the given day. */
    static boolean jumpAfter(TreeMap<LocalDate, BigDecimal> prices, Optional<LocalDate> since)
    {
        BigDecimal previous = null;
        for (Map.Entry<LocalDate, BigDecimal> entry : prices.entrySet())
        {
            if (previous != null && (since.isEmpty() || !entry.getKey().isBefore(since.get())))
            {
                var change = entry.getValue().divide(previous, MathContext.DECIMAL64).subtract(BigDecimal.ONE).abs();
                if (change.compareTo(MAX_DAILY_CHANGE) > 0)
                    return true;
            }
            previous = entry.getValue();
        }
        return false;
    }
}
