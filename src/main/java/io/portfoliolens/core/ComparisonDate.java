package io.portfoliolens.core;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Stream;

/**
 * The day on which the portfolio and its yardsticks are compared (change comparison-date, design D2): the earliest of
 * the valuation date and the newest price day of each yardstick. A yardstick whose newest price is more than
 * {@link BenchmarkPrices#MAX_STALENESS_DAYS} days before the valuation date does not count, because its returns are
 * undefined anyway. Pure calculation, no I/O.
 */
public final class ComparisonDate
{
    private ComparisonDate()
    {
    }

    /**
     * @param benchmarkLastPriceDay
     *            the newest benchmark price day, empty without benchmark prices
     * @param goldLastPriceDay
     *            the newest gold price day, empty when gold is not compared or has no prices
     */
    public static LocalDate of(LocalDate valuationDate, Optional<LocalDate> benchmarkLastPriceDay,
                    Optional<LocalDate> goldLastPriceDay)
    {
        Objects.requireNonNull(valuationDate);
        if (benchmarkLastPriceDay.isEmpty())
            return valuationDate;
        return Stream.of(benchmarkLastPriceDay, goldLastPriceDay).flatMap(Optional::stream)
                        .filter(d -> ChronoUnit.DAYS.between(d, valuationDate) <= BenchmarkPrices.MAX_STALENESS_DAYS)
                        .filter(d -> d.isBefore(valuationDate)).min(LocalDate::compareTo).orElse(valuationDate);
    }
}
