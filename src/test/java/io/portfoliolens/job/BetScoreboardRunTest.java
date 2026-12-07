package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import io.portfoliolens.page.PageWriter;
import io.portfoliolens.testing.FakePpServer;
import io.portfoliolens.testing.SyntheticPerformance;
import io.portfoliolens.testing.SyntheticProviders;

/** The bet scoreboard on whole runs with invented data (change add-bet-scoreboard). */
public class BetScoreboardRunTest
{
    private static final String TOKEN = "synthetic-pp-token";
    private static final String KEY = "synthetic-provider-key";
    private static final String BENCHMARK = SyntheticProviders.ALL_WORLD_ETF;
    private static final String FILE = "/v1/files/" + FakePpServer.FILE_ID;

    @TempDir
    Path temp;

    /** The holdings answer for the benchmark fund instead of the synthetic one; null for the synthetic answer. */
    private String benchmarkHoldings;

    /** Funds the provider has no holdings for. */
    private final java.util.Set<String> withoutHoldings = new java.util.HashSet<>();

    /** One run; the requests to PP and to the providers are recorded in {@code requests}. */
    private String run(FakePpServer pp, Map<String, String> extra, List<String> requests) throws Exception
    {
        var env = new HashMap<String, String>();
        env.put(LensConfig.PP_URL, pp.baseUrl().toString());
        env.put(LensConfig.PP_TOKEN, TOKEN);
        env.put(LensConfig.EULERPOOL_API_KEY, KEY);
        env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
        env.put(LensConfig.CACHE_DIR, temp.resolve("cache").toString());
        env.put(LensConfig.OUTPUT_DIR, temp.resolve("out").toString());
        env.put(LensConfig.BENCHMARK, BENCHMARK);
        env.putAll(extra);
        var settings = LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow();
        var inner = SyntheticPerformance.withBenchmark(new SyntheticProviders(),
                        LensConfig.NO_BENCHMARK.equals(env.get(LensConfig.BENCHMARK)) ? BENCHMARK
                                        : env.get(LensConfig.BENCHMARK));
        io.portfoliolens.http.HttpGet http = (uri, headers) -> {
            synchronized (requests)
            {
                requests.add(uri.getPath() + (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery()));
            }
            if (withoutHoldings.stream().anyMatch(isin -> uri.getPath().endsWith("/etf/holdings/" + isin)))
                return SyntheticProviders.json(404, "");
            if (benchmarkHoldings != null && uri.getPath().endsWith("/etf/holdings/" + env.get(LensConfig.BENCHMARK)))
                return SyntheticProviders.json(200, benchmarkHoldings);
            return inner.get(uri, headers);
        };
        new LensRun(settings, new LensRun.Environment(http,
                        Clock.fixed(Instant.parse("2026-07-20T08:00:00Z"), ZoneOffset.UTC), () -> {
                        })).run();
        return Files.readString(temp.resolve("out").resolve(PageWriter.PAGE));
    }

    private static long holdingsOf(List<String> requests, String isin)
    {
        synchronized (requests)
        {
            return requests.stream().filter(p -> p.endsWith("/etf/holdings/" + isin)).count();
        }
    }

    private static String strategy(String page)
    {
        var start = page.indexOf("<section id=\"strategy\"");
        return page.substring(start, page.indexOf("<section id=\"review\"", start));
    }

    private static String bets(String page)
    {
        var section = strategy(page);
        var start = section.indexOf("id=\"perf-bets\"");
        assertTrue(start >= 0, section);
        var end = section.indexOf("id=\"perf-cost\"", start);
        return section.substring(start, end);
    }

