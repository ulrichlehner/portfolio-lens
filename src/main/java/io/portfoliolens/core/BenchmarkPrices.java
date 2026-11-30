package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.MathContext;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.TreeMap;

/**
 * Daily benchmark prices in the reporting currency. The prices are stored in the price currency; when that
 * is another currency, each price is converted with the rate of the same price day (the last rate on or
 * before it). Pure calculation, no I/O.
 */
public final class BenchmarkPrices
{
    /** A price older than this many days before the date it stands for is not used. */
    public static final int MAX_STALENESS_DAYS = 7;

    private final TreeMap<LocalDate, BigDecimal> prices;
    private final TreeMap<LocalDate, BigDecimal> rates;
    private final boolean converted;

    /**
     * @param rates
     *            rates from the price currency to the reporting currency; ignored when the currencies are
     *            equal
     */
    public BenchmarkPrices(Map<LocalDate, BigDecimal> prices, String priceCurrency, String reportingCurrency,
                    Map<LocalDate, BigDecimal> rates)
    {
        this.prices = new TreeMap<>(Objects.requireNonNull(prices));
        this.rates = new TreeMap<>(Objects.requireNonNull(rates));
        this.converted = !priceCurrency.equals(reportingCurrency);
    }

    /** The newest price day, empty without prices. */
    public Optional<LocalDate> lastPriceDate()
    {
        return prices.isEmpty() ? Optional.empty() : Optional.of(prices.lastKey());
    }

    /** The price in the reporting currency standing for the date: the last one on or before it. */
    public Optional<BigDecimal> priceOn(LocalDate date)
    {
        var entry = prices.floorEntry(date);
        if (entry == null || ChronoUnit.DAYS.between(entry.getKey(), date) > MAX_STALENESS_DAYS)
            return Optional.empty();
        if (!converted)
            return Optional.of(entry.getValue());
        var rate = rates.floorEntry(entry.getKey());
        if (rate == null || ChronoUnit.DAYS.between(rate.getKey(), entry.getKey()) > MAX_STALENESS_DAYS)
            return Optional.empty();
        return Optional.of(entry.getValue().multiply(rate.getValue()));
    }

    /**
     * The return between two dates, closing price over opening price less one. Undefined when either price
     * is undefined.
     */
    public Optional<BigDecimal> returnBetween(LocalDate opening, LocalDate closing)
    {
        var from = priceOn(opening);
        var to = priceOn(closing);
        if (from.isEmpty() || to.isEmpty() || from.get().signum() <= 0)
            return Optional.empty();
        return Optional.of(to.get().divide(from.get(), MathContext.DECIMAL64).subtract(BigDecimal.ONE));
    }
}
