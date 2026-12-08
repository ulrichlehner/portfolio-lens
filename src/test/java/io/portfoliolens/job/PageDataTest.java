package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import io.portfoliolens.data.PageData;
import io.portfoliolens.http.HttpGet;
import io.portfoliolens.page.PageWriter;
import io.portfoliolens.testing.FakePpServer;
import io.portfoliolens.testing.GoldenFiles;
import io.portfoliolens.testing.PageFigures;
import io.portfoliolens.testing.SchemaCheck;
import io.portfoliolens.testing.SyntheticPerformance;
import io.portfoliolens.testing.RecordedHttp;
import io.portfoliolens.testing.SyntheticProviders;

/**
 * The page data next to the page (change add-page-data-contract): written with the page, facts without markup, named
 * comparison instruments, no secrets, its schema, golden files and parity with today's page.
 */
public class PageDataTest
{
    private static final String TOKEN = "synthetic-pp-token-7f3a";
    private static final String KEY = "synthetic-provider-key-91c2";
    private static final String BENCHMARK = SyntheticProviders.ALL_WORLD_ETF;

    /**
     * Figures the page derives in its own wording that the page data does not hold yet, each with its reason. The list
     * may only shrink; the new page takes these figures from the page data once they are added there.
     */
    static final List<Pattern> KNOWN_GAPS = List.of(
                    // the share of company value by revenue data, revenue fallback and none: worded by the look-through presenter
                    Pattern.compile("^Revenue data: .*"),
                    // the treemap's tile for the smallest companies: its size depends on the chart's layout
                    Pattern.compile("^[\\d,]+ compan(ies|…).*"),
                    // the worked example in the explanation of the concentration figure: wording, not a figure of the portfolio
                    Pattern.compile(".*Example: 1 / \\(.*"),
                    // fixed chart labels: how many companies a chart shows is a constant of the page, not a figure
                    Pattern.compile("^Top \\d+( companies)?$"));

    @TempDir
    Path temp;

    private record Run(String page, String data)
    {
        JsonObject json()
        {
            return JsonParser.parseString(data).getAsJsonObject();
        }
    }

    private Run run(FakePpServer pp, HttpGet http, Map<String, String> extra) throws Exception
    {
        var env = new HashMap<String, String>();
        env.put(LensConfig.PP_URL, pp.baseUrl().toString());
        env.put(LensConfig.PP_TOKEN, TOKEN);
        env.put(LensConfig.EULERPOOL_API_KEY, KEY);
        env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
        env.put(LensConfig.CACHE_DIR, temp.resolve("cache").toString());
        env.put(LensConfig.OUTPUT_DIR, temp.resolve("out").toString());
        env.putAll(extra);
        var settings = LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow();
        new LensRun(settings, new LensRun.Environment(http, Clock.fixed(Instant.parse("2026-07-20T08:00:00Z"), ZoneOffset.UTC),
                        () -> {
                        })).run();
        var out = temp.resolve("out");
        return new Run(Files.readString(PageWriter.classic(out)), Files.readString(out.resolve(PageData.FILE)));
    }

    private Run standard() throws Exception
    {
        return standard(null);
    }

