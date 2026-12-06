package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.logging.Handler;
import java.util.logging.Level;
import java.util.logging.LogRecord;
import java.util.logging.Logger;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import io.portfoliolens.testing.FakePpServer;
import io.portfoliolens.testing.Fixtures;
import io.portfoliolens.testing.SyntheticProviders;

/** Performance and benchmark in whole runs: read only on recalculation, isolated failures, status and log. */
public class PerformanceRunTest
{
    private static final String TOKEN = "synthetic-pp-token";
    private static final String KEY = "synthetic-provider-key";
    private static final String BENCHMARK_ISIN = SyntheticProviders.ALL_WORLD_ETF;
    private static final String FILE = "/v1/files/" + FakePpServer.FILE_ID;

    private static final String PERFORMANCE = """
                    {"openingDate":"2025-12-31","closingDate":"2026-07-20","reportingCurrency":"EUR",
                     "costMethod":"fifo","ttwror":0.0537,"irr":null,
                     "breakdown":{"openingValue":{"value":1000,"currency":"EUR"},
                       "unrealizedCapitalGains":{"value":40,"currency":"EUR"},
                       "realizedCapitalGains":{"value":10,"currency":"EUR"},
                       "income":{"value":5,"currency":"EUR"},"fees":{"value":-2,"currency":"EUR"},
                       "taxes":{"value":-3,"currency":"EUR"},"currencyGains":{"value":1,"currency":"EUR"},
                       "netDeposits":{"value":100,"currency":"EUR"},
                       "closingValue":{"value":1151.77,"currency":"EUR"}}}""";

    private static final String INSTRUMENTS = """
                    {"openingDate":"2025-12-31","closingDate":"2026-07-20","reportingCurrency":"EUR",
                     "items":[
                      {"uuid":"00000000-0000-4000-8000-000000000001","name":"Zebra Holding One","currencyCode":"EUR",
                       "valuation":{"shares":2.5,"openingValue":{"value":100,"currency":"EUR"},
                         "closingValue":{"value":120,"currency":"EUR"},"periodCostBasis":{"value":90,"currency":"EUR"}},
                       "gains":{"realizedCapitalGains":{"value":1,"currency":"EUR"},
                         "realizedCurrencyComponent":{"value":0.5,"currency":"EUR"},
                         "unrealizedCapitalGains":{"value":30,"currency":"EUR"},
                         "unrealizedCurrencyComponent":{"value":2,"currency":"EUR"}},
                       "income":{"dividends":{"value":4,"currency":"EUR"},"dividendCount":2},
                       "expenses":{"fees":{"value":1,"currency":"EUR"},"taxes":{"value":2,"currency":"EUR"}},
                       "moneyWeighted":{"irr":null},
                       "timeWeighted":{"ttwror":0.2,"ttwrorAnnualized":null},
                       "risk":{"volatility":0.1,"semiVolatility":null,"maxDrawdown":0.05,"longestDrawdownDays":12}},
                      {"uuid":"00000000-0000-4000-8000-000000000002","name":"Yak Holding Two","currencyCode":"EUR"}]}""";

    private static final String TRADES = """
                    {"reportingCurrency":"EUR","valuationDate":"2026-07-20","grouping":"per-lot","warnings":[
                      {"instrument":{"uuid":"u-9","name":"Quokka Warned","currencyCode":null},"code":"c","message":"x"}],
                     "items":[
                      {"status":"open","direction":"long",
                       "instrument":{"uuid":"00000000-0000-4000-8000-000000000001","name":"Zebra Holding One","currencyCode":"EUR"},
                       "start":"2024-03-04T00:00:00","end":null,"shares":10,
                       "entryValue":{"value":1000,"currency":"EUR"},"exitValue":{"value":1300,"currency":"EUR"},
                       "profitLoss":{"value":300,"currency":"EUR"},"holdingPeriodDays":624,"irr":0.1,"return":0.3}]}""";

    private static final String NO_TRADES = """
                    {"reportingCurrency":"EUR","valuationDate":"2026-07-20","grouping":"per-lot","warnings":[],"items":[]}""";

    @TempDir
    Path temp;

    private FakePpServer pp;
    private final SyntheticProviders http = new SyntheticProviders();
    private Instant now = Instant.parse("2026-07-20T08:00:00Z");
    private final List<String> log = new ArrayList<>();
    private final Handler handler = new Handler()
    {
        @Override
        public void publish(LogRecord record)
        {
            synchronized (log)
            {
                log.add(record.getLevel() + " " + record.getMessage());
            }
        }

        @Override
        public void flush()
        {
        }

        @Override
        public void close()
        {
        }
    };

