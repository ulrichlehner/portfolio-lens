package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.lang.reflect.Modifier;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import io.portfoliolens.http.HttpGet;
import io.portfoliolens.page.PageWriter;
import io.portfoliolens.page.Texts;
import io.portfoliolens.testing.FakePpServer;
import io.portfoliolens.testing.SyntheticPerformance;
import io.portfoliolens.testing.SyntheticProviders;

/** The Performance section of the page, written by whole runs on invented data. */
public class PerformancePageTest
{
    private static final String TOKEN = "synthetic-pp-token";
    private static final String KEY = "synthetic-provider-key";
    private static final String BENCHMARK = SyntheticProviders.ALL_WORLD_ETF;
    private static final String FILE = "/v1/files/" + FakePpServer.FILE_ID;
    private static final Pattern ELEMENT = Pattern.compile("<[a-zA-Z]");

    @TempDir
    Path temp;

    private String page(int instruments, boolean benchmark) throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, instruments);
            return run(pp, benchmark);
        }
    }

    private String run(FakePpServer pp, boolean benchmark) throws Exception
    {
        var env = new HashMap<String, String>();
        env.put(LensConfig.PP_URL, pp.baseUrl().toString());
        env.put(LensConfig.PP_TOKEN, TOKEN);
        env.put(LensConfig.EULERPOOL_API_KEY, KEY);
        env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
        env.put(LensConfig.CACHE_DIR, temp.resolve("cache").toString());
        env.put(LensConfig.OUTPUT_DIR, temp.resolve("out").toString());
        if (benchmark)
            env.put(LensConfig.BENCHMARK, BENCHMARK);
        var settings = LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow();
        HttpGet http = benchmark ? SyntheticPerformance.withBenchmark(new SyntheticProviders(), BENCHMARK)
                        : new SyntheticProviders();
        new LensRun(settings, new LensRun.Environment(http,
                        Clock.fixed(Instant.parse("2026-07-20T08:00:00Z"), ZoneOffset.UTC), () -> {
                        })).run();
        return Files.readString(temp.resolve("out").resolve(PageWriter.PAGE));
    }

    private static String between(String text, String from, String to)
    {
        var start = text.indexOf(from);
        assertTrue(start >= 0, from);
        var end = text.indexOf(to, start + from.length());
        return text.substring(start, end < 0 ? text.length() : end);
    }

    private static String performance(String page)
    {
        return between(page, "<section id=\"performance\"", "<section id=\"review\"");
    }

    private static String table(String section, String id)
    {
        return between(section, "<table class=\"perf\" data-id=\"" + id + "\">", "</table>");
    }

    private static List<List<String>> rows(String table)
    {
        var rows = new ArrayList<List<String>>();
        var tr = Pattern.compile("<tr[^>]*>([\\s\\S]*?)</tr>").matcher(table);
        while (tr.find())
        {
            var cells = new ArrayList<String>();
            var td = Pattern.compile("<td[^>]*>([\\s\\S]*?)</td>").matcher(tr.group(1));
            while (td.find())
                cells.add(td.group(1).replaceAll("<[^>]*>", "").trim());
            if (!cells.isEmpty())
                rows.add(cells);
        }
        return rows;
    }

    private static BigDecimal number(String text)
    {
        return new BigDecimal(text.replace("−", "-").replace("+", "").replace(",", ""));
    }

    private static JsonObject data(String page)
    {
        var start = page.indexOf("<script type=\"application/json\" id=\"perf-data\">");
        assertTrue(start >= 0, "embedded performance data");
        return JsonParser.parseString(page.substring(page.indexOf('>', start) + 1, page.indexOf("</script>", start))
                        .replace("\\u003c", "<").replace("\\u003e", ">").replace("\\u0026", "&")).getAsJsonObject();
    }

    @Test
    public void testSectionOrderAndTopBar() throws Exception
    {
        var page = page(12, true);
        var performance = page.indexOf("<section id=\"performance\" class=\"page-section\"><h2>Performance</h2>");
        var review = page.indexOf("<section id=\"review\"");
        var exposure = page.indexOf("<section id=\"exposure\"");
        var funds = page.indexOf("<section id=\"funds\"");
        var quality = page.indexOf("<section id=\"quality\"");
        assertTrue(performance > 0 && performance < review && review < exposure && exposure < funds
                        && funds < quality);
        var nav = between(page, "<nav class=\"sections\"", "</nav>");
        var links = Pattern.compile("data-section=\"([a-z]+)\"").matcher(nav);
        var ids = new ArrayList<String>();
        while (links.find())
            ids.add(links.group(1));
        assertEquals(List.of("performance", "review", "exposure", "funds", "quality"), ids);
        assertEquals(1, page.split("<section id=\"performance\"").length - 1);
    }

    @Test
    public void testWithBenchmarkShowsTheOneYearViewWithoutScripts() throws Exception
    {
        var page = page(12, true);
        var section = performance(page);

        // tabs: all four periods are available, 1 year is selected
        assertTrue(section.contains("id=\"perf-tab-ONE_YEAR\" data-period=\"ONE_YEAR\" aria-controls=\"perf-panel\""
                        + " aria-selected=\"true\" tabindex=\"0\""), section);
        for (var kind : List.of("YEAR_TO_DATE", "THREE_YEARS", "SINCE_FIRST_TRADE"))
            assertTrue(section.contains("data-period=\"" + kind + "\" aria-controls=\"perf-panel\" aria-selected=\"false\""));
        assertFalse(section.contains(" disabled"));
        assertTrue(section.contains("role=\"tablist\""));

        // the page without scripts: remove every script, the 1 year figures stay
        var noScript = page.replaceAll("(?s)<script.*?</script>", "");
        var visible = performance(noScript);
        assertTrue(visible.contains("<h3 class=\"perf-period\">1 year<span class=\"perf-range\">2025-07-20 to 2026-07-20"),
                        visible);
        assertTrue(visible.contains("<dt>Time-weighted return</dt><dd><span>+5.37%</span>"), visible);
        assertTrue(visible.contains("<dt>Money-weighted return</dt><dd><span>+6.10%</span>"), visible);
        assertTrue(visible.contains("<dt>Performance-driven change</dt>"));
        assertTrue(visible.contains("<dt>Benchmark return</dt>"));
        assertTrue(visible.contains("<dt>Excess return</dt>"));
        assertTrue(visible.contains(" pp</span>"));
        assertTrue(visible.contains("data-id=\"bridge\""));
        assertTrue(visible.contains("data-id=\"instruments\""));
        assertTrue(visible.contains("data-id=\"contributors\""));
        assertTrue(visible.contains("data-id=\"excess\""));
        assertTrue(visible.contains("data-id=\"kinds\""));
        assertTrue(visible.contains("data-id=\"lots\""));
        assertTrue(visible.contains("Synthetic Holding 7"));

        // the price-only caveat is reachable by click and keyboard
        assertTrue(Pattern.compile("<details class=\"hint\"><summary aria-label=\"Explanation\">[^<]*</summary><p>"
                        + "The benchmark is measured by price only").matcher(visible).find());
        assertTrue(visible.contains("Valuation date 2026-07-20 · Cost basis: FIFO, taxes and fees are excluded from it"
                        + " · Last benchmark price 2026-07-20 · Trade warnings: 1"), visible);
        assertTrue(visible.contains("1 instrument has incomplete lot data; the rows concerned are marked."));
    }

    @Test
    public void testInstrumentTableIsSortedByContributionWithTotalsLast() throws Exception
    {
        var section = performance(page(40, true));
        var instruments = table(section, "instruments");
        var head = Pattern.compile("<th[^>]*>([^<]*)</th>").matcher(instruments);
        var heads = new ArrayList<String>();
        while (head.find())
            heads.add(head.group(1));
        assertEquals(List.of("Instrument", "Return", "Contribution", "Currency part", "Dividends", "Costs", "Volatility",
                        "Max drawdown", "Benchmark", "Excess", "Money excess"), heads);
        assertTrue(instruments.contains("<th class=\"num\" data-sort=\"2\" tabindex=\"0\" data-dir=\"desc\""
                        + " aria-sort=\"descending\">Contribution</th>"));

        var main = between(instruments, "<tbody>", "</tbody>");
        var contributions = new ArrayList<BigDecimal>();
        for (var row : rows(main))
            contributions.add(number(row.get(2)));
        assertEquals(40, contributions.size());
        for (int i = 1; i < contributions.size(); i++)
            assertTrue(contributions.get(i - 1).compareTo(contributions.get(i)) >= 0, "descending at " + i);

        var fixed = rows(between(instruments, "<tbody class=\"fixed\">", "</tbody>"));
        assertEquals(List.of("Cash and other", "Total"), fixed.stream().map(r -> r.get(0)).toList());

        // the total equals the performance-driven change shown in the summary
        var bridge = rows(table(section, "bridge"));
        var change = bridge.stream().filter(r -> r.get(0).equals("Performance-driven change")).findFirst().orElseThrow();
        assertEquals(number(change.get(1)), number(fixed.get(1).get(2)));

        // markers: sold, short holding, incomplete lot data
        for (var mark : List.of("sold", "short holding", "incomplete lot data"))
            assertTrue(main.contains("<span class=\"mark\">" + mark + "</span>"), mark);
    }

    @Test
    public void testValueBridgeAddsUpInEveryPeriod() throws Exception
    {
        var page = page(30, true);
        var periods = data(page).getAsJsonObject("periods");
        assertEquals(List.of("YEAR_TO_DATE", "ONE_YEAR", "THREE_YEARS", "SINCE_FIRST_TRADE"),
                        new ArrayList<>(periods.keySet()));
        for (var kind : periods.keySet())
        {
            var bridge = periods.getAsJsonObject(kind).getAsJsonArray("tables").get(0).getAsJsonObject();
            assertEquals("bridge", bridge.get("id").getAsString());
            BigDecimal opening = null, closing = null, deposits = null, change = null, parts = BigDecimal.ZERO;
            for (var row : bridge.getAsJsonArray("rows"))
            {
                var cells = row.getAsJsonArray().get(1).getAsJsonArray();
                var label = cells.get(0).getAsJsonArray().get(0).getAsString();
                var value = number(cells.get(1).getAsJsonArray().get(0).getAsString());
                var cls = row.getAsJsonArray().get(0).getAsString();
                if (label.startsWith("Opening value"))
                    opening = value;
                else if (label.startsWith("Closing value"))
                    closing = value;
                else if (cls.equals("split"))
                    deposits = value;
                else if (cls.equals("sub"))
                    change = value;
                else
                    parts = parts.add(value);
            }
            assertEquals(0, change.compareTo(parts), kind + ": the parts add up to the performance-driven change");
            assertEquals(0, opening.add(parts).add(deposits).compareTo(closing), kind + ": opening plus parts is closing");
        }
    }

    @Test
    public void testLargestContributorsDoNotRankShortHoldings() throws Exception
    {
        var section = performance(page(40, true));
        var instruments = rows(between(table(section, "instruments"), "<tbody>", "</tbody>"));
        var shortHoldings = instruments.stream().filter(r -> r.get(0).contains("short holding")).map(r -> r.get(0)
                        .replace("short holding", "").replace("sold", "").trim()).toList();
        assertFalse(shortHoldings.isEmpty());
        var contributors = table(section, "contributors");
        var rows = rows(contributors);
        assertTrue(rows.size() >= 1 && rows.size() <= 5);
        for (var name : shortHoldings)
        {
            assertFalse(contributors.contains(">" + name + "<"), name);
            assertFalse(table(section, "excess").contains(">" + name + "<"), name);
        }
        // the largest gain is the first of the gains column
        var gains = rows.stream().map(r -> r.get(2)).filter(v -> !v.equals("–")).map(PerformancePageTest::number)
                        .toList();
        for (int i = 1; i < gains.size(); i++)
            assertTrue(gains.get(i - 1).compareTo(gains.get(i)) >= 0);
    }

    @Test
    public void testKindsAddUpToTheTotal() throws Exception
    {
        var section = performance(page(40, true));
        var kinds = rows(table(section, "kinds"));
        var sum = BigDecimal.ZERO;
        BigDecimal total = null;
        var labels = new ArrayList<String>();
        for (var row : kinds)
        {
            labels.add(row.get(0));
            if (row.get(0).equals("Total"))
                total = number(row.get(2));
            else
                sum = sum.add(number(row.get(2)));
        }
        assertTrue(labels.contains("Funds") && labels.contains("Other instruments"), labels.toString());
        assertTrue(labels.contains("Shares"), labels.toString());
        assertTrue(labels.indexOf("Cash and other") < labels.indexOf("Total") && labels.indexOf("Total") == labels.size() - 1);
        assertEquals(0, sum.compareTo(total), "kinds plus cash and other equal the total");
    }

    @Test
    public void testOpenLotsAreSortedByTheDifferenceAscending() throws Exception
    {
        var section = performance(page(30, true));
        var lots = table(section, "lots");
        assertTrue(lots.contains("data-dir=\"asc\""));
        var differences = new ArrayList<BigDecimal>();
        for (var row : rows(lots))
            if (!row.get(6).equals("not available"))
                differences.add(number(row.get(6)));
        assertTrue(differences.size() > 5);
        for (int i = 1; i < differences.size(); i++)
            assertTrue(differences.get(i - 1).compareTo(differences.get(i)) <= 0, "ascending at " + i);
        assertTrue(lots.contains("<span class=\"mark\">short holding</span>"));
    }

    @Test
    public void testWithoutBenchmarkNamesTheSettingAndHasNoBenchmarkColumns() throws Exception
    {
        var section = performance(page(12, false));
        assertFalse(section.contains("Benchmark return"));
        assertFalse(section.contains("Excess return"));
        assertFalse(section.contains("data-id=\"lots\""));
        assertFalse(section.contains("data-id=\"excess\""));
        assertTrue(section.contains("<p class=\"view-notice\">No benchmark is set. Set LENS_BENCHMARK to the ISIN of an ETF"),
                        section);
        assertFalse(section.contains("<th class=\"num\" data-sort=\"8\""));
        assertFalse(section.contains("measured by price only"));
        assertTrue(section.contains("data-id=\"instruments\""));
    }

    @Test
    public void testNoTradesStateLeavesTheOtherSectionsAsBefore() throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            pp.answerPath(FILE + "/trades", 200, "{\"reportingCurrency\":\"EUR\",\"valuationDate\":\"2026-07-20\","
                            + "\"grouping\":\"per-lot\",\"warnings\":[],\"items\":[]}");
            var page = run(pp, false);
            var section = performance(page);
            assertTrue(section.contains("<p class=\"empty\">There is no performance to show yet: the file contains no trade.</p>"));
            assertFalse(section.contains("role=\"tablist\""));
            assertFalse(page.contains("id=\"perf-data\""));
            // the Review section lists the performance and lot kinds as not evaluated
            var review = between(page, "<section id=\"review\"", "<section id=\"exposure\"");
            for (var kind : List.of("behind-benchmark", "behind-portfolio", "return-for-risk", "lot-at-loss",
                            "costs-vs-result"))
                assertTrue(between(review, "id=\"review-" + kind + "\"", "</div>")
                                .contains("Not evaluated: the file contains no trades."), kind);
            assertTrue(page.contains("<section id=\"exposure\"") && page.contains("<section id=\"funds\"")
                            && page.contains("<section id=\"quality\""));
        }
    }

    @Test
    public void testFailedStateStatesTheReason() throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            var page = run(pp, false);
            var section = performance(page);
            assertTrue(section.contains("<p class=\"status-warning\" role=\"alert\">Performance could not be shown."), section);
            assertFalse(page.contains("id=\"perf-data\""));
        }
    }

    @Test
    public void testAnUnavailablePeriodIsDisabledWithItsReason() throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 8);
            // the file starts later: the first trade is after the 3 year opening, so 3 years is not available
            pp.answerPath(FILE + "/trades", 200,
                            SyntheticPerformance.trades(8).replace("\"start\":\"2023-", "\"start\":\"2024-"));
            var section = performance(run(pp, false));
            assertTrue(section.contains("data-period=\"THREE_YEARS\" aria-controls=\"perf-panel\" aria-selected=\"false\""
                            + " tabindex=\"-1\" disabled title=\"3 years: not available, the period would start before"
                            + " the first trade.\""), section);
            assertTrue(section.contains("<p class=\"view-notice\">3 years: not available, the period would start before"
                            + " the first trade.</p>"));
        }
    }

    @Test
    public void testNoRecommendationWords() throws Exception
    {
        var words = Pattern.compile("\\b(buy|sell|hold|reduce|increase|rebalance|should|consider|avoid|recommend\\w*|"
                        + "advice|advise|switch|invest)\\b", Pattern.CASE_INSENSITIVE);
        for (var field : Texts.class.getFields())
        {
            if (!Modifier.isStatic(field.getModifiers()) || !field.getName().startsWith("Performance")
                            || field.getName().equals("PerformanceBenchmarkCaveat"))
                continue;
            var text = (String) field.get(null);
            assertFalse(words.matcher(text).find(), field.getName() + ": " + text);
            assertFalse(text.contains("—"), field.getName() + " has an em dash");
        }
        // the one sentence that names the benchmark kind, as the spec "Total return caveat" requires
        var caveat = Texts.PerformanceBenchmarkCaveat;
        assertTrue(caveat.contains("price only") && caveat.contains("accumulating ETF"));

        var section = performance(page(40, true)).replace(Texts.PerformanceBenchmarkCaveat, "");
        var text = section.replaceAll("<[^>]*>", " ").replaceAll("Synthetic [A-Za-z0-9 -]*", " ");
        var found = words.matcher(text);
        assertEquals(null, found.find() ? found.group() : null);
    }

    @Test
    public void testStaleBenchmarkNamesTheLastPriceDate() throws Exception
    {
        // a first run stores the prices; the second run cannot reach the provider and uses them
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 6);
            run(pp, true);
            var env = new HashMap<String, String>();
            env.put(LensConfig.PP_URL, pp.baseUrl().toString());
            env.put(LensConfig.PP_TOKEN, TOKEN);
            env.put(LensConfig.EULERPOOL_API_KEY, KEY);
            env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
            env.put(LensConfig.CACHE_DIR, temp.resolve("cache").toString());
            env.put(LensConfig.OUTPUT_DIR, temp.resolve("out").toString());
            env.put(LensConfig.BENCHMARK, BENCHMARK);
            var settings = LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow();
            var offline = new SyntheticProviders();
            HttpGet failing = (uri, headers) -> {
                if (uri.getHost().equals("api.eulerpool.com"))
                    throw new IOException("offline");
                return offline.get(uri, headers);
            };
            new LensRun(settings, new LensRun.Environment(failing,
                            Clock.fixed(Instant.parse("2026-07-21T08:00:00Z"), ZoneOffset.UTC), () -> {
                            })).run();
            var section = performance(Files.readString(temp.resolve("out").resolve(PageWriter.PAGE)));
            var last = SyntheticPerformance.VALUATION.toString();
            assertTrue(section.contains(java.text.MessageFormat.format(Texts.PerformanceStatusLastPrice, last))
                            || section.contains(java.text.MessageFormat.format(Texts.PerformanceBenchmarkPrices, last))
                            || section.contains(java.text.MessageFormat.format(Texts.PerformanceBenchmarkStale, last)),
                            section);
        }
    }

    @Test
    public void testPageSizeWithFourPeriodsOfTwoHundredInstruments() throws Exception
    {
        var page = page(200, true);
        var bytes = page.getBytes(java.nio.charset.StandardCharsets.UTF_8).length;
        var matcher = ELEMENT.matcher(page);
        int elements = 0;
        while (matcher.find())
            elements++;
        System.out.println("PERFORMANCE PAGE: bytes=" + bytes + " elements=" + elements);
        assertEquals(4, data(page).getAsJsonObject("periods").size());
        assertTrue(bytes < 3_000_000, "page size " + bytes);
        assertTrue(elements < 30_000, "elements " + elements);
        assertTrue(rows(between(table(performance(page), "instruments"), "<tbody>", "</tbody>")).size() == 200);
    }

    @Test
    public void testSamplePageForTheBrowser() throws Exception
    {
        var page = page(24, true);
        // scratch/ is private and ignored by Git; the sample is for a look in a browser
        var scratch = Path.of("scratch");
        if (Files.isDirectory(scratch))
            Files.writeString(scratch.resolve("perf-sample.html"), page);
        assertTrue(page.contains("id=\"perf-data\""));
    }
}
