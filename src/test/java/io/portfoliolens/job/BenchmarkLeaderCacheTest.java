package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import io.portfoliolens.core.RiskBudget;

/** The kept answer of the benchmark's composition (change risk-budget, design D4), on invented values. */
public class BenchmarkLeaderCacheTest
{
    private static final String ISIN = "IE00BK5BQT80";
    private static final LocalDate DAY = LocalDate.of(2026, 7, 20);

    @TempDir
    Path temp;

    @Test
    public void testKeptAnswerAndFreshness() throws Exception
    {
        var cache = new BenchmarkLeaderCache(temp);
        assertTrue(cache.load().isEmpty());
        cache.store(new BenchmarkLeaderCache.Entry(ISIN, Optional.of(new RiskBudget.Company("Company A",
                        new BigDecimal("0.048"))), DAY));
        var entry = cache.load().orElseThrow();
        assertEquals("Company A", entry.leader().orElseThrow().name());
        assertEquals(0, new BigDecimal("0.048").compareTo(entry.leader().orElseThrow().share()));
        // spec "Kept answer": 12 days later it is still fresh, after 30 days it is asked again
        assertTrue(entry.fresh(ISIN, DAY.plusDays(12)));
        assertFalse(entry.fresh(ISIN, DAY.plusDays(30)));
        // another benchmark is asked again at once
        assertFalse(entry.fresh("IE00B4L5Y983", DAY));
    }

    @Test
    public void testNoUsableCompositionIsKept() throws Exception
    {
        // spec "No usable composition": the answer without a constituent is kept as well
        var cache = new BenchmarkLeaderCache(temp);
        cache.store(new BenchmarkLeaderCache.Entry(ISIN, Optional.empty(), DAY));
        var entry = cache.load().orElseThrow();
        assertTrue(entry.leader().isEmpty());
        assertTrue(entry.fresh(ISIN, DAY.plusDays(1)));
    }

    @Test
    public void testBrokenOrOtherVersionIsDeleted() throws Exception
    {
        var file = temp.resolve(BenchmarkLeaderCache.FILE);
        Files.writeString(file, "{\"version\":99}");
        assertTrue(new BenchmarkLeaderCache(temp).load().isEmpty());
        assertFalse(Files.exists(file));
        Files.writeString(file, "not json");
        assertTrue(new BenchmarkLeaderCache(temp).load().isEmpty());
        assertFalse(Files.exists(file));
    }
}