    private static List<List<String>> rows(String card)
    {
        var out = new ArrayList<List<String>>();
        var tr = Pattern.compile("<tr( class=\"([a-z ]+)\")?>([\\s\\S]*?)</tr>").matcher(card);
        while (tr.find())
        {
            var cells = new ArrayList<String>();
            cells.add(tr.group(2) == null ? "" : tr.group(2));
            var td = Pattern.compile("<td[^>]*>([\\s\\S]*?)</td>").matcher(tr.group(3));
            while (td.find())
                cells.add(td.group(1).replaceAll("<details><summary>|</summary></details>", "").replaceAll("<[^>]*>", "")
                                .trim());
            if (cells.size() > 1)
                out.add(cells);
        }
        return out;
    }

    private String standard(Map<String, String> extra, List<String> requests) throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 6);
            return run(pp, extra, requests);
        }
    }

    private static String text(String card)
    {
        return card.replaceAll("<[^>]*>", " ").replace("&#39;", "'").replaceAll("\\s+", " ");
    }

    private static List<String> row(List<List<String>> rows, String name)
    {
        return rows.stream().filter(r -> r.size() > 1 && r.get(1).contains(name)).findFirst().orElseThrow();
    }

    @Test
    public void testRowsHoldCoreBetsAndTotal() throws Exception
    {
        var card = bets(standard(Map.of(), new ArrayList<>()));
        var rows = rows(card);
        // the core row first, the fund with 70% of its weight in common inside it, then the bets by excess
        assertTrue(rows.get(0).get(1).contains("Core"), rows.toString());
        assertTrue(text(card).contains("Synthetic World Equity ETF: 70% of its weight in common with the benchmark"),
                        text(card));
        assertTrue(rows.stream().anyMatch(r -> r.get(1).contains("Synthetic German Share")));
        assertTrue(rows.stream().anyMatch(r -> r.get(1).contains("Synthetic Holding 5")));
        assertEquals("total", rows.get(rows.size() - 1).get(0).trim());
        // the months a row was held throughout are too few for a verdict in the synthetic history
        assertTrue(row(rows, "Synthetic German Share").stream().anyMatch(c -> c.contains("history too short")));
    }

    @Test
    public void testSoldInstrumentIsMarked() throws Exception
    {
        var rows = rows(bets(standard(Map.of(), new ArrayList<>())));
        assertTrue(row(rows, "Synthetic Holding 6").get(1).contains("sold"));
        assertFalse(row(rows, "Synthetic German Share").get(1).contains("sold"));
    }

    @Test
    public void testLeftOutInstrumentIsNamedInTheNote() throws Exception
    {
        var card = text(bets(standard(Map.of(), new ArrayList<>())));
        assertTrue(card.contains("left out: 1 instrument for incomplete trade data"), card);
        assertTrue(card.contains("of the value in your instruments"), card);
    }

    @Test
    public void testTotalEqualsTheLeadCard() throws Exception
    {
        var page = standard(Map.of(), new ArrayList<>());
        var total = rows(bets(page)).stream().filter(r -> r.get(0).trim().equals("total")).findFirst().orElseThrow();
        var lead = Pattern.compile("Behind the benchmark by EUR ([0-9,.]+)").matcher(strategy(page));
        assertTrue(lead.find());
        assertEquals("\u2212" + lead.group(1), total.get(4));
    }

    @Test
    public void testBenchmarkCompositionIsRequestedOnceAndKept() throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 6);
            var first = new ArrayList<String>();
            run(pp, Map.of(), first);
            assertEquals(1, holdingsOf(first, BENCHMARK));
            // another run on the same cache: the composition comes from the store
            var second = new ArrayList<String>();
            var page = run(pp, Map.of(LensConfig.LIMIT_COMPANY, "30"), second);
            assertEquals(0, holdingsOf(second, BENCHMARK));
            assertTrue(text(bets(page)).contains("70% of its weight in common with the benchmark"));
        }
    }

    @Test
    public void testCoreSettingReplacesTheOverlapMeasure() throws Exception
    {
        var card = text(bets(standard(Map.of(LensConfig.CORE, "XX0000000002"), new ArrayList<>())));
        assertFalse(card.contains("in common with the benchmark"), card);
        assertTrue(card.contains("Core"), card);
    }

    @Test
    public void testMissingBenchmarkCompositionIsNamed() throws Exception
    {
        // the benchmark ISIN has no holdings at the provider: every fund counts as a bet and the card says so
        var card = text(bets(standard(Map.of(LensConfig.BENCHMARK, "XX0000000010"), new ArrayList<>())));
        assertTrue(card.contains("holdings were not available"), card);
        assertTrue(card.contains("LENS_CORE"), card);
    }

    @Test
    public void testOneInstrumentReadPerIntervalAndGetOnly() throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 6);
            var requests = new ArrayList<String>();
            run(pp, Map.of(), requests);
            var reads = requests.stream().filter(p -> p.contains("/performance/instruments")
                            && p.contains("metrics=valuation,timeWeighted")).toList();
            assertFalse(reads.isEmpty());
            // one GET per interval: no interval is read twice
            assertEquals(reads.size(), reads.stream().distinct().count());
            assertTrue(pp.requests().stream().allMatch(r -> r.method().equals("GET")));
        }
    }

    @Test
    public void testNoBenchmarkNoCardAndNoReads() throws Exception
    {
        var requests = new ArrayList<String>();
        var page = standard(Map.of(LensConfig.BENCHMARK, LensConfig.NO_BENCHMARK), requests);
        assertFalse(page.contains("id=\"perf-bets\""));
        assertTrue(requests.stream().noneMatch(p -> p.contains("metrics=valuation,timeWeighted")));
    }

    @Test
    public void testCardTextHasNoRecommendationWords() throws Exception
    {
        var card = text(bets(standard(Map.of(), new ArrayList<>()))).toLowerCase();
        for (var word : List.of("buy", "sell", "reduce", "increase", "rebalance", "should", "consider", "avoid",
                        "recommend", "advice", "switch", "invest", "good", "bad", "poor", "best", "worst", "weak",
                        "strong"))
            assertFalse(Pattern.compile("\\b" + word + "\\b").matcher(card).find(), word);
        assertFalse(card.contains("\u2014"));
    }

    @Test
    public void testCompaniesOnlyTheBenchmarkHoldsCauseNoRequests() throws Exception
    {
        // the benchmark fund holds a company the portfolio holds and two that only it holds
        var fund = "XX0000000010";
        benchmarkHoldings = "[" + SyntheticProviders.row(fund, "US0378331005", "Apple", "40") + ","
                        + SyntheticProviders.row(fund, "XX0000000028", "Onlybenchmarka", "30") + ","
                        + SyntheticProviders.row(fund, "XX0000000036", "Onlybenchmarkb", "30") + "]";
        var requests = new ArrayList<String>();
        var card = text(bets(standard(Map.of(LensConfig.BENCHMARK, fund), requests)));
        // the one request of the scoreboard: the benchmark's composition
        assertEquals(1, holdingsOf(requests, fund));
        assertTrue(card.contains("in common with the benchmark"), card);
        // no profile, classification, revenue or register request names a company only the benchmark holds
        synchronized (requests)
        {
            for (var request : requests)
                assertFalse(request.contains("XX0000000028") || request.contains("XX0000000036")
                                || request.toLowerCase().contains("onlybenchmark"), request);
        }
    }

    @Test
    public void testFundWithoutCompositionIsNotComparedAndShowsNoOverlap() throws Exception
    {
        withoutHoldings.add(SyntheticProviders.WORLD_ETF);
        var page = standard(Map.of(), new ArrayList<>());
        var card = text(bets(page));
        assertTrue(card.contains("One fund could not be compared with the benchmark's holdings"), card);
        assertFalse(Pattern.compile("[0-9]+% of its weight in common").matcher(card).find(), card);
        // it counts as a bet, not as core
        var rows = rows(bets(page));
        assertFalse(rows.get(0).get(1).contains("World Equity"), rows.toString());
        assertTrue(rows.stream().anyMatch(r -> r.get(1).contains("Synthetic World Equity ETF")));
    }
}
