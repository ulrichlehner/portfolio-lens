package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

/** Invented prices. */
public class BenchmarkPricesTest
{
    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static LocalDate day(String value)
    {
        return LocalDate.parse(value);
    }

    private static BenchmarkPrices eur(Map<LocalDate, BigDecimal> prices)
    {
        return new BenchmarkPrices(prices, "EUR", "EUR", Map.of());
    }

    @Test
    public void testWeekendOpeningUsesFriday()
    {
        // 2026-03-01 is a Sunday
        var prices = eur(Map.of(day("2026-02-27"), d("100"), day("2026-05-20"), d("110")));
        assertEquals(Optional.of(d("100")), prices.priceOn(day("2026-03-01")));
        assertEquals(0, d("0.1").compareTo(prices.returnBetween(day("2026-03-01"), day("2026-05-20")).orElseThrow()));
    }

    @Test
    public void testWindowBeforeHistoryIsUndefined()
    {
        var prices = eur(Map.of(day("2026-01-05"), d("100"), day("2026-05-20"), d("110")));
        assertEquals(Optional.empty(), prices.returnBetween(day("2025-12-31"), day("2026-05-20")));
    }

    @Test
    public void testPriceOlderThanSevenDaysIsUndefined()
    {
        var prices = eur(Map.of(day("2026-01-05"), d("100"), day("2026-03-01"), d("110")));
        assertTrue(prices.priceOn(day("2026-01-12")).isPresent());
        assertEquals(Optional.empty(), prices.priceOn(day("2026-01-13")));
        // closing price too old
        assertEquals(Optional.empty(), prices.returnBetween(day("2026-01-05"), day("2026-03-20")));
    }

    @Test
    public void testConversionUsesTheRateOfThePriceDay()
    {
        // a price on Friday with the Friday rate, although the date asked for is the Sunday
        var prices = new BenchmarkPrices(Map.of(day("2026-02-27"), d("100"), day("2026-05-20"), d("100")), "USD",
                        "EUR", Map.of(day("2026-02-26"), d("0.80"), day("2026-02-27"), d("0.90"),
                                        day("2026-03-02"), d("0.50"), day("2026-05-20"), d("0.99")));
        assertEquals(0, d("90").compareTo(prices.priceOn(day("2026-03-01")).orElseThrow()));
        assertEquals(0, d("0.1").compareTo(prices.returnBetween(day("2026-03-01"), day("2026-05-20")).orElseThrow()));
    }

    @Test
    public void testMissingRateIsUndefined()
    {
        var prices = new BenchmarkPrices(Map.of(day("2026-02-27"), d("100")), "USD", "EUR",
                        Map.of(day("2026-03-02"), d("0.9")));
        assertEquals(Optional.empty(), prices.priceOn(day("2026-02-27")));
    }

    @Test
    public void testLastPriceDate()
    {
        assertEquals(Optional.of(day("2026-05-20")),
                        eur(Map.of(day("2026-02-27"), d("1"), day("2026-05-20"), d("1"))).lastPriceDate());
        assertEquals(Optional.empty(), eur(Map.of()).lastPriceDate());
    }
}
