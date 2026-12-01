package io.portfoliolens.core;

import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * The fixed periods of the performance view and their dates. Every period closes at the holdings valuation
 * date and opens at the end of the day before it starts. Pure calculation, no I/O.
 */
public final class PerformancePeriods
{
    private PerformancePeriods()
    {
    }

    public enum Kind
    {
        YEAR_TO_DATE, ONE_YEAR, TWO_YEARS, THREE_YEARS, FIVE_YEARS, TEN_YEARS, SINCE_FIRST_TRADE
    }

    /**
     * @param opening
     *            the valuation date at the end of which the period opens
     * @param available
     *            false when the period would start before the first trade
     */
    public record Period(Kind kind, LocalDate opening, LocalDate closing, boolean available)
    {
        public Period
        {
            Objects.requireNonNull(kind);
            Objects.requireNonNull(opening);
            Objects.requireNonNull(closing);
        }
    }

    /**
     * The seven periods in display order, or an empty list for a file without trades (change more-periods, D1).
     *
     * @param firstTrade
     *            the date of the earliest trade start, empty when the file has no trade
     */
    public static List<Period> of(LocalDate valuationDate, Optional<LocalDate> firstTrade)
    {
        Objects.requireNonNull(valuationDate);
        if (firstTrade.isEmpty())
            return List.of();
        var first = firstTrade.orElseThrow();
        var dayBeforeFirst = first.minusDays(1);
        return List.of( //
                        period(Kind.YEAR_TO_DATE, LocalDate.of(valuationDate.getYear() - 1, 12, 31), valuationDate,
                                        dayBeforeFirst), //
                        period(Kind.ONE_YEAR, valuationDate.minusYears(1), valuationDate, dayBeforeFirst), //
                        period(Kind.TWO_YEARS, valuationDate.minusYears(2), valuationDate, dayBeforeFirst), //
                        period(Kind.THREE_YEARS, valuationDate.minusYears(3), valuationDate, dayBeforeFirst), //
                        period(Kind.FIVE_YEARS, valuationDate.minusYears(5), valuationDate, dayBeforeFirst), //
                        period(Kind.TEN_YEARS, valuationDate.minusYears(10), valuationDate, dayBeforeFirst), //
                        period(Kind.SINCE_FIRST_TRADE, dayBeforeFirst, valuationDate, dayBeforeFirst));
    }

    private static Period period(Kind kind, LocalDate opening, LocalDate closing, LocalDate dayBeforeFirst)
    {
        // a period that opens before the day before the first trade would start before the first trade
        var available = !opening.isBefore(dayBeforeFirst) && opening.isBefore(closing);
        return new Period(kind, opening, closing, available);
    }
}
