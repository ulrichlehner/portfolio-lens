package io.portfoliolens.core;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * The stretches of a period for "When the gap opened" (change add-new-page-drove-view, design D2): calendar quarters
 * for a period of a year or less, calendar years otherwise, the first and the last cut to the period. Like the periods,
 * a stretch opens at the end of its opening day.
 */
public final class Stretches
{
    private Stretches()
    {
    }

    public enum Kind
    {
        QUARTER, YEAR
    }

    public record Window(Kind kind, LocalDate opening, LocalDate closing)
    {
        public Window
        {
            Objects.requireNonNull(kind);
            Objects.requireNonNull(opening);
            Objects.requireNonNull(closing);
        }
    }

    /** The stretches from {@code opening} to {@code closing}, oldest first; empty when the period is empty. */
    public static List<Window> of(LocalDate opening, LocalDate closing)
    {
        Objects.requireNonNull(opening);
        Objects.requireNonNull(closing);
        var out = new ArrayList<Window>();
        if (!opening.isBefore(closing))
            return out;
        var kind = closing.isAfter(opening.plusYears(1)) ? Kind.YEAR : Kind.QUARTER;
        var at = opening;
        while (at.isBefore(closing))
        {
            var end = kind == Kind.YEAR ? yearEnd(at) : quarterEnd(at);
            if (end.isAfter(closing))
                end = closing;
            out.add(new Window(kind, at, end));
            at = end;
        }
        return out;
    }

    /** The first 31 December after {@code day}. */
    private static LocalDate yearEnd(LocalDate day)
    {
        var end = LocalDate.of(day.getYear(), 12, 31);
        return end.isAfter(day) ? end : LocalDate.of(day.getYear() + 1, 12, 31);
    }

    /** The first quarter end after {@code day}. */
    private static LocalDate quarterEnd(LocalDate day)
    {
        var month = ((day.getMonthValue() - 1) / 3 + 1) * 3;
        var end = LocalDate.of(day.getYear(), month, 1).withDayOfMonth(LocalDate.of(day.getYear(), month, 1).lengthOfMonth());
        if (end.isAfter(day))
            return end;
        var next = end.plusMonths(3);
        return next.withDayOfMonth(next.lengthOfMonth());
    }
}
