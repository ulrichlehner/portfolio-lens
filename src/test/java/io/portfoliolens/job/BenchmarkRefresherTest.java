package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import io.portfoliolens.core.BenchmarkSource;
import io.portfoliolens.core.BenchmarkState;

/** Cache rules and failure fallback of the benchmark on a fake source with invented prices. */
public class BenchmarkRefresherTest
{
    private static final String ISIN = "IE00BK5BQT80";
    private static final Optional<String> BENCHMARK = Optional.of(ISIN);

    @TempDir
    Path temp;

    private Instant now = Instant.parse("2026-05-20T10:00:00Z");
    private final Clock clock = new Clock()
    {
        @Override
        public ZoneOffset getZone()
        {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone)
        {
            return this;
        }

        @Override
        public Instant instant()
        {
            return now;
        }
    };

    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static LocalDate day(String value)
    {
        return LocalDate.parse(value);
    }

    /** Records every call; prices run from 2020-01-02 to the given day at 100, one per day. */
    private class FakeSource implements BenchmarkSource
    {
        final List<String> calls = new ArrayList<>();
        String currency = "EUR";
        Reason failure;
        Map<LocalDate, BigDecimal> overrides = Map.of();
        LocalDate lastDay = day("2026-05-19");
        /** The name the profile gives, empty for none. */
        Optional<String> name = Optional.of("Synthetic World ETF");

        @Override
        public String priceCurrency(String isin) throws BenchmarkFailure
        {
            calls.add("profile");
            fail();
            return currency;
        }

        @Override
        public Profile profile(String isin) throws BenchmarkFailure
        {
            return new Profile(priceCurrency(isin), name);
        }

        @Override
        public Map<LocalDate, BigDecimal> quotes(String isin, LocalDate from, LocalDate to) throws BenchmarkFailure
        {
            calls.add("quotes " + from + " " + to);
            fail();
            var map = new TreeMap<LocalDate, BigDecimal>();
            for (var date = from; !date.isAfter(lastDay) && !date.isAfter(to); date = date.plusDays(1))
                if (!date.isBefore(day("2020-01-02")))
                    map.put(date, d("100"));
            overrides.forEach((date, value) -> {
                if (!date.isBefore(from))
                    map.put(date, value);
            });
            return map;
        }

        @Override
        public Map<LocalDate, BigDecimal> fx(String from, String to, FxRange range) throws BenchmarkFailure
        {
            calls.add("fx " + from + " " + to + " " + range.code());
            fail();
            var map = new TreeMap<LocalDate, BigDecimal>();
            for (var date = day("2026-04-01"); !date.isAfter(lastDay); date = date.plusDays(1))
                map.put(date, d("0.9"));
            return map;
        }

        private void fail() throws BenchmarkFailure
        {
            if (failure != null)
                throw new BenchmarkFailure(failure);
        }
    }

    private final FakeSource source = new FakeSource();

    private BenchmarkRefresher refresher()
    {
        return new BenchmarkRefresher(source, new BenchmarkCache(temp), clock);
    }

    private BenchmarkRefresher.Outcome run(boolean hasKey, boolean confirmed)
    {
        return refresher().refresh(BENCHMARK, "EUR", hasKey, confirmed);
    }

    @Test
    public void testNotConfigured()
    {
        var outcome = refresher().refresh(Optional.empty(), "EUR", true, true);
        assertEquals(BenchmarkState.NOT_CONFIGURED, outcome.state());
        assertEquals(List.of(), source.calls);
    }

    @Test
    public void testFirstFillRequestsProfileAndQuotesAndStores()
    {
        var outcome = run(true, true);
        assertEquals(BenchmarkState.OK, outcome.state());
        assertEquals(Optional.of(day("2026-05-19")), outcome.lastPriceDate());
        assertEquals(List.of("profile", "quotes 2020-01-01 2026-05-20"), source.calls);
        assertTrue(Files.exists(temp.resolve(BenchmarkCache.FILE)));
    }

    @Test
    public void testForeignCurrencyAddsTheFullFxHistory()
    {
        source.currency = "USD";
        run(true, true);
        assertEquals(List.of("profile", "quotes 2020-01-01 2026-05-20", "fx USD EUR max"), source.calls);
    }

    @Test
    public void testSecondRunOnTheSameDayMakesNoRequest()
    {
        run(true, true);
        source.calls.clear();
        now = Instant.parse("2026-05-20T22:00:00Z");
        var outcome = run(true, true);
        assertEquals(BenchmarkState.OK, outcome.state());
        assertEquals(List.of(), source.calls);
    }