    // Held here: the logger manager keeps loggers only weakly, so without this reference the
    // logger and the handler of the test can be garbage collected during a test.
    private static final Logger LENS_LOGGER = Logger.getLogger("io.portfoliolens");

    @BeforeEach
    public void setUp() throws IOException
    {
        pp = new FakePpServer(TOKEN).serveStandard();
        servePerformance(TRADES);
        LENS_LOGGER.addHandler(handler);
        LENS_LOGGER.setLevel(Level.INFO);
    }

    @AfterEach
    public void tearDown()
    {
        LENS_LOGGER.removeHandler(handler);
        pp.close();
    }

    private void servePerformance(String trades)
    {
        pp.answerPath(FILE + "/trades", 200, trades).answerPath(FILE + "/performance", 200, PERFORMANCE)
                        .answerPath(FILE + "/performance/instruments", 200, INSTRUMENTS);
    }

    private Map<String, String> env(String benchmark)
    {
        var env = new HashMap<String, String>();
        env.put(LensConfig.PP_URL, pp.baseUrl().toString());
        env.put(LensConfig.PP_TOKEN, TOKEN);
        env.put(LensConfig.CACHE_DIR, temp.resolve("cache").toString());
        env.put(LensConfig.OUTPUT_DIR, temp.resolve("out").toString());
        env.put(LensConfig.EULERPOOL_API_KEY, KEY);
        env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
        // without an ISIN the benchmark is turned off, so these runs make no benchmark request
        env.put(LensConfig.BENCHMARK, benchmark != null ? benchmark : LensConfig.NO_BENCHMARK);
        return env;
    }

    private LensRun.Result run(Map<String, String> env) throws LensRun.Failure
    {
        var settings = LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow();
        return new LensRun(settings, new LensRun.Environment(http, Clock.fixed(now, ZoneOffset.UTC), () -> {
        })).run();
    }

    private String statusText() throws IOException
    {
        return Files.readString(temp.resolve("out/status.json"));
    }

    private long ppRequests(String suffix)
    {
        return pp.requests().stream().filter(r -> r.path().split("\\?")[0].endsWith(suffix)).count();
    }

    private List<String> logLines()
    {
        synchronized (log)
        {
            return List.copyOf(log);
        }
    }

    @Test
    public void testRecalculatingRunReadsEachPeriodOnceAndReportsInStatusAndLog() throws Exception
    {
        assertEquals(LensRun.Result.WRITTEN, run(env(BENCHMARK_ISIN)));

        // the first trade is in 2024: year to date, 1 year, 2 years and since first trade, but not 3, 5 or 10 years
        assertEquals(1, ppRequests("/trades"));
        // the benchmark is unavailable, so no yearly requests for the Strategy view
        assertEquals(4, ppRequests("/performance"));
        assertEquals(4, ppRequests("/performance/instruments"));
        assertTrue(Files.isDirectory(temp.resolve("cache/benchmark")));

        var status = com.google.gson.JsonParser.parseString(statusText()).getAsJsonObject();
        var performance = status.getAsJsonObject("performance");
        assertEquals("ok", performance.get("state").getAsString());
        assertEquals("[\"ytd\",\"1y\",\"2y\",\"max\"]", performance.getAsJsonArray("periods").toString());
        assertEquals(1, performance.get("tradeWarnings").getAsInt());
        var benchmark = status.getAsJsonObject("benchmark");
        assertEquals("unavailable", benchmark.get("state").getAsString());
        assertTrue(benchmark.has("reason"));
        // gold has no prices either and does not stop the run (change lead-chart-and-gold)
        assertEquals("unavailable", status.getAsJsonObject("gold").get("state").getAsString());
        assertTrue(Files.isDirectory(temp.resolve("cache/gold")));
        assertEquals("written", status.get("result").getAsString());

        var lines = logLines().stream().filter(l -> l.contains("performance:")).toList();
        assertEquals(List.of("INFO performance: 4 periods evaluated, 2 instruments, 1 trade warnings, benchmark unavailable"),
                        lines);
    }

    @Test
    public void testStatusAndLogHoldNoAmountsReturnsNamesOrIsin() throws Exception
    {
        run(env(BENCHMARK_ISIN));
        var text = statusText() + String.join("\n", logLines());
        for (var secret : List.of(BENCHMARK_ISIN, "Zebra", "Yak", "Quokka", "1151", "0.0537", "0.2", "1000", "KEY",
                        KEY, TOKEN))
            if (!secret.equals("KEY"))
                assertFalse(text.contains(secret), secret);
    }

