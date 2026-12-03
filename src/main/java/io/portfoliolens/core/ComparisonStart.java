package io.portfoliolens.core;

import java.time.LocalDate;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Stream;

/**
 * The day on which the comparison since the first trade opens (change comparison-start, design D2): the first price
 * day of the yardsticks when it is after the period's opening, so that the portfolio and every yardstick start from
 * the same close. A window opening before a yardstick's first price has no return, because a return needs a price on
 * or before its opening. Pure calculation, no I/O.
 */
public final class ComparisonStart
{
    private ComparisonStart()
    {
    }

    /**
     * @param opening
     *            the opening of the period since the first trade, the day before the first trade
     * @param closing
     *            the comparison date the period closes on
     * @param benchmarkFirstPriceDay
     *            the oldest benchmark price day, empty without benchmark prices
     * @param goldFirstPriceDay
     *            the oldest gold price day, empty when gold is not compared or has no prices
     * @return the later opening, empty when the period opens on or after every first price day, or when no day is
     *         left to compare
     */
    public static Optional<LocalDate> of(LocalDate opening, LocalDate closing, Optional<LocalDate> benchmarkFirstPriceDay,
                    Optional<LocalDate> goldFirstPriceDay)
    {
        Objects.requireNonNull(opening);
        Objects.requireNonNull(closing);
        if (benchmarkFirstPriceDay.isEmpty())
            return Optional.empty();
        var start = Stream.of(benchmarkFirstPriceDay, goldFirstPriceDay).flatMap(Optional::stream)
                        .max(LocalDate::compareTo).orElseThrow();
        return start.isAfter(opening) && start.isBefore(closing) ? Optional.of(start) : Optional.empty();
    }
}
