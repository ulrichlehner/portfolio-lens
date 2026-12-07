package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.ExcessLevel.Level;
import io.portfoliolens.core.MonthlyReturns.Month;

/** The scenarios of "Usual swing" and "Level of a gap" of the excess-levels capability, in percentage points. */
public class ExcessLevelTest
{
    private static BigDecimal pp(String points)
    {
        return new BigDecimal(points).movePointLeft(2);
    }

    private static String swingPoints(Optional<Double> trackingError, double years)
    {
        return ExcessLevel.usualSwing(trackingError, years).map(s -> s.movePointRight(2).setScale(2).toPlainString())
                        .orElse("none");
    }

    private static Level level(String difference, String swing)
    {
        return ExcessLevel.of(pp(difference), pp(swing));
    }

    @Test
    public void testOneYear()
    {
        assertEquals("2.00", swingPoints(Optional.of(0.02), 1));
    }

    @Test
    public void testFourYears()
    {
        assertEquals("4.00", swingPoints(Optional.of(0.02), 4));
    }

    @Test
    public void testShortHistoryHasNoUsualSwing()
    {
        var months = new ArrayList<Month>();
        for (int i = 0; i < 20; i++)
            months.add(new Month(LocalDate.of(2024, 1, 31).plusMonths(i), LocalDate.of(2024, 1, 31).plusMonths(i + 1),
                            0.01 + (i % 3) * 0.004, 0.008));
        var risk = MonthlyReturns.risk(months);
        assertTrue(risk.isEmpty());
        assertEquals("none", swingPoints(risk.map(MonthlyReturns.Risk::trackingError), 2));
    }

    @Test
    public void testAboutLevel()
    {
        assertEquals(Level.ABOUT_LEVEL, level("-2.24", "5.00"));
    }

    @Test
    public void testWithinTheUsualSwings()
    {
        assertEquals(Level.BEHIND_WITHIN, level("-3.30", "1.90"));
        assertEquals(Level.AHEAD_WITHIN, level("3.30", "1.90"));
    }

    @Test
    public void testClearlyAhead()
    {
        assertEquals(Level.CLEARLY_AHEAD, level("4.50", "2.00"));
        assertEquals(Level.CLEARLY_BEHIND, level("-4.50", "2.00"));
        assertTrue(Level.CLEARLY_AHEAD.clear() && !Level.AHEAD_WITHIN.clear());
    }

    @Test
    public void testOnTheBoundary()
    {
        assertEquals(Level.ABOUT_LEVEL, level("-2.00", "2.00"));
        assertEquals(Level.BEHIND_WITHIN, level("-3.92", "2.00"));
        assertEquals(Level.CLEARLY_BEHIND, level("-3.93", "2.00"));
    }

    @Test
    public void testNoGapIsAboutLevelAndNoTrackingErrorGivesNoSwing()
    {
        assertEquals(Level.ABOUT_LEVEL, level("0.00", "2.00"));
        assertEquals("none", swingPoints(Optional.of(0.0), 1));
        assertEquals("none", swingPoints(Optional.empty(), 1));
    }

    @Test
    public void testTheReadingCarriesTheSizeInUsualSwings()
    {
        var reading = ExcessLevel.read(pp("-3.00"), Optional.of(0.02), 1).orElseThrow();
        assertEquals(Level.BEHIND_WITHIN, reading.level());
        assertEquals(-1.5, reading.swings(), 1e-9);
        assertTrue(ExcessLevel.read(pp("-3.00"), Optional.empty(), 1).isEmpty());
    }
}
