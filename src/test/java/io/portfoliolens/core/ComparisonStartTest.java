package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDate;
import java.util.Optional;

import org.junit.jupiter.api.Test;

/** Change comparison-start, design D2. */
public class ComparisonStartTest
{
    private static Optional<LocalDate> day(String value)
    {
        return Optional.of(LocalDate.parse(value));
    }

    private static final LocalDate CLOSING = LocalDate.parse("2026-12-02");

    @Test
    void tradesBeforeTheHistoryStartOnTheFirstPriceDay()
    {
        // first trade 2018-01-05, so the period opens on 2018-01-04
        assertEquals(day("2020-01-02"),
                        ComparisonStart.of(LocalDate.parse("2018-01-04"), CLOSING, day("2020-01-02"), day("2017-06-26")));
    }

    @Test
    void tradesWithinTheHistoryKeepTheirOpening()
    {
        assertEquals(Optional.empty(),
                        ComparisonStart.of(LocalDate.parse("2021-02-28"), CLOSING, day("2020-01-02"), day("2020-01-02")));
    }

    @Test
    void aShorterGoldHistoryMovesTheStart()
    {
        assertEquals(day("2021-06-01"),
                        ComparisonStart.of(LocalDate.parse("2018-01-04"), CLOSING, day("2020-01-02"), day("2021-06-01")));
    }

    @Test
    void aFirstPriceOneDayAfterTheOpeningStillMovesTheStart()
    {
        // a return needs a price on or before its opening, so even one day counts
        assertEquals(day("2020-01-02"),
                        ComparisonStart.of(LocalDate.parse("2020-01-01"), CLOSING, day("2020-01-02"), Optional.empty()));
    }

    @Test
    void noBenchmarkNoStart()
    {
        assertEquals(Optional.empty(),
                        ComparisonStart.of(LocalDate.parse("2018-01-04"), CLOSING, Optional.empty(), day("2017-06-26")));
    }

    @Test
    void noDayLeftNoStart()
    {
        assertEquals(Optional.empty(),
                        ComparisonStart.of(LocalDate.parse("2018-01-04"), CLOSING, day("2026-12-02"), Optional.empty()));
    }
}
