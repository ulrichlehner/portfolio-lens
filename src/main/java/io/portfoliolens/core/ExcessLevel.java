package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.Optional;

/**
 * How large a gap between the portfolio and the benchmark is compared with what chance alone produces (change
 * add-excess-levels). The usual swing of a period is the tracking error times the square root of the period's length
 * in years; the level of a gap is its size in usual swings. All figures are fractions, so 0.02 is 2.00 percentage
 * points.
 */
public final class ExcessLevel
{
    /** The size in usual swings up to which a gap is within the usual swings: the 95% level of the Strategy view. */
    static final BigDecimal WITHIN = new BigDecimal("1.96");
    private static final int SCALE = 8;
    private static final double DAYS_PER_YEAR = 365.25;

    private ExcessLevel()
    {
    }

    /** The level of a gap; the direction is part of every level but about level. */
    public enum Level
    {
        ABOUT_LEVEL(false), BEHIND_WITHIN(false), AHEAD_WITHIN(false), CLEARLY_BEHIND(true), CLEARLY_AHEAD(true);

        private final boolean clear;

        Level(boolean clear)
        {
            this.clear = clear;
        }

        /** Whether the gap is larger than the usual swings, the only level the lead card colours. */
        public boolean clear()
        {
            return clear;
        }

        /** The direction of the gap: 1 ahead, -1 behind, 0 about level. */
        public int direction()
        {
            return switch (this)
            {
                case ABOUT_LEVEL -> 0;
                case AHEAD_WITHIN, CLEARLY_AHEAD -> 1;
                case BEHIND_WITHIN, CLEARLY_BEHIND -> -1;
            };
        }
    }

    /**
     * A gap with its level.
     *
     * @param difference
     *            portfolio less benchmark, before taxes, as a fraction
     * @param swing
     *            the usual swing of the period, as a fraction
     * @param level
     *            the level of the gap
     */
    public record Reading(BigDecimal difference, BigDecimal swing, Level level)
    {
        public Reading
        {
            Objects.requireNonNull(difference);
            Objects.requireNonNull(swing);
            Objects.requireNonNull(level);
        }

        /** The size of the gap in usual swings. */
        public double swings()
        {
            return difference.doubleValue() / swing.doubleValue();
        }
    }

    /** The years between two days, as the page counts them everywhere. */
    public static double years(LocalDate from, LocalDate to)
    {
        return Math.max(ChronoUnit.DAYS.between(from, to) / DAYS_PER_YEAR, 1.0 / DAYS_PER_YEAR);
    }

    /**
     * The usual swing of a period: the annual tracking error times the square root of the years. Empty without a
     * tracking error, which needs at least {@value MonthlyReturns#MIN_MONTHS} monthly intervals, and with a tracking
     * error of zero, which gives no scale to measure a gap by.
     */
    public static Optional<BigDecimal> usualSwing(Optional<Double> trackingError, double years)
    {
        return trackingError.filter(t -> t > 0 && years > 0)
                        .map(t -> BigDecimal.valueOf(t * Math.sqrt(years)).setScale(SCALE, RoundingMode.HALF_UP));
    }

    /**
     * The level of a gap: about level up to one usual swing, within the usual swings up to 1.96, clear beyond; the
     * boundaries belong to the lower level.
     */
    public static Level of(BigDecimal difference, BigDecimal swing)
    {
        var size = difference.abs().setScale(SCALE, RoundingMode.HALF_UP);
        var one = swing.setScale(SCALE, RoundingMode.HALF_UP);
        var sign = difference.signum();
        if (sign == 0 || size.compareTo(one) <= 0)
            return Level.ABOUT_LEVEL;
        if (size.compareTo(one.multiply(WITHIN)) <= 0)
            return sign > 0 ? Level.AHEAD_WITHIN : Level.BEHIND_WITHIN;
        return sign > 0 ? Level.CLEARLY_AHEAD : Level.CLEARLY_BEHIND;
    }

    /** The gap with its level, empty without a usual swing. */
    public static Optional<Reading> read(BigDecimal difference, Optional<Double> trackingError, double years)
    {
        return usualSwing(trackingError, years).map(s -> new Reading(difference, s, of(difference, s)));
    }
}