    @Test
    public void testSignalsAddNoRequestsToPpOrProvider() throws Exception
    {
        assertEquals(LensRun.Result.WRITTEN, run(env(null)));

        // the requests that performance and look-through need; the signal evaluation adds none
        var known = List.of("/v1/version", "/v1/files", "/holdings", "/instruments", "/trades", "/performance",
                        "/performance/instruments");
        var ppPaths = pp.requests().stream().map(r -> r.path().split("\\?")[0]).toList();
        assertTrue(ppPaths.stream().allMatch(path -> known.stream().anyMatch(path::endsWith)), ppPaths.toString());
        assertEquals(1, ppRequests("/trades"));
        // no benchmark, so no yearly requests for the Strategy view
        assertEquals(4, ppRequests("/performance"));
        assertEquals(4, ppRequests("/performance/instruments"));
        assertTrue(pp.requests().stream().allMatch(r -> r.method().equals("GET")));
        assertTrue(http.requests().stream().map(r -> r.uri().getHost())
                        .allMatch(host -> host.equals("api.eulerpool.com") || host.equals("api.gleif.org")));
        // no benchmark is configured, so no price request at all
        assertTrue(http.requests().stream().noneMatch(r -> r.uri().getPath().contains("price")),
                        http.requests().toString());
    }

    @Test
    public void testStatusHasSignalsPerKindAndSkippedRunKeepsThem() throws Exception
    {
        run(env(null));

        var signals = com.google.gson.JsonParser.parseString(statusText()).getAsJsonObject()
                        .getAsJsonObject("signals");
        assertEquals("ok", signals.get("state").getAsString());
        var kinds = signals.getAsJsonObject("kinds");
        assertEquals(8, kinds.size());
        var benchmark = kinds.getAsJsonObject("behind-benchmark");
        assertFalse(benchmark.get("evaluated").getAsBoolean());
        assertEquals("no-benchmark", benchmark.get("reason").getAsString());
        assertEquals(0, benchmark.get("count").getAsInt());
        var small = kinds.getAsJsonObject("small-position");
        assertTrue(small.get("evaluated").getAsBoolean());
        assertFalse(small.has("reason"));
        assertTrue(small.has("count"));
        var before = signals.toString();

        var text = statusText() + String.join("\n", logLines());
        for (var secret : List.of("Zebra", "Yak", "Quokka", "00000000-0000", "1151", "0.0537", "1000"))
            assertFalse(text.contains(secret), secret);
        var lines = logLines().stream().filter(l -> l.contains("signals:")).toList();
        assertEquals(1, lines.size(), lines.toString());
        assertTrue(lines.get(0).startsWith("INFO signals: behind-benchmark 0 "), lines.get(0));
        assertTrue(lines.get(0).endsWith(" kinds not evaluated"), lines.get(0));

        now = now.plus(Duration.ofMinutes(5));
        assertEquals(LensRun.Result.SKIPPED, run(env(null)));
        assertEquals(before, com.google.gson.JsonParser.parseString(statusText()).getAsJsonObject()
                        .getAsJsonObject("signals").toString());
    }

    @Test
    public void testFailedPerformanceStillListsAllKindsAsNotEvaluated() throws Exception
    {
        pp.answerPath(FILE + "/performance", 500, "{}");

        run(env(null));

        var kinds = com.google.gson.JsonParser.parseString(statusText()).getAsJsonObject().getAsJsonObject("signals")
                        .getAsJsonObject("kinds");
        assertEquals(8, kinds.size());
        assertEquals("no-trades", kinds.getAsJsonObject("lot-at-loss").get("reason").getAsString());
    }

    @Test
    public void testSkippedRunSendsNoPerformanceOrTradeRequest() throws Exception
    {
        run(env(null));
        var performance = ppRequests("/performance");
        var instruments = ppRequests("/performance/instruments");
        var trades = ppRequests("/trades");
        assertTrue(performance > 0 && trades > 0);
        now = now.plus(Duration.ofMinutes(5));

        assertEquals(LensRun.Result.SKIPPED, run(env(null)));
        assertEquals(performance, ppRequests("/performance"));
        assertEquals(instruments, ppRequests("/performance/instruments"));
        assertEquals(trades, ppRequests("/trades"));
    }

    @Test
    public void testFailingPerformanceEndpointStillWritesThePage() throws Exception
    {
        pp.answerPath(FILE + "/performance", 500, "{}");

        assertEquals(LensRun.Result.WRITTEN, run(env(null)));

        assertTrue(Files.exists(temp.resolve("out/index.html")));
        var status = com.google.gson.JsonParser.parseString(statusText()).getAsJsonObject();
        assertEquals("written", status.get("result").getAsString());
        var performance = status.getAsJsonObject("performance");
        assertEquals("failed", performance.get("state").getAsString());
        assertTrue(performance.get("reason").getAsString().contains("http-error"));
        assertEquals(0, performance.getAsJsonArray("periods").size());
        assertEquals("not-configured", status.getAsJsonObject("benchmark").get("state").getAsString());
        // without a benchmark no gold prices are requested
        assertEquals("not-configured", status.getAsJsonObject("gold").get("state").getAsString());
    }