    /** The standard run; with a recorder, its HTTP exchanges are recorded for the TypeScript port. */
    private Run standard(String recording) throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            return recorded(recording, pp, new SyntheticProviders(), Map.of());
        }
    }

    private Run withPerformance() throws Exception
    {
        return withPerformance(null);
    }

    private Run withPerformance(String recording) throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 20);
            return recorded(recording, pp, SyntheticPerformance.withBenchmark(new SyntheticProviders(), BENCHMARK),
                            Map.of(LensConfig.BENCHMARK, BENCHMARK));
        }
    }

    private Run recorded(String recording, FakePpServer pp, HttpGet http, Map<String, String> extra) throws Exception
    {
        if (recording == null)
            return run(pp, http, extra);
        var recorder = new RecordedHttp(http, List.of(TOKEN, KEY)).pp(pp.baseUrl());
        var result = run(pp, recorder, extra);
        recorder.assertRecorded(recording);
        return result;
    }

    static JsonObject schema() throws Exception
    {
        try (var in = PageData.class.getResourceAsStream("/page-data/schema-1.json"))
        {
            return JsonParser.parseString(new String(in.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8))
                            .getAsJsonObject();
        }
    }

    /** Every figure of the page is in the page data, except the known gaps. */
    static void assertParity(String page, JsonElement data)
    {
        var missing = new java.util.TreeMap<>(PageFigures.missing(page, data));
        missing.keySet().removeIf(text -> KNOWN_GAPS.stream().anyMatch(p -> p.matcher(text).matches()));
        assertTrue(missing.isEmpty(), "figures of the page missing in the page data: " + missing);
    }

    /** Scenario "Run writes the page" and "Files after a run". */
    @Test
    public void testRunWritesPageDataNextToPage() throws Exception
    {
        var run = standard();
        var data = run.json();
        var out = temp.resolve("out");
        assertTrue(Files.exists(out.resolve("status.json")));
        assertEquals("2026-07-20T08:00:00Z", data.get("generatedAt").getAsString());
        assertTrue(run.page().contains("\"generatedAt\":\"2026-07-20T08:00:00Z\""));
        assertEquals(PageData.SCHEMA_VERSION, data.get("schemaVersion").getAsString());
        if (out.getFileSystem().supportedFileAttributeViews().contains("posix"))
            assertEquals(Files.getPosixFilePermissions(PageWriter.classic(out)),
                            Files.getPosixFilePermissions(out.resolve(PageData.FILE)));
        try (var files = Files.list(out))
        {
            assertFalse(files.anyMatch(f -> f.getFileName().toString().endsWith(".tmp")));
        }
    }

    /** Scenario "Secrets". */
    /** Scenario "Benchmark composition stored": each held company's weight in the benchmark, zero when it holds none. */
    @Test
    public void testBenchmarkWeights() throws Exception
    {
        var data = withPerformance().json();
        var weights = new HashMap<String, Double>();
        for (var row : data.getAsJsonObject("lookThrough").getAsJsonObject("COMPANY").getAsJsonArray("rows"))
            if (!row.getAsJsonObject().has("category"))
                weights.put(row.getAsJsonObject().get("label").getAsString(),
                                row.getAsJsonObject().get("benchmarkShare").getAsDouble());
        // the synthetic benchmark holds Apple 40 %, Microsoft 35 % and SAP 25 %, and no NVIDIA
        assertEquals(0.40, weights.get("Apple"), 1e-9);
        assertEquals(0.35, weights.get("Microsoft"), 1e-9);
        assertEquals(0.0, weights.get("NVIDIA"), 1e-9);
        var mix = data.getAsJsonObject("benchmarkMix");
        assertEquals(1.0, mix.get("known").getAsDouble(), 1e-9);
        assertEquals("United States", mix.getAsJsonArray("COUNTRY").get(0).getAsJsonObject().get("label").getAsString());
    }

    /** Scenario "No benchmark composition": with LENS_CORE the composition is not read, so there are no weights. */
    @Test
    public void testNoBenchmarkWeightsWithCore() throws Exception
    {
        JsonObject data;
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 20);
            data = run(pp, SyntheticPerformance.withBenchmark(new SyntheticProviders(), BENCHMARK),
                            Map.of(LensConfig.BENCHMARK, BENCHMARK, LensConfig.CORE, SyntheticProviders.WORLD_ETF)).json();
        }
        assertTrue(data.get("benchmarkMix").isJsonNull());
        for (var row : data.getAsJsonObject("lookThrough").getAsJsonObject("COMPANY").getAsJsonArray("rows"))
            if (!row.getAsJsonObject().has("category"))
                assertTrue(row.getAsJsonObject().get("benchmarkShare").isJsonNull());
    }

    /** Scenario "Only held companies": a benchmark constituent the person does not hold never reaches the page data. */
    @Test
    public void testOnlyHeldCompanies() throws Exception
    {
        var benchmark = "IE0000000095";
        var onlyInBenchmark = "US0000000085";
        var providers = new SyntheticProviders();
        HttpGet http = (uri, headers) -> uri.getPath().equals("/api/1/etf/holdings/" + benchmark)
                        ? SyntheticProviders.json(200, "[" + SyntheticProviders.row(benchmark, SyntheticProviders.APPLE, "Apple", "60")
                                        + "," + SyntheticProviders.row(benchmark, onlyInBenchmark, "Synthetic Benchmark Only", "40") + "]")
                        : providers.get(uri, headers);
        Run run;
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 20);
            run = run(pp, SyntheticPerformance.withBenchmark(http, benchmark), Map.of(LensConfig.BENCHMARK, benchmark));
        }
        var mix = run.json().get("benchmarkMix");
        assertFalse(mix.isJsonNull(), "the benchmark composition was not used");
        assertFalse(run.data().contains(onlyInBenchmark));
        assertFalse(run.data().contains("Synthetic Benchmark Only"));
    }

    private static JsonObject period(JsonObject data, String kind)
    {
        for (var p : data.getAsJsonArray("periods"))
            if (p.getAsJsonObject().get("kind").getAsString().equals(kind))
                return p.getAsJsonObject();
        throw new AssertionError("no period " + kind);
    }

    /**
     * Scenarios "One year", "Requests" (change add-new-page-drove-view): quarters for a year, calendar years for three
     * years, each stretch read once with GET, cut to its period.
     */
    @Test
    public void testGapPerStretch() throws Exception
    {
        Run run;
        List<FakePpServer.Request> requests;
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 20);
            run = run(pp, SyntheticPerformance.withBenchmark(new SyntheticProviders(), BENCHMARK),
                            Map.of(LensConfig.BENCHMARK, BENCHMARK));
            requests = pp.requests();
        }
        assertTrue(requests.stream().allMatch(r -> r.method().equals("GET")));
        var queries = requests.stream().filter(r -> r.path().split("\\?")[0].endsWith("/performance"))
                        .map(r -> r.path().split("\\?")[1]).toList();
        assertEquals(queries.size(), new java.util.HashSet<>(queries).size(), "a performance window was read twice");

        var year = period(run.json(), "ONE_YEAR").getAsJsonObject("compare").getAsJsonArray("stretches");
        assertEquals(5, year.size());
        assertEquals("2025-07-20", year.get(0).getAsJsonObject().get("opening").getAsString());
        assertEquals("2025-09-30", year.get(0).getAsJsonObject().get("closing").getAsString());
        assertEquals("2026-07-20", year.get(4).getAsJsonObject().get("closing").getAsString());
        var three = period(run.json(), "THREE_YEARS").getAsJsonObject("compare").getAsJsonArray("stretches");
        assertEquals(4, three.size());
        for (var periodKind : List.of("ONE_YEAR", "THREE_YEARS"))
            for (var e : period(run.json(), periodKind).getAsJsonObject("compare").getAsJsonArray("stretches"))
            {
                var s = e.getAsJsonObject();
                assertEquals(periodKind.equals("ONE_YEAR") ? "QUARTER" : "YEAR", s.get("kind").getAsString());
                var query = "openingDate=" + s.get("opening").getAsString() + "&closingDate=" + s.get("closing").getAsString();
                assertTrue(queries.stream().anyMatch(q -> q.startsWith(query)), "not read: " + query);
            }
    }

    /** Scenario "Stretch not answered": the run succeeds, the stretch is missing, the others are marked partial. */
    @Test
    public void testStretchNotAnswered() throws Exception
    {
        Run run;
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 20);
            pp.answer("/v1/files/" + FakePpServer.FILE_ID
                            + "/performance?openingDate=2025-09-30&closingDate=2025-12-31"
                            + "&reportingCurrency=EUR&costMethod=fifo", 500, "{}");
            run = run(pp, SyntheticPerformance.withBenchmark(new SyntheticProviders(), BENCHMARK),
                            Map.of(LensConfig.BENCHMARK, BENCHMARK));
        }
        var year = period(run.json(), "ONE_YEAR").getAsJsonObject("compare").getAsJsonArray("stretches");
        assertEquals(4, year.size());
        for (var e : year)
        {
            assertFalse(e.getAsJsonObject().get("opening").getAsString().equals("2025-09-30"));
            assertTrue(e.getAsJsonObject().get("partial").getAsBoolean());
        }
        assertEquals(3, period(run.json(), "YEAR_TO_DATE").getAsJsonObject("compare").getAsJsonArray("stretches").size());
    }

    /**
     * Scenarios "Classic page beside it" and "No web build" (change switch-to-new-page): the new page as index.html and
     * today's page as lens-classic.html exactly when the build has the new page, and never a lens-next.html.
     */
    @Test
    public void testNewPageAndClassicPage() throws Exception
    {
        var out = temp.resolve("out");
        Files.createDirectories(out);
        Files.writeString(out.resolve(PageData.PREVIEW_PAGE), "left over");
        var run = standard();
        var built = PageData.class.getResource("/web/index.html") != null;
        var index = Files.readString(out.resolve(PageWriter.PAGE));
        assertFalse(Files.exists(out.resolve(PageData.PREVIEW_PAGE)));
        assertEquals(built, Files.exists(out.resolve(PageWriter.CLASSIC)));
        // the classic page links to the new page only when it is beside it
        assertEquals(built, run.page().contains("href=\"index.html\""));
        if (built)
        {
            assertTrue(index.contains("id=\"lens-data\""));
            assertTrue(index.contains("\"generatedAt\":\"2026-07-20T08:00:00Z\""));
            assertFalse(index.contains(TOKEN));
            assertTrue(run.page().contains("2026-07-20T08:00:00Z"));
        }
        else
            assertEquals(index, run.page());
    }

    @Test
    public void testNoSecrets() throws Exception
    {
        var run = withPerformance();
        assertFalse(run.data().contains(TOKEN));
        assertFalse(run.data().contains(KEY));
        assertFalse(run.data().contains(temp.toString()));
    }

    /** Scenario "A return": facts, not markup or wording. */
    @Test
    public void testFactsNotMarkup() throws Exception
    {
        var run = withPerformance();
        var formatted = Pattern.compile("^[+−-]?[\\d,]+(\\.\\d+)?\\s?(%|pp)$|^(EUR|USD) [\\d,]");
        strings(run.json(), s -> {
            assertFalse(s.contains("<"), "markup in the page data: " + s);
            assertFalse(formatted.matcher(s).find(), "formatted figure in the page data: " + s);
        });
        // a return is a fraction: the page shows the YTD return as a percentage of this number
        var ytd = run.json().getAsJsonObject("performance").getAsJsonArray("results").get(0).getAsJsonObject()
                        .getAsJsonObject("performance").get("ttwror").getAsBigDecimal();
        assertTrue(ytd.abs().compareTo(java.math.BigDecimal.ONE) < 0);
    }

    private static void strings(JsonElement element, java.util.function.Consumer<String> check)
    {
        if (element.isJsonPrimitive() && element.getAsJsonPrimitive().isString())
            check.accept(element.getAsString());
        else if (element.isJsonArray())
            element.getAsJsonArray().forEach(e -> strings(e, check));
        else if (element.isJsonObject())
            element.getAsJsonObject().entrySet().forEach(e -> strings(e.getValue(), check));
    }

    /** Scenario "Benchmark". */
    @Test
    public void testNamedComparisons() throws Exception
    {
        var comparisons = withPerformance().json().getAsJsonArray("comparisons");
        var benchmark = comparisons.get(0).getAsJsonObject();
        assertEquals("benchmark", benchmark.get("role").getAsString());
        assertEquals(BENCHMARK, benchmark.get("isin").getAsString());
        assertFalse(benchmark.get("name").isJsonNull(), "the benchmark has its fund's name");
    }

    /** Scenario "Output passes the schema", golden files and parity for the standard synthetic portfolio. */
    @Test
    public void testStandardPortfolio() throws Exception
    {
        var run = standard("standard");
        assertEquals(List.of(), SchemaCheck.problems(schema(), run.json()));
        GoldenFiles.assertData("standard", run.json());
        GoldenFiles.assertText("standard.figures.txt", PageFigures.snapshot(run.page()));
        assertParity(run.page(), run.json());
    }

    /** The same for a synthetic portfolio with performance, benchmark and strategy. */
    @Test
    public void testPortfolioWithPerformance() throws Exception
    {
        var run = withPerformance("performance");
        assertEquals(List.of(), SchemaCheck.problems(schema(), run.json()));
        GoldenFiles.assertData("performance", run.json());
        GoldenFiles.assertText("performance.figures.txt", PageFigures.snapshot(run.page()));
        assertParity(run.page(), run.json());
    }
}