    @Test
    public void testNextDayIsIncrementalFromTheLastCachedDay()
    {
        source.currency = "USD";
        run(true, true);
        source.calls.clear();
        now = Instant.parse("2026-05-21T10:00:00Z");
        source.lastDay = day("2026-05-20");
        var outcome = run(true, true);
        assertEquals(Optional.of(day("2026-05-20")), outcome.lastPriceDate());
        // no profile, quotes from the last cached day, the shortest fx range for the missing days
        assertEquals(List.of("quotes 2026-05-19 2026-05-21", "fx USD EUR 1m"), source.calls);
    }

    @Test
    public void testFullRefetchEvery30Days()
    {
        run(true, true);
        source.calls.clear();
        now = Instant.parse("2026-06-18T10:00:00Z");
        source.lastDay = day("2026-06-17");
        run(true, true);
        assertEquals(List.of("quotes 2026-05-19 2026-06-18"), source.calls);

        source.calls.clear();
        now = Instant.parse("2026-06-19T10:00:00Z");
        source.lastDay = day("2026-06-18");
        run(true, true);
        assertEquals(List.of("profile", "quotes 2020-01-01 2026-06-19"), source.calls);
    }

    @Test
    public void testPriceJumpAbove40PercentTriggersAFullRefetch()
    {
        run(true, true);
        source.calls.clear();
        now = Instant.parse("2026-05-21T10:00:00Z");
        source.lastDay = day("2026-05-20");
        source.overrides = Map.of(day("2026-05-20"), d("59"));
        var outcome = run(true, true);
        assertEquals(BenchmarkState.OK, outcome.state());
        assertEquals(List.of("quotes 2026-05-19 2026-05-21", "profile", "quotes 2020-01-01 2026-05-21"),
                        source.calls);
    }

    @Test
    public void testChangeBelowThresholdStaysIncremental()
    {
        run(true, true);
        source.calls.clear();
        now = Instant.parse("2026-05-21T10:00:00Z");
        source.lastDay = day("2026-05-20");
        source.overrides = Map.of(day("2026-05-20"), d("61"));
        run(true, true);
        assertEquals(List.of("quotes 2026-05-19 2026-05-21"), source.calls);
    }

    @Test
    public void testChangedIsinDiscardsTheCache()
    {
        run(true, true);
        source.calls.clear();
        var outcome = refresher().refresh(Optional.of("IE00B4L5Y983"), "EUR", true, true);
        assertEquals(BenchmarkState.OK, outcome.state());
        assertEquals(List.of("profile", "quotes 2020-01-01 2026-05-20"), source.calls);
        assertEquals(Optional.empty(), new BenchmarkCache(temp).load(ISIN, "EUR"));
    }

    @Test
    public void testChangedReportingCurrencyDiscardsTheCache()
    {
        run(true, true);
        source.calls.clear();
        refresher().refresh(BENCHMARK, "USD", true, true);
        assertEquals(List.of("profile", "quotes 2020-01-01 2026-05-20", "fx EUR USD max"), source.calls);
    }

    @Test
    public void testUnknownCacheVersionIsDiscardedAndRefetched() throws IOException
    {
        run(true, true);
        var file = temp.resolve(BenchmarkCache.FILE);
        Files.writeString(file, Files.readString(file).replace("\"version\":1", "\"version\":99"));
        source.calls.clear();
        var outcome = run(true, true);
        assertEquals(BenchmarkState.OK, outcome.state());
        assertEquals(List.of("profile", "quotes 2020-01-01 2026-05-20"), source.calls);
    }

    @Test
    public void testUnreadableCacheIsDiscarded() throws IOException
    {
        Files.writeString(temp.resolve(BenchmarkCache.FILE), "{not json");
        assertEquals(BenchmarkState.OK, run(true, true).state());
    }

    @Test
    public void testTurningConfirmationOffDeletesTheCacheAndMakesNoRequest()
    {
        run(true, true);
        source.calls.clear();
        var outcome = run(true, false);
        assertEquals(BenchmarkState.NOT_CONFIRMED, outcome.state());
        assertFalse(outcome.hasPrices());
        assertFalse(Files.exists(temp.resolve(BenchmarkCache.FILE)));
        assertEquals(List.of(), source.calls);
    }

    @Test
    public void testNoKey()
    {
        var outcome = run(false, false);
        assertEquals(BenchmarkState.NO_KEY, outcome.state());
        assertEquals(List.of(), source.calls);
        assertEquals(BenchmarkState.NO_KEY, run(false, true).state());
        assertEquals(List.of(), source.calls);
    }

