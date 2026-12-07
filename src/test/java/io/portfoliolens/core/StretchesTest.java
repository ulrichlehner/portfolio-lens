package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.Stretches.Kind;
import io.portfoliolens.core.Stretches.Window;

class StretchesTest
{
    private static Window w(Kind kind, String opening, String closing)
    {
        return new Window(kind, LocalDate.parse(opening), LocalDate.parse(closing));
    }

    @Test
    void testOneYearIsCutToQuarters()
    {
        assertEquals(List.of(w(Kind.QUARTER, "2025-11-14", "2025-12-31"), w(Kind.QUARTER, "2025-12-31", "2026-03-31"),
                        w(Kind.QUARTER, "2026-03-31", "2026-06-30"), w(Kind.QUARTER, "2026-06-30", "2026-09-30"),
                        w(Kind.QUARTER, "2026-09-30", "2026-11-14")),
                        Stretches.of(LocalDate.parse("2025-11-14"), LocalDate.parse("2026-11-14")));
    }

    @Test
    void testYearToDateFromYearEnd()
    {
        assertEquals(List.of(w(Kind.QUARTER, "2025-12-31", "2026-03-31"), w(Kind.QUARTER, "2026-03-31", "2026-04-02")),
                        Stretches.of(LocalDate.parse("2025-12-31"), LocalDate.parse("2026-04-02")));
    }

    @Test
    void testLongerPeriodsInCalendarYears()
    {
        assertEquals(List.of(w(Kind.YEAR, "2023-11-14", "2023-12-31"), w(Kind.YEAR, "2023-12-31", "2024-12-31"),
                        w(Kind.YEAR, "2024-12-31", "2025-12-31"), w(Kind.YEAR, "2025-12-31", "2026-11-14")),
                        Stretches.of(LocalDate.parse("2023-11-14"), LocalDate.parse("2026-11-14")));
    }

    @Test
    void testEmptyPeriod()
    {
        assertTrue(Stretches.of(LocalDate.parse("2026-01-01"), LocalDate.parse("2026-01-01")).isEmpty());
    }
}
