package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Optional;
import java.util.TreeMap;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.google.gson.JsonParser;

import io.portfoliolens.core.BenchmarkState;

/** Gold beside the benchmark (change lead-chart-and-gold, D2): its own cache file and its own status object. */
public class GoldStoreTest
{
    @TempDir
    Path temp;

    private static BenchmarkCache.Data data(String isin)
    {
        var prices = new TreeMap<LocalDate, BigDecimal>();
        prices.put(LocalDate.of(2026, 3, 2), new BigDecimal("100"));
        return new BenchmarkCache.Data(isin, "EUR", "EUR", prices, new TreeMap<>(), LocalDate.of(2026, 3, 2),
                        LocalDate.of(2026, 3, 2));
    }

    @Test
    public void testGoldAndBenchmarkKeepTheirOwnFiles() throws Exception
    {
        var benchmark = new BenchmarkCache(temp);
        var gold = new BenchmarkCache(temp, "gold.json");
        benchmark.store(data("IE00BK5BQT80"));
        gold.store(data(LensConfig.DEFAULT_GOLD));
        assertTrue(Files.exists(temp.resolve(BenchmarkCache.FILE)));
        assertTrue(Files.exists(temp.resolve("gold.json")));
        assertTrue(benchmark.load("IE00BK5BQT80", "EUR").isPresent());
        assertTrue(gold.load(LensConfig.DEFAULT_GOLD, "EUR").isPresent());

        // another gold ISIN drops only the gold prices
        assertTrue(gold.load("IE00B579F325", "EUR").isEmpty());
        assertFalse(Files.exists(temp.resolve("gold.json")));
        assertTrue(benchmark.load("IE00BK5BQT80", "EUR").isPresent());
    }

    @Test
    public void testStatusHasAGoldObjectWithoutTheIsin() throws Exception
    {
        var status = StatusFile.read(temp);
        status.benchmark(BenchmarkState.OK, Optional.of(LocalDate.of(2026, 3, 2)));
        status.gold(BenchmarkState.UNAVAILABLE, Optional.empty());
        status.write(temp);
        var text = Files.readString(temp.resolve(StatusFile.FILE));
        var json = JsonParser.parseString(text).getAsJsonObject();
        assertEquals("ok", json.getAsJsonObject("benchmark").get("state").getAsString());
        var gold = json.getAsJsonObject("gold");
        assertEquals("unavailable", gold.get("state").getAsString());
        assertEquals("prices unavailable", gold.get("reason").getAsString());
        assertFalse(gold.has("lastPriceDate"));
        assertFalse(text.contains(LensConfig.DEFAULT_GOLD), text);
    }
}
