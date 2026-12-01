package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** The TER cache of the Strategy view (change strategy-check, spec "Fund running costs"). */
public class FundCostCacheTest
{
    @TempDir
    Path temp;

    @Test
    public void testEntriesSurviveAStoreAndLoad() throws Exception
    {
        var cache = new FundCostCache(temp);
        var day = LocalDate.of(2026, 5, 20);
        cache.store(Map.of("IE00BK5BQT80", new FundCostCache.Entry(Optional.of(new BigDecimal("0.0022")), day),
                        "LU0000000001", new FundCostCache.Entry(Optional.empty(), day)));
        var loaded = cache.load();
        assertEquals(0, new BigDecimal("0.0022").compareTo(loaded.get("IE00BK5BQT80").ter().orElseThrow()));
        // a fund without a TER is recorded as asked, so it is not asked again on every run
        assertTrue(loaded.get("LU0000000001").ter().isEmpty());
        assertEquals(day, loaded.get("LU0000000001").fetched());
    }

    @Test
    public void testEntryIsFreshFor30Days()
    {
        var entry = new FundCostCache.Entry(Optional.empty(), LocalDate.of(2026, 5, 1));
        assertTrue(entry.fresh(LocalDate.of(2026, 5, 30)));
        assertFalse(entry.fresh(LocalDate.of(2026, 5, 31)));
    }

    @Test
    public void testBrokenOrOtherVersionFileIsDeleted() throws Exception
    {
        var file = temp.resolve(FundCostCache.FILE);
        Files.writeString(file, "{\"version\":2,\"funds\":{}}");
        assertTrue(new FundCostCache(temp).load().isEmpty());
        assertFalse(Files.exists(file));
        Files.writeString(file, "not json");
        assertTrue(new FundCostCache(temp).load().isEmpty());
        assertFalse(Files.exists(file));
    }
}
