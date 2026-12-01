package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.PerformancePeriods.Kind;

public class PerformancePeriodsTest
{
    private static final LocalDate VALUATION = LocalDate.of(2026, 5, 20);

    private static PerformancePeriods.Period period(java.util.List<PerformancePeriods.Period> all, Kind kind)
    {
        return all.stream().filter(p -> p.kind() == kind).findFirst().orElseThrow();
    }

    @Test
    public void testOldPortfolioHasAllPeriods()
    {
        var all = PerformancePeriods.of(VALUATION, Optional.of(LocalDate.of(2020, 2, 3)));
        assertEquals(7, all.size());
        var ytd = period(all, Kind.YEAR_TO_DATE);
        assertEquals(LocalDate.of(2025, 12, 31), ytd.opening());
        assertEquals(VALUATION, ytd.closing());
        assertEquals(LocalDate.of(2025, 5, 20), period(all, Kind.ONE_YEAR).opening());
        assertEquals(LocalDate.of(2024, 5, 20), period(all, Kind.TWO_YEARS).opening());
        assertEquals(LocalDate.of(2023, 5, 20), period(all, Kind.THREE_YEARS).opening());
        assertEquals(LocalDate.of(2021, 5, 20), period(all, Kind.FIVE_YEARS).opening());
        assertEquals(LocalDate.of(2020, 2, 2), period(all, Kind.SINCE_FIRST_TRADE).opening());
        // spec "Five years": 10 years would start before the first trade
        assertFalse(period(all, Kind.TEN_YEARS).available());
        assertTrue(all.stream().filter(p -> p.kind() != Kind.TEN_YEARS).allMatch(PerformancePeriods.Period::available));
    }

    @Test
    public void testPortfolioYoungerThanThreeYears()
    {
        var all = PerformancePeriods.of(VALUATION, Optional.of(LocalDate.of(2024, 9, 2)));
        assertFalse(period(all, Kind.THREE_YEARS).available());
        assertTrue(period(all, Kind.ONE_YEAR).available());
        var since = period(all, Kind.SINCE_FIRST_TRADE);
        assertTrue(since.available());
        assertEquals(LocalDate.of(2024, 9, 1), since.opening());
    }

    @Test
    public void testPeriodOpeningTheDayBeforeTheFirstTradeIsAvailable()
    {
        // the 1-year period opens on 2025-05-20; a first trade on 2025-05-21 starts exactly there
        var all = PerformancePeriods.of(VALUATION, Optional.of(LocalDate.of(2025, 5, 21)));
        assertTrue(period(all, Kind.ONE_YEAR).available());
        var later = PerformancePeriods.of(VALUATION, Optional.of(LocalDate.of(2025, 5, 22)));
        assertFalse(period(later, Kind.ONE_YEAR).available());
    }

    @Test
    public void testFirstTradeThisYearMakesYearToDateStartLate()
    {
        var all = PerformancePeriods.of(VALUATION, Optional.of(LocalDate.of(2026, 2, 10)));
        assertFalse(period(all, Kind.YEAR_TO_DATE).available());
        assertTrue(period(all, Kind.SINCE_FIRST_TRADE).available());
    }

    @Test
    public void testFileWithoutTradesHasNoPeriods()
    {
        assertTrue(PerformancePeriods.of(VALUATION, Optional.empty()).isEmpty());
    }

    @Test
    public void testLeapDayValuationDate()
    {
        var all = PerformancePeriods.of(LocalDate.of(2028, 2, 29), Optional.of(LocalDate.of(2010, 1, 1)));
        assertEquals(LocalDate.of(2027, 2, 28), period(all, Kind.ONE_YEAR).opening());
        assertEquals(LocalDate.of(2025, 2, 28), period(all, Kind.THREE_YEARS).opening());
    }
}
