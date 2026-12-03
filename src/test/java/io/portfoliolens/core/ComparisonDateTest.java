package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDate;
import java.util.Optional;

import org.junit.jupiter.api.Test;

/** Change comparison-date, design D2. */
public class ComparisonDateTest
{
    private static Optional<LocalDate> day(String value)
    {
        return Optional.of(LocalDate.parse(value));
    }

    private static final LocalDate VALUATION = LocalDate.parse("2026-12-03");

    @Test
    void runDuringTheDayEndsOnTheNewestPriceDay()
    {
        assertEquals(LocalDate.parse("2026-12-02"), ComparisonDate.of(VALUATION, day("2026-12-02"), day("2026-12-02")));
    }

    @Test
    void pricesOfTheRunDayKeepTheValuationDate()
    {
        assertEquals(VALUATION, ComparisonDate.of(VALUATION, day("2026-12-03"), day("2026-12-03")));
    }

    @Test
    void weekendRunEndsOnFriday()
    {
        var sunday = LocalDate.parse("2026-12-06");
        assertEquals(LocalDate.parse("2026-12-04"), ComparisonDate.of(sunday, day("2026-12-04"), Optional.empty()));
    }

    @Test
    void olderGoldHoldsTheDateBack()
    {
        assertEquals(LocalDate.parse("2026-12-01"), ComparisonDate.of(VALUATION, day("2026-12-02"), day("2026-12-01")));
    }

    @Test
    void staleGoldDoesNotCount()
    {
        assertEquals(LocalDate.parse("2026-12-02"), ComparisonDate.of(VALUATION, day("2026-12-02"), day("2026-11-23")));
    }

    @Test
    void staleBenchmarkDoesNotCount()
    {
        assertEquals(VALUATION, ComparisonDate.of(VALUATION, day("2026-11-20"), Optional.empty()));
    }

    @Test
    void withoutBenchmarkPricesTheValuationDate()
    {
        assertEquals(VALUATION, ComparisonDate.of(VALUATION, Optional.empty(), day("2026-12-02")));
    }

    @Test
    void priceAfterTheValuationDateDoesNotMoveIt()
    {
        assertEquals(VALUATION, ComparisonDate.of(VALUATION, day("2026-12-04"), Optional.empty()));
    }
}