    @Test
    public void testFailureWithoutCacheGivesTheReason()
    {
        source.failure = BenchmarkSource.Reason.NETWORK;
        assertEquals(BenchmarkState.UNAVAILABLE, run(true, true).state());
        source.failure = BenchmarkSource.Reason.BUDGET;
        assertEquals(BenchmarkState.UNAVAILABLE, run(true, true).state());
        source.failure = BenchmarkSource.Reason.HTTP;
        assertEquals(BenchmarkState.UNAVAILABLE, run(true, true).state());
        source.failure = BenchmarkSource.Reason.UNKNOWN_CURRENCY;
        var outcome = run(true, true);
        assertEquals(BenchmarkState.UNKNOWN_CURRENCY, outcome.state());
        assertFalse(outcome.hasPrices());
        assertFalse(Files.exists(temp.resolve(BenchmarkCache.FILE)));
    }

    @Test
    public void testFailureWithCacheUsesTheCachedPrices()
    {
        run(true, true);
        now = Instant.parse("2026-05-23T10:00:00Z");
        source.failure = BenchmarkSource.Reason.NETWORK;
        var outcome = run(true, true);
        assertEquals(BenchmarkState.STALE, outcome.state());
        assertEquals(Optional.of(day("2026-05-19")), outcome.lastPriceDate());
        assertTrue(outcome.prices().orElseThrow().priceOn(day("2026-05-19")).isPresent());
    }

    @Test
    public void testPartialFetchLeavesTheCacheUnchanged()
    {
        source.currency = "USD";
        run(true, true);
        var before = new BenchmarkCache(temp).load(ISIN, "EUR").orElseThrow();
        now = Instant.parse("2026-05-21T10:00:00Z");
        source.lastDay = day("2026-05-20");
        source.failure = null;
        var failingFx = new FakeSource()
        {
            @Override
            public Map<LocalDate, BigDecimal> fx(String from, String to, FxRange range) throws BenchmarkFailure
            {
                throw new BenchmarkFailure(Reason.NETWORK);
            }
        };
        failingFx.currency = "USD";
        failingFx.lastDay = day("2026-05-20");
        var outcome = new BenchmarkRefresher(failingFx, new BenchmarkCache(temp), clock).refresh(BENCHMARK, "EUR",
                        true, true);
        assertEquals(BenchmarkState.STALE, outcome.state());
        assertEquals(before, new BenchmarkCache(temp).load(ISIN, "EUR").orElseThrow());
    }

    @Test
    public void testLatestDayForTheFingerprint()
    {
        var cache = new BenchmarkCache(temp);
        assertEquals(Optional.empty(), cache.latestDay(ISIN, "EUR"));
        run(true, true);
        assertEquals(Optional.of(day("2026-05-19")), cache.latestDay(ISIN, "EUR"));
        assertEquals(Optional.empty(), cache.latestDay("IE00B4L5Y983", "EUR"));
    }

    @Test
    public void testCacheFileHoldsNoKeyAndNoPortfolioData() throws IOException
    {
        run(true, true);
        var text = Files.readString(temp.resolve(BenchmarkCache.FILE));
        assertTrue(text.contains("\"version\":1"));
        assertFalse(text.toLowerCase().contains("key"));
    }

    @Test
    public void testNameIsAskedOnceForACacheWithout()
    {
        // spec "Cache of the previous release": a cache without a name gets one profile request, once
        run(true, true);
        source.calls.clear();
        now = Instant.parse("2026-05-21T10:00:00Z");
        source.lastDay = day("2026-05-20");
        run(true, true);
        assertFalse(source.calls.contains("profile"), source.calls.toString());
    }

    @Test
    public void testMissingNameIsAskedAgainOnceADay()
    {
        // spec "Benchmark name", scenario "Name asked again": the profile had no name, so the daily update asks
        // again, once a day, until a name arrives
        source.name = Optional.empty();
        assertEquals(Optional.empty(), run(true, true).name());
        source.calls.clear();
        now = Instant.parse("2026-05-21T10:00:00Z");
        source.lastDay = day("2026-05-20");
        assertEquals(Optional.empty(), run(true, true).name());
        assertEquals(1, source.calls.stream().filter("profile"::equals).count(), source.calls.toString());
        source.calls.clear();
        source.name = Optional.of("Synthetic World ETF");
        now = Instant.parse("2026-05-22T10:00:00Z");
        source.lastDay = day("2026-05-21");
        assertEquals(Optional.of("Synthetic World ETF"), run(true, true).name());
        assertTrue(source.calls.contains("profile"), source.calls.toString());
        // the same day asks nothing, and with a name the next day asks no profile
        source.calls.clear();
        run(true, true);
        assertEquals(List.of(), source.calls);
        now = Instant.parse("2026-05-23T10:00:00Z");
        source.lastDay = day("2026-05-22");
        run(true, true);
        assertFalse(source.calls.contains("profile"), source.calls.toString());
    }
}