    @Test
    public void testUnauthorizedPerformanceKeepsTheExitStatus() throws Exception
    {
        pp.answerPath(FILE + "/performance", 401, Fixtures.read("pp/problem-401.json"));

        var failure = assertThrows(LensRun.Failure.class, () -> run(env(null)));

        assertEquals(ExitStatus.UNAVAILABLE, failure.exitStatus());
        assertEquals("failed", com.google.gson.JsonParser.parseString(statusText()).getAsJsonObject().get("result")
                        .getAsString());
    }

    @Test
    public void testFileWithoutTradesHasNoPeriods() throws Exception
    {
        servePerformance(NO_TRADES);

        assertEquals(LensRun.Result.WRITTEN, run(env(null)));

        assertEquals(0, ppRequests("/performance"));
        var performance = com.google.gson.JsonParser.parseString(statusText()).getAsJsonObject()
                        .getAsJsonObject("performance");
        assertEquals("no-trades", performance.get("state").getAsString());
        assertEquals(0, performance.getAsJsonArray("periods").size());
    }

    private int check(Map<String, String> env, ByteArrayOutputStream out)
    {
        return Main.run(new String[] { "check" }, env, temp, new PrintStream(out, true, StandardCharsets.UTF_8),
                        new LensRun.Environment(http, Clock.fixed(now, ZoneOffset.UTC), () -> {
                        }));
    }

    @Test
    public void testCheckWithBenchmarkButWithoutKeyNamesBothNeeds()
    {
        var env = env("IE00B4L5Y983");
        env.remove(LensConfig.EULERPOOL_API_KEY);
        env.remove(LensConfig.LOCAL_STORAGE_CONFIRMED);
        var out = new ByteArrayOutputStream();

        assertEquals(ExitStatus.OK, check(env, out));

        var text = out.toString(StandardCharsets.UTF_8);
        assertTrue(text.contains("Benchmark: configured, ISIN well-formed"), text);
        assertTrue(text.contains("needs a provider key and " + LensConfig.LOCAL_STORAGE_CONFIRMED), text);
        assertFalse(text.contains("IE00B4L5Y983"), text);
        assertTrue(http.requests().isEmpty(), "check makes no provider request");
    }

    @Test
    public void testCheckReportsNoBenchmark()
    {
        var out = new ByteArrayOutputStream();
        var env = env(null);
        env.put(LensConfig.LIMIT_TRACKING_ERROR, "5");
        assertEquals(ExitStatus.OK, check(env, out));
        assertTrue(out.toString(StandardCharsets.UTF_8).contains("Benchmark: turned off with LENS_BENCHMARK=none"));
        assertTrue(out.toString(StandardCharsets.UTF_8).contains("Risk limits: drawdown not set (LENS_LIMIT_DRAWDOWN), "
                        + "tracking error 5%, company not set (LENS_LIMIT_COMPANY)"));
    }

    @Test
    public void testCheckReportsTheDefaultBenchmark()
    {
        var env = env(null);
        env.remove(LensConfig.BENCHMARK);
        var out = new ByteArrayOutputStream();
        assertEquals(ExitStatus.OK, check(env, out));
        assertTrue(out.toString(StandardCharsets.UTF_8).contains("Benchmark: default " + LensConfig.DEFAULT_BENCHMARK));
        // the tax rate's source, without values (spec "Tax rate setting")
        assertTrue(out.toString(StandardCharsets.UTF_8).contains("Tax rate: inferred from the bookings"));
        // change risk-budget, spec "Check command": the limits that are set and those that are not
        assertTrue(out.toString(StandardCharsets.UTF_8).contains("Risk limits: drawdown not set (LENS_LIMIT_DRAWDOWN), "
                        + "tracking error not set (LENS_LIMIT_TRACKING_ERROR), company not set (LENS_LIMIT_COMPANY)"));
        assertTrue(http.requests().isEmpty(), "check makes no provider request");
    }

    @Test
    public void testCheckRejectsMalformedIsinByName()
    {
        var out = new ByteArrayOutputStream();
        assertEquals(ExitStatus.CONFIG, check(env("IE00BK5BQT8" + "1"), out));
        assertTrue(logLines().stream().anyMatch(l -> l.contains(LensConfig.BENCHMARK) && l.contains("ISIN")),
                        logLines().toString());
        assertTrue(http.requests().isEmpty());
    }
}
