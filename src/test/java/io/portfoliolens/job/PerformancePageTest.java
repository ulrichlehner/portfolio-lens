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
        env.put(LensConfig.BENCHMARK, benchmark ? BENCHMARK : LensConfig.NO_BENCHMARK);
        var settings = LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow();
        HttpGet http = benchmark ? SyntheticPerformance.withBenchmark(new SyntheticProviders(), BENCHMARK)
                        : new SyntheticProviders();
        new LensRun(settings, new LensRun.Environment(http,
                        Clock.fixed(Instant.parse("2026-07-20T08:00:00Z"), ZoneOffset.UTC), () -> {
                        })).run();
        return Files.readString(temp.resolve("out").resolve(PageWriter.PAGE));
    }

    /**
     * A run with extra settings; the provider requests are counted in {@code requests} (change risk-budget).
     */
    private String run(FakePpServer pp, java.util.Map<String, String> extra, List<String> requests) throws Exception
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
        var inner = SyntheticPerformance.withBenchmark(new SyntheticProviders(), BENCHMARK);
        HttpGet http = (uri, headers) -> {
            synchronized (requests)
            {
                requests.add(uri.getPath());
            }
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

    private static String between(String text, String from, String to)
    {
        var start = text.indexOf(from);
        assertTrue(start >= 0, from);
        var end = text.indexOf(to, start + from.length());
        return text.substring(start, end < 0 ? text.length() : end);
    }

    private static String review(String page)
    {
        return between(page, "<section id=\"review\"", "<section id=\"exposure\"");
    }

    private static String performance(String page)
    {
        return between(expanded(page), "<section id=\"performance\"", "<section id=\"strategy\"");
    }

    private static String strategy(String page)
    {
        return between(page, "<section id=\"strategy\"", "<section id=\"review\"");
    }

    /**
     * The page with the periods the script builds put in place from their embedded data (change more-periods, D2):
     * key figures, bridge, kinds and the Overview as the server wrote them. The instrument tables of those periods
     * stay data; the parity test shows the script writes them as the server does.
     */
    static String expanded(String page)
    {
        var out = page;
        for (var id : List.of("perf-data", "ov-data"))
        {
            var start = out.indexOf("<script type=\"application/json\" id=\"" + id + "\">");
            if (start < 0)
                continue;
            var from = out.indexOf('>', start) + 1;
            var data = com.google.gson.JsonParser.parseString(out.substring(from, out.indexOf("</script>", from)))
                            .getAsJsonObject();
            for (var entry : data.entrySet())
            {
                var kind = entry.getKey();
                if (id.equals("ov-data"))
                    out = out.replace("<div class=\"variant\" data-period=\"" + kind + "\" data-lazy=\"ov\"></div>",
                                    "<div class=\"variant\" data-period=\"" + kind + "\">" + entry.getValue().getAsString() + "</div>");
                else
                {
                    var d = entry.getValue().getAsJsonObject();
                    out = out.replace("<div class=\"variant\" data-period=\"" + kind + "\" data-lazy=\"perf\"></div>",
                                    "<div class=\"variant\" data-period=\"" + kind + "\">" + d.get("head").getAsString() + "</div>");
                    for (var sub : List.of("bridge", "kinds"))
                        out = out.replace("<div class=\"variant\" data-sub=\"" + sub + "\" data-period=\"" + kind
                                        + "\" data-lazy=\"" + sub + "\"></div>", "<div class=\"variant\" data-sub=\"" + sub
                                                        + "\" data-period=\"" + kind + "\">" + d.get(sub).getAsString() + "</div>");
                }
            }
        }
        return out;
    }

    /** The periods of the synthetic portfolio that are available; 5 and 10 years start before its first trade. */
    private static final List<String> PERIODS = List.of("YEAR_TO_DATE", "ONE_YEAR", "TWO_YEARS", "THREE_YEARS",
                    "SINCE_FIRST_TRADE");

    /** The style sheet of the page. */
    private static String css(String page)
    {
        return page.substring(page.indexOf("<style>") + 7, page.indexOf("</style>"));
    }

    private static int occurrences(String text, String part)
    {
        int count = 0;
        for (int at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + part.length()))
            count++;
        return count;
    }

    /** One period's variant of the stacked panel. */
    private static String variant(String section, String kind)
    {
        var start = Pattern.compile("<div class=\"variant( current)?\" data-period=\"" + kind + "\">").matcher(section);
        assertTrue(start.find(), kind);
        var next = section.indexOf("<div class=\"variant", start.end());
        return section.substring(start.start(), next >= 0 ? next : section.length());
    }

    /** One variant of a sub-tab: the period given, or the open lots, which have none. */
    private static String sub(String section, String sub, String kind)
    {
        var start = Pattern.compile("<div class=\"variant( current)?\" data-sub=\"" + sub + "\""
                        + (sub.equals("lots") ? ">" : " data-period=\"" + kind + "\">")).matcher(section);
        assertTrue(start.find(), sub + " " + kind);
        var next = section.indexOf("<div class=\"variant", start.end());
        return section.substring(start.start(), next >= 0 ? next : section.length());
    }

    /** The Overview view. */
    private static String overview(String page)
    {
        return between(expanded(page), "<section id=\"overview\"", "<section id=\"performance\"");
    }

    /** A table of the 1 year variant, the default; the open lots do not depend on a period. */
    private static String table(String section, String id)
    {
        return switch (id)
        {
            case "lots" -> table(section, id, true);
            case "bridge", "kinds" -> table(sub(section, id, "ONE_YEAR"), id, true);
            default -> table(variant(section, "ONE_YEAR"), id, true);
        };
    }

    private static String table(String text, String id, boolean ignored)
    {
        return between(text, "<table class=\"perf\" data-id=\"" + id + "\"", "</table>");
    }

    /** The rows of the value bridge: class, label and amount. */
    private static List<List<String>> bridgeRows(String bridge)
    {
        var rows = new ArrayList<List<String>>();
        var tr = Pattern.compile("<tr( class=\"([a-z]+)\")?>([\\s\\S]*?)</tr>").matcher(bridge);
        while (tr.find())
        {
            var cells = new ArrayList<String>();
            cells.add(tr.group(2) == null ? "" : tr.group(2));
            var td = Pattern.compile("<td[^>]*>([\\s\\S]*?)</td>").matcher(tr.group(3));
            while (td.find())
                cells.add(td.group(1).replaceAll("<[^>]*>", "").trim());
            if (cells.size() > 1)
                rows.add(cells);
        }
        return rows;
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

    /** The rows of a table without its opened detail rows and group headings. */
    private static List<List<String>> dataRows(String table)
    {
        return rows(table.replaceAll("<tr class=\"(detail|group)\">[\\s\\S]*?</tr>", ""));
    }

    private static BigDecimal number(String text)
    {
        return new BigDecimal(text.replace("−", "-").replace("+", "").replace(",", ""));
    }

    /** The number of instrument requests for income only. */
    private static long incomeRequests(FakePpServer pp)
    {
        return pp.requests().stream().filter(r -> r.path().contains("/performance/instruments?")
                        && r.path().endsWith("&metrics=income")).count();
    }

    /** The opening and closing dates of the portfolio performance requests, without the instrument requests. */
    private static List<String[]> performanceWindows(FakePpServer pp)
    {
        var out = new ArrayList<String[]>();
        for (var r : pp.requests())
        {
            var parts = r.path().split("\\?");
            if (!parts[0].endsWith("/performance") || parts.length < 2)
                continue;
            String from = null, to = null;
            for (var q : parts[1].split("&"))
            {
                if (q.startsWith("openingDate="))
                    from = q.substring(12);
                if (q.startsWith("closingDate="))
                    to = q.substring(12);
            }
            out.add(new String[] { from, to });
        }
        return out;
    }

    @Test
    public void testIntervalsBeforeTaxesChainFromTheFirstTradeOnlyWithABenchmark() throws Exception
    {
        // change benchmark-best-practice, design D2: one request per interval, only with benchmark prices
        int periods;
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 3);
            run(pp, false);
            periods = performanceWindows(pp).size();
            // change trade-mirror, design D4: no income request without a benchmark
            assertEquals(0, incomeRequests(pp));
        }
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 3);
            run(pp, true);
            var windows = performanceWindows(pp);
            // the stretches of "What drove it?" are read too (change add-new-page-drove-view); an interval is a window
            // that also has its income request
            var income = pp.requests().stream().filter(r -> r.path().endsWith("&metrics=income"))
                            .map(r -> r.path().replaceAll(".*openingDate=([0-9-]+)&closingDate=([0-9-]+).*", "$1 $2"))
                            .collect(java.util.stream.Collectors.toSet());
            var intervals = windows.subList(periods, windows.size()).stream()
                            .filter(w -> income.contains(w[0] + " " + w[1]))
                            .sorted(java.util.Comparator.comparing((String[] w) -> w[0])).toList();
            assertTrue(intervals.size() > 12, String.valueOf(intervals.size()));
            for (int i = 1; i < intervals.size(); i++)
                assertEquals(intervals.get(i - 1)[1], intervals.get(i)[0], "the intervals chain");
            assertEquals("2026-07-20", intervals.get(intervals.size() - 1)[1]);
            // change trade-mirror, design D4: one income request per interval
            assertEquals(intervals.size(), incomeRequests(pp));
            for (var w : intervals)
                assertTrue(java.time.temporal.ChronoUnit.DAYS.between(java.time.LocalDate.parse(w[0]),
                                java.time.LocalDate.parse(w[1])) <= 31, w[0] + " " + w[1]);
        }
    }

    @Test
    public void testComparisonEndsOnTheLastDayWithBenchmarkPrices() throws Exception
    {
        // change comparison-date: the valuation date is Monday 2026-07-20, the benchmark prices end on Friday
        var friday = java.time.LocalDate.of(2026, 7, 17);
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 6, false, friday);
            var env = new HashMap<String, String>();
            env.put(LensConfig.PP_URL, pp.baseUrl().toString());
            env.put(LensConfig.PP_TOKEN, TOKEN);
            env.put(LensConfig.EULERPOOL_API_KEY, KEY);
            env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
            env.put(LensConfig.CACHE_DIR, temp.resolve("cache").toString());
            env.put(LensConfig.OUTPUT_DIR, temp.resolve("out").toString());
            env.put(LensConfig.BENCHMARK, BENCHMARK);
            var settings = LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow();
            new LensRun(settings, new LensRun.Environment(
                            SyntheticPerformance.withBenchmark(new SyntheticProviders(), BENCHMARK, friday),
                            Clock.fixed(Instant.parse("2026-07-20T08:00:00Z"), ZoneOffset.UTC), () -> {
                            })).run();
            var windows = performanceWindows(pp);
            assertTrue(windows.size() > 12, String.valueOf(windows.size()));
            for (var w : windows)
                assertFalse(java.time.LocalDate.parse(w[1]).isAfter(friday), w[0] + " " + w[1]);
            assertTrue(windows.stream().anyMatch(w -> w[1].equals("2026-07-17")));

            var page = Files.readString(temp.resolve("out").resolve(PageWriter.PAGE));
            var section = performance(page);
            assertTrue(section.contains("Valuation date 2026-07-20 · Compared up to 2026-07-17, the last day with"
                            + " benchmark prices · Cost basis"), section);
            var overview = between(expanded(page), "<section id=\"overview\"", "<section id=\"performance\"");
            assertTrue(overview.contains("<dt>Compared up to</dt><dd>2026-07-17, the last day with benchmark prices</dd>"),
                            overview);
        }
    }

    @Test
    public void testComparisonStartsOnTheFirstDayWithBenchmarkPrices() throws Exception
    {
        // change comparison-start: the first trade is on 2023-03-06, the benchmark prices start on 2024-01-02
        var start = java.time.LocalDate.of(2024, 1, 2);
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 6);
            SyntheticPerformance.serveWindow(pp, 6, start);
            var env = new HashMap<String, String>();
            env.put(LensConfig.PP_URL, pp.baseUrl().toString());
            env.put(LensConfig.PP_TOKEN, TOKEN);
            env.put(LensConfig.EULERPOOL_API_KEY, KEY);
            env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
            env.put(LensConfig.CACHE_DIR, temp.resolve("cache").toString());
            env.put(LensConfig.OUTPUT_DIR, temp.resolve("out").toString());
            env.put(LensConfig.BENCHMARK, BENCHMARK);
            env.put(LensConfig.GOLD, LensConfig.NO_BENCHMARK);
            var settings = LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow();
            new LensRun(settings, new LensRun.Environment(
                            SyntheticPerformance.withBenchmark(new SyntheticProviders(), BENCHMARK, start,
                                            SyntheticPerformance.VALUATION),
                            Clock.fixed(Instant.parse("2026-07-20T08:00:00Z"), ZoneOffset.UTC), () -> {
                            })).run();
            // exactly one read of the compared window, with its instruments
            assertEquals(1, pp.requests().stream().filter(r -> r.path().contains("/performance/instruments?openingDate="
                            + start + "&closingDate=2026-07-20")).count());

            var page = Files.readString(temp.resolve("out").resolve(PageWriter.PAGE));
            var overview = between(expanded(page), "<section id=\"overview\"", "<section id=\"performance\"");
            var named = "<dt>Compared from</dt><dd>2024-01-02, the first day with benchmark prices; positions held then"
                            + " count at their value on that day</dd>";
            assertTrue(overview.contains(named), overview);
            // the range opens on the comparison start and says why; the Performance view keeps the whole history
            assertTrue(overview.contains("<h3 class=\"perf-period\">Since first trade<span class=\"perf-range\">2024-01-02 to 2026-07-20</span></h3>"
                            + "<p class=\"view-notice\">The comparison starts on this day because no benchmark prices exist earlier.</p>"), overview);
            var performancePage = performance(page);
            assertTrue(performancePage.contains("<h3 class=\"perf-period\">Since first trade<span class=\"perf-range\">2023-"), performancePage);
            assertTrue(performancePage.contains(Texts.PerformanceComparisonStartsLater), performancePage);
            var strategy = strategy(page);
            assertTrue(strategy.contains(named), strategy);
            // the Strategy view repeats the since-first-trade card: every lot held on the comparison start enters with
            // its value then; only the instrument with a trade warning is left out (change trade-mirror, D5)
            assertTrue(strategy.contains("Your purchases, sales and dividends mirrored in the benchmark"), strategy);
            assertTrue(strategy.contains("left out: 1 instrument for incomplete trade data"), strategy);
            assertTrue(strategy.contains("Extra taxes estimated from 2024-01-02, the comparison start"), strategy);
            assertFalse(strategy.contains(Texts.StrategyTaxTitle), strategy);
        }
    }

    @Test
    public void testComparisonStartIsNotNamedWhenThePricesCoverTheFirstTrade() throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 6);
            var page = run(pp, true);
            assertFalse(page.contains("Compared from"));
            assertFalse(page.contains(Texts.OverviewRangeFromBenchmark));
            assertFalse(page.contains(Texts.PerformanceComparisonStartsLater));
            assertFalse(page.contains("Extra taxes estimated from"));
            assertEquals(0, pp.requests().stream().filter(r -> r.path().contains("openingDate=2020-01-01")
                            || r.path().contains("openingDate=2020-01-02")).count());
        }
    }

    @Test
    public void testComparisonOnTheValuationDateIsNotNamed() throws Exception
    {
        var page = page(6, true);
        assertFalse(page.contains("Compared up to"));
    }

    @Test
    public void testSectionOrderAndTopBar() throws Exception
    {
        var page = page(12, true);
        var overview = page.indexOf("<section id=\"overview\"");
        var performance = page.indexOf("<section id=\"performance\" class=\"page-section\"><h2>Performance</h2>");
        var review = page.indexOf("<section id=\"review\"");
        var exposure = page.indexOf("<section id=\"exposure\"");
        var funds = page.indexOf("<section id=\"funds\"");
        var quality = page.indexOf("<section id=\"quality\"");
        assertTrue(overview > 0 && overview < performance && performance < review && review < exposure
                        && exposure < funds && funds < quality);
        var nav = between(page, "<nav class=\"sections\"", "</nav>");
        var links = Pattern.compile("data-view=\"([a-z]+)\"").matcher(nav);
        var ids = new ArrayList<String>();
        while (links.find())
            ids.add(links.group(1));
        assertEquals(List.of("overview", "performance", "strategy", "review", "exposure", "funds", "quality"), ids);
        assertEquals(1, page.split("<section id=\"performance\"").length - 1);
        // the period tabs are the toolbar of the Performance view, not of the bar
        var header = between(page, "<header", "</header>");
        assertFalse(header.contains("perf-tabs") || header.contains("role=\"tab\""));
        assertTrue(performance(page).contains("</details>\n<div class=\"toolbar needs-js\"><div class=\"tabs\" id=\"perf-tabs\""));
        assertFalse(performance(page).contains("id=\"grouping\"") || performance(page).contains("id=\"search\""));
    }

    @Test
    public void testWithBenchmarkShowsTheOneYearViewWithoutScripts() throws Exception
    {
        var page = page(12, true);
        var section = performance(page);

        // tabs: all four periods are available, 1 year is selected
        assertTrue(section.contains("id=\"perf-tab-ONE_YEAR\" data-period=\"ONE_YEAR\" aria-controls=\"perf-panel\""
                        + " aria-selected=\"true\" tabindex=\"0\""), section);
        for (var kind : List.of("YEAR_TO_DATE", "TWO_YEARS", "THREE_YEARS", "SINCE_FIRST_TRADE"))
            assertTrue(section.contains("data-period=\"" + kind + "\" aria-controls=\"perf-panel\" aria-selected=\"false\""));
        // 5 and 10 years would start before the first trade
        assertEquals(2, occurrences(between(section, "id=\"perf-tabs\"", "</div>"), " disabled"));
        assertTrue(section.contains("role=\"tablist\""));

        // the page without scripts: remove every script, the 1 year figures stay
        var noScript = page.replaceAll("(?s)<script.*?</script>", "");
        var visible = performance(noScript);
        assertTrue(visible.contains("<h3 class=\"perf-period\">1 year<span class=\"perf-range\">2025-07-20 to 2026-07-20"),
                        visible);
        assertTrue(variant(visible, "ONE_YEAR").contains("<dt>Time-weighted return</dt><dd><span><span class=\"up\">+5.37%</span></span>"), visible);
        // the 1 year variant is the visible default; the others are stacked below it in the same cell
        assertTrue(visible.contains("<div class=\"variant current\" data-period=\"ONE_YEAR\">"));
        // without scripts the sub-tab contents follow each other: the 1 year bridge and kinds and the open lots
        assertEquals(4, visible.split("class=\"variant current\"").length - 1);
        assertTrue(visible.contains("<div id=\"perf-panel\" class=\"stack\" role=\"tabpanel\""));
        assertTrue(variant(visible, "ONE_YEAR").contains("<dt>Money-weighted return</dt><dd><span><span class=\"up\">+6.10%</span></span>"), visible);
        assertTrue(visible.contains("<dt>Performance-driven change</dt>"));
        assertTrue(visible.contains("<dt>Benchmark return</dt>"));
        assertTrue(visible.contains("<dt>Excess return</dt>"));
        // "pp" carries its full name, and the excess names the two returns it comes from
        assertTrue(visible.contains(" <abbr title=\"percentage points\">pp</abbr></span>"));
        assertTrue(Pattern.compile("<dt>Excess return</dt><dd><span><span class=\"(?:up|down)\">[^<]+<abbr[^>]*>pp</abbr></span></span><details class=\"hint\">"
                        + "[\\s\\S]*?</details><small>before taxes: [+\u2212][0-9.]+% vs [+\u2212][0-9.]+%</small>").matcher(visible).find(), visible);
        assertTrue(visible.contains("data-id=\"bridge\""));
        assertTrue(visible.contains("data-id=\"instruments\""));
        // the rankings are in the Overview
        assertFalse(visible.contains("data-id=\"contributors\"") || visible.contains("data-id=\"excess\""));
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
        var head = Pattern.compile("<th[^>]*>(.*?)</th>").matcher(instruments);
        var heads = new ArrayList<String>();
        // the guide marks some names as links to their concept (change add-page-guide)
        while (head.find())
            heads.add(head.group(1).replaceAll("<[^>]+>", ""));
        // the figures a reader scans; the others are in the opened row (design D6)
        assertEquals(List.of("Instrument", "Return", "vs benchmark", "Contribution", "Volatility", "Max drawdown"), heads);
        assertTrue(instruments.contains("<th class=\"num bara sig\" title=\"Contribution\" data-sort=\"3\" tabindex=\"0\""
                        + " data-dir=\"desc\" aria-sort=\"descending\">Contribution</th>"), instruments);
        assertTrue(instruments.startsWith("<table class=\"perf\" data-id=\"instruments\" style=\"min-width:calc("));
        var classes = Pattern.compile("<th class=\"([^\"]*)\"").matcher(instruments);
        var kinds = new ArrayList<String>();
        while (classes.find())
            kinds.add(classes.group(1));
        assertEquals(List.of("name", "num pct", "num pp sig", "num bara sig", "num pct", "num pct"), kinds);

        // held instruments, sorted by contribution; the sold ones in a group of their own, also sorted
        var main = between(instruments, "<tbody>", "</tbody>");
        var sold = between(instruments, "<tbody class=\"sold\">", "</tbody>");
        assertTrue(sold.startsWith("<tbody class=\"sold\"><tr class=\"group\"><td colspan=\"6\">Sold in this period</td></tr>"), sold);
        var held = dataRows(main);
        var gone = dataRows(sold);
        assertEquals(40, held.size() + gone.size());
        assertFalse(gone.isEmpty());
        for (var rows : List.of(held, gone))
            for (int i = 1; i < rows.size(); i++)
                assertTrue(number(rows.get(i - 1).get(3)).compareTo(number(rows.get(i).get(3))) >= 0, "descending at " + i);
        for (var row : gone)
            assertTrue(row.get(0).matches(".*sold( \\d{4}-\\d{2}-\\d{2})?.*"), row.get(0));
        assertFalse(main.contains("<span class=\"mark\">sold"));

        var fixed = rows(between(instruments, "<tbody class=\"fixed\">", "</tbody>"));
        assertEquals(List.of("Cash and other", "Total"), fixed.stream().map(r -> r.get(0)).toList());
        // the total equals the performance-driven change of the bridge
        var bridge = rows(table(section, "bridge"));
        var change = bridge.stream().filter(r -> r.get(0).equals("Performance-driven change")).findFirst().orElseThrow();
        assertEquals(number(change.get(1)), number(fixed.get(1).get(3)));
        // every instrument row opens in place to the other figures, one per line
        assertEquals(held.size(), occurrences(main, "<tr class=\"detail\"><td class=\"dtext\" colspan=\"6\">"));
        var detail = between(main, "<td class=\"dtext\" colspan=\"6\">", "</td>");
        for (var label : List.of("Currency part: ", "Dividends: ", "Costs: ", "Benchmark over the holding window: ", "Money excess before taxes: "))
            assertTrue(detail.contains(label), label + detail);
        assertEquals(4, detail.split("\n").length - 1, detail);
        // markers: short holding, incomplete lot data; signals as one count chip in the name cell
        for (var mark : List.of("short holding", "incomplete lot data"))
            assertTrue(instruments.contains("<span class=\"mark\">" + mark + "</span>"), mark);
        assertTrue(Pattern.compile("<td class=\"name\"[^>]*><a class=\"chip count\" [^>]*>[0-9]+ signals?</a>").matcher(instruments).find());
        assertFalse(instruments.contains("class=\"chips\""));
    }

    @Test
    public void testValueBridgeAddsUpInEveryPeriod() throws Exception
    {
        var section = performance(page(30, true));
        var line = Pattern.compile("<p class=\"table-unit\">EUR ([0-9,.]+) on (\\d{4}-\\d{2}-\\d{2}) \u2192 EUR ([0-9,.]+) on "
                        + "(\\d{4}-\\d{2}-\\d{2})</p>");
        for (var kind : PERIODS)
        {
            var variant = sub(section, "bridge", kind);
            // the heading line holds the opening and the closing value with their dates
            var m = line.matcher(variant);
            assertTrue(m.find(), variant);
            var opening = number(m.group(1));
            var closing = number(m.group(3));
            BigDecimal deposits = null, change = null, valueChange = null, parts = BigDecimal.ZERO;
            for (var row : bridgeRows(table(variant, "bridge", true)))
            {
                var value = number(row.get(2));
                switch (row.get(0))
                {
                    case "split" -> deposits = value;
                    case "sub" -> change = value;
                    case "total" -> valueChange = value;
                    default -> parts = parts.add(value);
                }
            }
            assertEquals(0, change.compareTo(parts), kind + ": the parts add up to the performance-driven change");
            assertEquals(0, change.add(deposits).compareTo(valueChange), kind + ": change and deposits are the change in value");
            assertEquals(0, opening.add(valueChange).compareTo(closing), kind + ": opening plus the change in value is closing");
        }
    }

    @Test
    public void testEveryPeriodIsRenderedOnTheServer() throws Exception
    {
        var page = page(30, true);
        var section = performance(page);
        // only the default period is markup; the others are placeholders the script fills from perf-data (D2)
        var raw = between(page, "<section id=\"performance\"", "<section id=\"review\"");
        assertTrue(page.contains("id=\"perf-data\""));
        for (var kind : PERIODS)
            assertEquals(!kind.equals("ONE_YEAR"), raw.contains("data-period=\"" + kind + "\" data-lazy=\"perf\""), kind);
        // key figures with instruments, bridge and kinds: one variant each per period, and the open lots once
        assertEquals(5 + 5 + 5 + 1, occurrences(section, "<div class=\"variant"));
        var ids = new ArrayList<String>();
        var withTable = Pattern.compile("id=\"perf-([A-Z_]+)-instruments\"").matcher(raw);
        while (withTable.find())
            ids.add(withTable.group(1));
        assertEquals(List.of("ONE_YEAR"), ids);
        for (var kind : PERIODS)
        {
            var variant = variant(section, kind);
            assertTrue(variant.startsWith("<div class=\"variant" + (kind.equals("ONE_YEAR") ? " current" : "")
                            + "\" data-period=\"" + kind + "\">"), kind);
            // key figures, instrument rows and the sub-tab tables of the period are all in the static page
            assertTrue(variant.contains("<dt>Time-weighted return</dt>"), kind);
            if (kind.equals("ONE_YEAR"))
                assertTrue(rows(between(table(variant, "instruments", true), "<tbody>", "</tbody>")).size() > 0, kind);
            assertTrue(sub(section, "bridge", kind).contains("data-id=\"bridge\""), kind);
            assertTrue(sub(section, "kinds", kind).contains("data-id=\"kinds\""), kind);
            // the contributors and the differences are in the Overview, one variant per period
            var ov = variant(overview(page), kind);
            assertTrue(ov.contains("data-id=\"contributors\"") && ov.contains("data-id=\"excess\""), kind);
        }
        // the labels of the periods differ, so each variant carries its own heading
        assertTrue(variant(section, "THREE_YEARS").contains("<h3 class=\"perf-period\">3 years<span"));
        assertEquals(1, occurrences(section, "id=\"perf-lots\""));
        // the sub-tabs, the selection of which applies to every period
        assertTrue(section.contains("<div class=\"tabs needs-js\" id=\"perf-subtabs\" role=\"tablist\""));
        assertTrue(section.contains("id=\"perf-sub-bridge\" data-sub=\"bridge\" aria-controls=\"perf-subpanel\" aria-selected=\"true\""));
        for (var name : List.of("kinds", "lots"))
            assertTrue(section.contains("id=\"perf-sub-" + name + "\" data-sub=\"" + name + "\""), name);
        // the stack keeps the height of its tallest variant: one grid cell, inactive variants hidden
        var css = css(page);
        assertTrue(css.contains(".stack>.variant{grid-area:1/1;min-width:0;visibility:hidden}"));
        assertTrue(css.contains(".stack>.variant.current{visibility:visible}"));
    }

    @Test
    public void testOverviewShowsFiguresContributorsSignalsAndExposures() throws Exception
    {
        var page = page(40, true);
        var ov = overview(page);
        var one = variant(ov, "ONE_YEAR");
        assertTrue(one.contains("<h3 class=\"perf-period\">1 year<span class=\"perf-range\">"), one);
        // key figures: the securities value, the performance-driven change and the number of signals, each a link
        assertTrue(one.contains("<dt><a href=\"#exposure\" data-view=\"exposure\">Securities value</a></dt>"), one);
        assertTrue(one.contains("<dt><a href=\"#performance\" data-view=\"performance\">Performance-driven change</a></dt>"));
        var signals = occurrences(review(page), "<details class=\"signal\"");
        assertTrue(one.contains("<dt><a href=\"#review\" data-view=\"review\">Signals</a></dt><dd><span>" + signals + "</span>"), one);
        for (var kind : PERIODS)
        {
            var v = variant(ov, kind);
            // lift and drag against the benchmark comes before the contributors
            assertTrue(v.indexOf("data-id=\"excess\"") >= 0 && v.indexOf("data-id=\"excess\"") < v.indexOf("data-id=\"contributors\""), kind);
            var contributors = table(v, "contributors", true);
            assertTrue(rows(contributors).size() >= 1 && rows(contributors).size() <= 10, kind);
            // a heading is text; its view link is a control of its own
            assertTrue(v.contains("<h3>Largest contributors<details class=\"hint\">"), kind);
            assertTrue(v.contains("<a class=\"to-view\" href=\"#performance\" data-view=\"performance\">Performance</a></h3>"), kind);
            assertTrue(v.contains("<h3>What lifts and drags against the benchmark<details class=\"hint\">"), kind);
        }
        // the first five signals lead to their signals in the Review view
        var list = between(ov, "<ul class=\"signals\">", "</ul>");
        var n = occurrences(list, "<li>");
        assertTrue(n >= 1 && n <= 5, list);
        assertEquals(n, occurrences(list, "data-signal=\""));
        // names are content, not headings: no bold in the list (change lead-card-look, D6)
        assertFalse(list.contains("<b>"), list);
        assertEquals(n, occurrences(list, "</a><small>"));
        assertTrue(ov.contains("<h3>Signals<a class=\"to-view\" href=\"#review\" data-view=\"review\">Signals</a></h3>"));
        // the five largest exposures and the data quality line, each leading to its view
        var exposures = table(ov, "exposures", true);
        assertTrue(rows(exposures).size() >= 1 && rows(exposures).size() <= 5);
        assertTrue(ov.contains("<h3>Largest companies<a class=\"to-view\" href=\"#exposure\" data-view=\"exposure\">Breakdown</a></h3>"));
        assertTrue(ov.contains("<a class=\"chip quality-line") && ov.contains("data-view=\"quality\""));
        assertTrue(exposures.startsWith("<table class=\"perf\" data-id=\"exposures\" style=\"min-width:calc("));
        assertTrue(exposures.contains("<th class=\"name\"") && exposures.contains("<th class=\"num bara\"")
                        && exposures.contains("<th class=\"num pct\""));
        // an amount is in euros, not cents: its share of the securities value is the share the row shows
        var securities = java.util.regex.Pattern.compile(">Securities value</a></dt><dd><span>EUR ([\\d,.]+)</span>")
                        .matcher(ov);
        assertTrue(securities.find(), "securities value");
        var value = new java.math.BigDecimal(securities.group(1).replace(",", ""));
        var cells = java.util.regex.Pattern.compile(
                        "<td class=\"num bara bar\"[^>]*>([\\d,.]+)</td><td class=\"num pct\">([\\d.]+)%</td>")
                        .matcher(exposures);
        assertTrue(cells.find(), exposures);
        var amount = new java.math.BigDecimal(cells.group(1).replace(",", ""));
        var share = amount.movePointRight(2).divide(value, 2, java.math.RoundingMode.HALF_UP);
        assertEquals(new java.math.BigDecimal(cells.group(2)), share, exposures);
    }

    @Test
    public void testOverviewLeadsWithThePortfolioAgainstTheBenchmark() throws Exception
    {
        var ov = overview(page(40, true));
        for (var kind : PERIODS)
        {
            var v = variant(ov, kind);
            // the lead card comes first and compares in money with the cash flows mirrored in the benchmark: before
            // taxes, with the figure after taxes as the second row of its table when a rate is known (trade-mirror D7)
            var lead = between(v, "<div class=\"lead", "<div class=\"summary");
            assertTrue(v.indexOf("<div class=\"lead") < v.indexOf("<div class=\"summary"), kind);
            // the verdict names the money and the points at the same weight (change lead-card-layout, D1.1)
            // the synthetic history has no 36 monthly intervals, so there is no usual swing and no level: the card stays plain
            // and says why (change add-excess-levels, spec "No level without a usual swing")
            var m = Pattern.compile("^<div class=\"lead\" data-guide=\"lead\"><div class=\"verdict\">(Ahead of|Behind) the"
                            + " benchmark by EUR [0-9,.]+ and [0-9.]+ (<a class=\"term\"[^>]*>)?<abbr title=\"percentage points\">pp</abbr>"
                            + "(</a>)? before taxes<details class=\"hint\">")
                            .matcher(lead);
            assertTrue(m.find(), lead);
            assertTrue(lead.contains("<p class=\"vs level-note\">The history is too short to judge the size of the gap: at least 36 months are needed.</p>"), lead);
            assertFalse(lead.contains("<figure class=\"scale\""), lead);
            // the parts in reading order: scope, table, lists, sources
            var scope = lead.indexOf("<p class=\"vs\">Your purchases, sales and dividends mirrored in the benchmark");
            var table = lead.indexOf("<table class=\"lead-compare\">");
            var sources = lead.indexOf("<dl class=\"lead-sources\">");
            assertTrue(scope > 0 && table > scope && sources > table, lead);
            var why = lead.indexOf("<div class=\"lead-why\">");
            if (why >= 0)
                assertTrue(why > table && why < sources, lead);
            var compare = between(lead, "<table class=\"lead-compare\">", "</table>");
            // the guide marks the benchmark as a concept on the first card (change add-page-guide)
            assertTrue(compare.replaceAll("<a class=\"term\"[^>]*>(Benchmark)</a>", "$1")
                            .contains("<th>Your portfolio</th><th>Benchmark</th><th colspan=\"2\">Difference</th>"), compare);
            // fixed columns from the width tokens: money and points each have their own
            assertTrue(compare.contains("<table class=\"lead-compare\"><colgroup><col><col class=\"pct\"><col class=\"pct\"><col class=\"amt\"><col class=\"pp\"></colgroup>"), compare);
            var row = "<td>[+\u2212][0-9.]+%</td><td>[+\u2212][0-9.]+%</td><td class=\"money\"><span class=\"(good up|bad down|even)\">EUR [+\u2212]?[0-9,.]+</span>"
                            + "</td><td class=\"pp\"><span class=\"(good up|bad down|even)\">[+\u2212][0-9.]+ <abbr";
            assertTrue(Pattern.compile("<tr><th scope=\"row\">Before taxes</th>" + row).matcher(compare).find(), compare);
            if (!lead.contains("No tax rate could be taken"))
            {
                assertTrue(Pattern.compile("<tr class=\"alt\"><th scope=\"row\">After taxes <span class=\"rate\">[0-9.]+%</span>"
                                + "<details class=\"hint\">[\\s\\S]*?</details></th>" + row).matcher(compare).find(), compare);
                assertTrue(compare.indexOf("Before taxes") < compare.indexOf("After taxes"), compare);
                assertTrue(Pattern.compile("<dt>Tax rate</dt><dd>[0-9.]+%, ([A-Za-z0-9% ]+, matched from your bookings|from your bookings|set with LENS_TAX_RATE)")
                                .matcher(lead).find(), lead);
            }
            else
            {
                assertFalse(compare.contains("After taxes"), compare);
                assertTrue(lead.contains("<p class=\"vs alt\">Before taxes. No tax rate could be taken from your bookings"), lead);
            }
            // the sources: the benchmark by name and identifier, the figures as Portfolio Performance shows them
            assertTrue(Pattern.compile("<dt>Benchmark</dt><dd><span class=\"bench\">([^<\u00b7]+ \u00b7 )?" + BENCHMARK
                            + "</span>, price return</dd>").matcher(lead).find(), lead);
            assertTrue(Pattern.compile("<dt>In Portfolio Performance</dt><dd>TTWROR [+\u2212][0-9.]+%( \u00b7 IRR [+\u2212][0-9.]+%)? "
                            + "\u00b7 after taxes and fees</dd>").matcher(lead).find(), lead);
            // the drags and lifts are the values of the ranking below, up to three each, in the state colours
            if (why >= 0)
            {
                var lists = between(lead, "<div class=\"lead-why\">", "</div><p class=\"table-unit\">");
                var ranking = table(v, "excess", true);
                for (var list : lists.split("<p class=\"lead-h\">"))
                {
                    if (!list.contains("<li>"))
                        continue;
                    var cost = list.startsWith("Cost the most against the benchmark");
                    assertTrue(cost || list.startsWith("Helped the most against the benchmark"), list);
                    var items = Pattern.compile("<li><span>([^<]+)</span><span class=\"(good|bad) (?:up|down)\">([+\u2212])").matcher(list);
                    var count = 0;
                    while (items.find())
                    {
                        count++;
                        assertTrue(ranking.contains(items.group(1)), items.group(1));
                        assertEquals(cost ? "bad" : "good", items.group(2), list);
                        assertEquals(cost ? "\u2212" : "+", items.group(3), list);
                    }
                    assertTrue(count >= 1 && count <= 3, list);
                }
                assertTrue(lead.contains("<p class=\"table-unit\">Money excess in EUR, before taxes</p>"), lead);
            }
        }
        assertTrue(ov.contains("<div class=\"lead-why\">"), "no period names drags or lifts");
        // the Performance figures name their basis
        var perf = variant(performance(page(40, true)), "ONE_YEAR");
        assertTrue(perf.contains("<small>after taxes and fees</small>"), perf);
        assertTrue(perf.contains(BENCHMARK + ", price, before taxes</small>"), perf);
    }

    @Test
    public void testOverviewShowsTheReturnsOfEveryPeriod() throws Exception
    {
        var ov = overview(page(40, true));
        var one = variant(ov, "ONE_YEAR");
        var block = between(one, "<div class=\"perf-block periods\">", "</div></div>");
        // one row per period in the order of the tabs; the selected one is marked
        assertTrue(block.contains("<h3>Returns per period<details class=\"hint\">"), block);
        // every period of the tabs, the ones not available as muted rows
        assertEquals(7, occurrences(block, "<div class=\"pr"), block);
        assertEquals(1, occurrences(block, "<div class=\"pr cur\"><span class=\"pl\">1 year</span>"), block);
        // each bar is one element with a text equivalent, and the values stand beside it
        assertTrue(Pattern.compile("<span class=\"pb\" role=\"img\" aria-label=\"1 year: portfolio [+\u2212][0-9.]+%, "
                        + "benchmark [+\u2212][0-9.]+%\" style=\"background-image:").matcher(block).find(), block);
        assertTrue(block.contains("<span style=\"--lc:var(--c-bench)\">Benchmark</span>"), block);
    }

    @Test
    public void testOverviewWithoutBenchmarkStatesHowToSetOne() throws Exception
    {
        var ov = overview(page(12, false));
        var one = variant(ov, "ONE_YEAR");
        assertFalse(one.contains("Excess return") || one.contains("data-id=\"excess\""), one);
        // the lead card shows the return and how to set a benchmark
        assertTrue(one.contains("<p class=\"verdict\">Time-weighted return "), one);
        assertTrue(one.contains("<p class=\"vs\">The benchmark is turned off with LENS_BENCHMARK=none."), one);
        assertTrue(one.contains("data-id=\"contributors\"") && ov.contains("data-id=\"exposures\""));
    }

    @Test
    public void testSubTabsAreNotInTheAddressWithoutScriptsAndOnlyOnePeriodShows() throws Exception
    {
        var page = page(12, false);
        var section = performance(page);
        // no benchmark: no open lots sub-tab and no lots variant
        assertFalse(section.contains("data-sub=\"lots\""));
        assertTrue(section.contains("data-sub=\"bridge\"") && section.contains("data-sub=\"kinds\""));
        // the contributor lists are gone from the Performance view
        assertFalse(section.contains("data-id=\"contributors\""));
        var css = css(page);
        assertTrue(css.contains("html:not(.js) .stack>.variant:not(.current){display:none}"));
    }

    @Test
    public void testEveryIdOfThePageIsUnique() throws Exception
    {
        // benchmark, every period, built ones included, and signals: the variants of a period must not repeat ids
        var page = expanded(page(40, true)).replaceAll("(?s)<script.*?</script>", "").replaceAll("(?s)<style.*?</style>", "");
        var seen = new java.util.HashSet<String>();
        var duplicates = new ArrayList<String>();
        var ids = Pattern.compile("\\sid=\"([^\"]*)\"").matcher(page);
        int count = 0;
        while (ids.find())
        {
            count++;
            if (!seen.add(ids.group(1)))
                duplicates.add(ids.group(1));
        }
        assertTrue(count > 100, "ids " + count);
        assertEquals(List.of(), duplicates);
        // the ids that the links and the script target exist exactly once
        for (var kind : PERIODS)
            for (var id : List.of("perf-" + kind + "-bridge", "perf-" + kind + "-kinds",
                            "perf-ov-" + kind + "-contributors", "perf-ov-" + kind + "-excess"))
                assertTrue(seen.contains(id), id);
    }

    @Test
    public void testNamesTruncateWithTheFullNameInTheTitle() throws Exception
    {
        var page = page(40, true);
        var section = performance(page);
        var instruments = table(section, "instruments");
        var main = between(instruments, "<tbody>", "</tbody>");
        assertTrue(Pattern.compile("<td class=\"name\" data-v=\"([^\"]+)\" title=\"\\1\"><details><summary>\\1</summary></details></td>")
                        .matcher(main).find(), main);
        // a name with markers keeps them outside the truncated part
        assertTrue(Pattern.compile("<td class=\"name\" data-v=\"([^\"]+)\" title=\"\\1\">(<span class=\"mark\">[^<]+</span>)+"
                        + "<details><summary>\\1</summary></details></td>").matcher(main).find());
        var css = css(page);
        assertTrue(css.contains("table.perf td.name .mark,table.perf td.name .chip.count{float:right;"));
        assertTrue(css.contains("table.perf td.name>details>summary{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"));
        assertTrue(css.contains("table.perf td{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"));
    }

    @Test
    public void testLargestContributorsDoNotRankShortHoldings() throws Exception
    {
        var page = page(40, true);
        var section = overview(page);
        var instruments = dataRows(between(table(performance(page), "instruments"), "<tbody>", "</tbody>"));
        var shortHoldings = instruments.stream().filter(r -> r.get(0).contains("short holding")).map(r -> r.get(0)
                        .replace("short holding", "").replace("sold", "").trim()).toList();
        assertFalse(shortHoldings.isEmpty());
        var contributors = table(section, "contributors");
        var rows = rows(contributors);
        assertTrue(rows.size() >= 1 && rows.size() <= 10);
        for (var name : shortHoldings)
        {
            assertFalse(contributors.contains(">" + name + "<"), name);
            assertFalse(table(section, "excess").contains(">" + name + "<"), name);
        }
        // the list runs from the largest gain to the largest loss, each with a bar coloured by its sign
        var amounts = rows.stream().map(r -> number(r.get(1))).toList();
        for (int i = 1; i < amounts.size(); i++)
            assertTrue(amounts.get(i - 1).compareTo(amounts.get(i)) >= 0);
        // the figure in the colour of its sign (guide "Meaning markers")
        var bars = Pattern.compile("<td class=\"num bara sig bar\" style=\"--z:[0-9.]+%;--a:[0-9.]+%;--b:[0-9.]+%;--bc:var\\(--c-(pos|neg)\\)\">(?:<span class=\"(?:up|down)\">)?([^<]+)(?:</span>)?</td>")
                        .matcher(contributors);
        int barred = 0;
        while (bars.find())
        {
            assertEquals(bars.group(1).equals("neg"), bars.group(2).startsWith("\u2212"), bars.group(2));
            barred++;
        }
        assertEquals(rows.size(), barred);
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
        assertTrue(table(section, "instruments").contains("<th class=\"num pct\" title=\"Max drawdown\""));
        assertTrue(section.contains("<p class=\"view-notice\">The benchmark is turned off with LENS_BENCHMARK=none. Set LENS_BENCHMARK to the ISIN of an ETF"),
                        section);
        assertFalse(section.contains("data-sort=\"8\""));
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
            // the Overview states it, and still shows the value, the largest exposures and the data quality line
            var ov = overview(page);
            assertTrue(ov.contains("<p class=\"empty\">There is no performance to show yet: the file contains no trade.</p>"));
            assertFalse(ov.contains("class=\"stack\""));
            assertTrue(ov.contains("Securities value") && ov.contains("data-id=\"exposures\"") && ov.contains("quality-line"));
            assertFalse(page.contains("id=\"perf-data\""));
            // the Review section lists the performance and lot kinds as not evaluated
            var review = between(page, "<section id=\"review\"", "<section id=\"exposure\"");
            for (var group : List.of("behind-benchmark", "lot-at-loss", "costs-vs-result"))
            {
                var card = between(review, "id=\"review-group-" + group + "\"", "</section>");
                assertTrue(card.contains("<p class=\"empty-kinds\">") && card.contains(": the file contains no trades."),
                                group + " " + card);
            }
            for (var label : List.of("Behind benchmark", "Behind portfolio", "Return for risk", "Lot at loss",
                            "Costs vs result"))
                assertTrue(review.contains(label), label);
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
            assertTrue(Pattern.compile("<p class=\"view-notice\">[^<]*3 years: not available, the period would start before"
                            + " the first trade\\.[^<]*</p>").matcher(section).find(), section);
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
    public void testReplaceTableNamesTheAssumedReturn() throws Exception
    {
        // change switch-break-even: the table names the benchmark return it assumes; the synthetic funds are at a loss,
        // so a switch costs no tax and the break-even is 0.00% without a sign (spec "No gain to tax"). The negative
        // break-even of a fund with a gain is covered by StrategyCheckTest.
        var section = strategy(page(40, true));
        assertTrue(section.contains("break-even at a benchmark return of"), section);
        var replace = table(section, "replace", true);
        var rows = dataRows(replace);
        assertFalse(rows.isEmpty(), replace);
        for (var row : rows)
            assertEquals(List.of("0.00", "0.00%", "0.00%"), List.of(row.get(2), row.get(4), row.get(5)), row.toString());
    }

    @Test
    public void testRiskBudgetCardAndBenchmarkComposition() throws Exception
    {
        // change risk-budget: the card after the evidence table, the benchmark's largest constituent read once and kept
        var leader = temp.resolve("cache").resolve("benchmark-leader.json");
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 40);
            var requests = new ArrayList<String>();
            var page = run(pp, java.util.Map.of(LensConfig.LIMIT_COMPANY, "1"), requests);
            var strategy = strategy(page);
            var card = between(strategy, "Risk budget", "</table>");
            assertTrue(strategy.indexOf(Texts.StrategyEvidenceTitle) < strategy.indexOf("Risk budget"), strategy);
            for (var label : List.of("Largest drop", "Distance from the benchmark (tracking error)", "Largest single company"))
                assertTrue(card.contains(label), label + " " + card);
            // spec "Above the limit": the largest company is above a limit of 1%, the other limits are not set
            assertTrue(Pattern.compile("<tr class=\"over\">[\\s\\S]*?<span class=\"mark\">above your limit</span>")
                            .matcher(card).find(), card);
            assertTrue(card.contains("<span class=\"mark\">approximate</span>"), card);
            assertEquals(2, card.split(">not set<", -1).length - 1, card);
            assertTrue(card.contains(">1.00%<"), card);
            // the benchmark's largest constituent from its own composition (spec "First read")
            assertTrue(strategy.contains("largest company: Apple."), strategy);
            assertTrue(card.contains("<td class=\"num pct\">40.00%</td>"), card);
            assertTrue(Files.readString(leader).contains("\"name\":\"Apple\""));
            // spec "Kept answer": a recalculation with another limit asks no composition of the benchmark again
            var again = new ArrayList<String>();
            run(pp, java.util.Map.of(LensConfig.LIMIT_COMPANY, "2"), again);
            assertEquals(0, holdingsOf(again, BENCHMARK), again.toString());
            // spec "No confirmation": nothing is requested and the kept answer is deleted
            var unconfirmed = new ArrayList<String>();
            run(pp, java.util.Map.of(LensConfig.LOCAL_STORAGE_CONFIRMED, "false"), unconfirmed);
            assertEquals(0, holdingsOf(unconfirmed, BENCHMARK), unconfirmed.toString());
            assertFalse(Files.exists(leader));
        }
    }

    @Test
    public void testNoRiskBudgetWithoutBenchmark() throws Exception
    {
        // spec "No benchmark"
        assertFalse(strategy(page(6, false)).contains("Risk budget"));
    }

    @Test
    public void testStrategyHasNoRecommendationWords() throws Exception
    {
        // spec "Measurements and conditions only": the stricter list of the Signals view, the notice names it once
        var words = Pattern.compile("\\b(buy|sell|hold|reduce|increase|rebalance|should|consider|avoid|recommend\\w*|"
                        + "advice|advise|switch|invest|good|bad|poor|best|worst|weak|strong)\\b",
                        Pattern.CASE_INSENSITIVE);
        for (var field : Texts.class.getFields())
        {
            if (!Modifier.isStatic(field.getModifiers()) || !field.getName().startsWith("Strategy")
                            || field.getName().equals("StrategyNotice"))
                continue;
            var text = (String) field.get(null);
            assertFalse(words.matcher(text).find(), field.getName() + ": " + text);
            assertFalse(text.contains("\u2014"), field.getName() + " has an em dash");
        }
        assertTrue(Texts.StrategyNotice.contains("not recommendations"));

        var section = strategy(page(40, true));
        assertTrue(section.contains(Texts.StrategyCostTitle), section);
        var text = section.replace(Texts.StrategyNotice, "").replaceAll("<[^>]*>", " ")
                        .replaceAll("Synthetic [A-Za-z0-9 -]*", " ");
        var found = words.matcher(text);
        assertEquals(null, found.find() ? found.group() : null);
    }

    @Test
    public void testEveryPeriodShowsTheSameKeyFigures() throws Exception
    {
        // spec "Same key figures in every period": the same tiles in the same places, a missing figure muted
        var section = performance(page(40, true));
        List<String> first = null;
        for (var kind : PERIODS)
        {
            var labels = new ArrayList<String>();
            var m = Pattern.compile("<dt>([^<]+)</dt>").matcher(between(variant(section, kind), "<div class=\"summary", "</dl>"));
            while (m.find())
                labels.add(m.group(1));
            if (first == null)
                first = labels;
            assertEquals(first, labels, kind);
        }
        assertEquals(5, first.size(), first.toString());
        assertFalse(section.contains("<p class=\"view-notice\">No benchmark is shown for this period"));
    }

    @Test
    public void testStatusLineKeepsItsHintInline() throws Exception
    {
        // a details element closes an open p, so the hint would drop onto a line of its own; the line is a div
        var section = performance(page(6, true));
        assertTrue(Pattern.compile("<div class=\"status perf-status\"><div class=\"status-line\">[^<]*<details class=\"hint\">")
                        .matcher(section).find());
        assertFalse(section.contains("<p class=\"status-line\">"));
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
        assertEquals(5 + 5 + 5 + 1, occurrences(performance(page), "<div class=\"variant"));
        assertEquals(5, occurrences(overview(page), "<div class=\"variant"));
        assertTrue(bytes < 3_000_000, "page size " + bytes);
        assertTrue(elements < 30_000, "elements " + elements);
        var instruments = table(performance(page), "instruments");
        assertEquals(200, dataRows(between(instruments, "<tbody>", "</tbody>")).size()
                        + (instruments.contains("<tbody class=\"sold\">") ? dataRows(between(instruments, "<tbody class=\"sold\">", "</tbody>")).size() : 0));
    }

    @Test
    public void testSamplePageForTheBrowser() throws Exception
    {
        var page = page(24, true);
        // scratch/ is private and ignored by Git; the sample is for a look in a browser
        var scratch = Path.of("scratch");
        if (Files.isDirectory(scratch))
            Files.writeString(scratch.resolve("perf-sample.html"), page);
        assertTrue(page.contains("class=\"stack\""));
    }

    /** A table cell with its attributes and its text. */
    private record Td(String attrs, String text)
    {
        boolean bar()
        {
            return attrs.matches("class=\"[^\"]* bar\".*");
        }

        String style()
        {
            var m = Pattern.compile("style=\"([^\"]*)\"").matcher(attrs);
            return m.find() ? m.group(1) : "";
        }

        Double property(String name)
        {
            var m = Pattern.compile("--" + name + ":([0-9.]+)%").matcher(style());
            return m.find() ? Double.valueOf(m.group(1)) : null;
        }

        /** The first number of the text, or null. */
        Double value()
        {
            var m = Pattern.compile("[−+-]?\\d[\\d,]*(?:\\.\\d+)?").matcher(text);
            return m.find() ? Double.valueOf(m.group().replace("−", "-").replace(",", "").replace("+", ""))
                            : null;
        }
    }

    private record Tr(String cls, List<Td> cells)
    {
    }

    private static List<Tr> trs(String table)
    {
        var rows = new ArrayList<Tr>();
        var tr = Pattern.compile("<tr( class=\"([a-z]+)\")?>([\\s\\S]*?)</tr>").matcher(table);
        while (tr.find())
        {
            var cells = new ArrayList<Td>();
            var td = Pattern.compile("<td ([^>]*)>([\\s\\S]*?)</td>").matcher(tr.group(3));
            while (td.find())
                cells.add(new Td(td.group(1), td.group(2).replaceAll("<[^>]*>", "").trim()));
            if (!cells.isEmpty())
                rows.add(new Tr(tr.group(2) == null ? "" : tr.group(2), cells));
        }
        return rows;
    }

    private static double centre(Td mark)
    {
        return (mark.property("a") + mark.property("b")) / 2;
    }

    @Test
    public void testBridgeIsAWaterfallInEveryPeriod() throws Exception
    {
        var section = performance(page(40, true));
        for (var kind : PERIODS)
        {
            var rows = trs(table(sub(section, "bridge", kind), "bridge", true));
            assertTrue(rows.size() >= 4, kind);
            // the last row is the change in value from zero; opening and closing are not drawn
            var last = rows.get(rows.size() - 1);
            assertEquals("total", last.cls(), kind);
            assertEquals("Change in value", last.cells().get(0).text(), kind);
            var changeAt = -1;
            for (int i = 0; i < rows.size(); i++)
                if (rows.get(i).cls().equals("sub"))
                    changeAt = i;
            assertTrue(changeAt >= 1, kind);
            assertEquals("split", rows.get(changeAt + 1).cls(), kind);
            assertTrue(rows.get(changeAt + 1).cells().get(1).style().contains("--bc:var(--muted)"), kind);
            // every bar starts where the previous one ended, from the zero line
            var zero = rows.get(0).cells().get(1).property("z");
            assertTrue(zero != null, kind);
            var end = zero;
            for (int i = 0; i < changeAt; i++)
                end = step(rows.get(i).cells().get(1), end, kind + " part " + rows.get(i).cells().get(0).text());
            var afterChange = step(rows.get(changeAt).cells().get(1), zero, kind + " change");
            assertEquals(end, afterChange, 0.7, kind + " parts end where the change ends");
            var afterDeposits = step(rows.get(changeAt + 1).cells().get(1), afterChange, kind + " deposits");
            var valueChange = step(last.cells().get(1), zero, kind + " change in value");
            assertEquals(afterDeposits, valueChange, 0.7, kind + " deposits end where the change in value ends");
        }
    }

    /** Checks that a step bar starts at {@code from} and returns where it ends. Bars at the minimum width are lenient. */
    private static double step(Td cell, double from, String what)
    {
        assertTrue(cell.bar(), what);
        var a = cell.property("a");
        var b = cell.property("b");
        var up = cell.style().contains("--bc:var(--c-neg)") ? false : cell.value() == null || cell.value() >= 0;
        if (b - a <= 0.55)
            return up ? a : b;
        assertEquals(from, up ? a : b, 0.2, what + " " + cell.style());
        return up ? b : a;
    }

    @Test
    public void testInstrumentRowsHaveBarsColouredBySign() throws Exception
    {
        for (var benchmark : List.of(true, false))
        {
            var instruments = table(performance(page(40, benchmark)), "instruments");
            var main = trs(between(instruments, "<tbody>", "</tbody>").replaceAll("<tr class=\"detail\">[\\s\\S]*?</tr>", ""));
            assertFalse(main.isEmpty());
            int barred = 0;
            for (var row : main)
            {
                var columns = benchmark ? List.of(3) : List.of(2);
                for (var column : columns)
                {
                    var cell = row.cells().get(column);
                    if (cell.value() == null)
                    {
                        assertFalse(cell.bar(), cell.text());
                        continue;
                    }
                    assertTrue(cell.bar(), row.cells().get(0).text() + " column " + column + ": " + cell.attrs());
                    barred++;
                    var expected = cell.text().startsWith("−") || cell.text().startsWith("-") ? "--c-neg"
                                    : "--c-pos";
                    if (cell.value() != 0)
                        assertTrue(cell.style().endsWith("--bc:var(" + expected + ")"), cell.text() + " " + cell.style());
                }
                assertFalse(row.cells().get(1).bar());
            }
            assertTrue(barred > 0);
            var fixed = trs(between(instruments, "<tbody class=\"fixed\">", "</tbody>"));
            assertEquals(2, fixed.size());
            assertEquals("Cash and other", fixed.get(0).cells().get(0).text());
            for (var row : fixed)
                for (var cell : row.cells())
                {
                    assertFalse(cell.bar(), row.cells().get(0).text() + " " + cell.attrs());
                    assertFalse(cell.attrs().contains("--a:"), cell.attrs());
                }
        }
    }

    @Test
    public void testKindsTableBarsTheContribution() throws Exception
    {
        var rows = trs(table(performance(page(24, true)), "kinds"));
        assertFalse(rows.isEmpty());
        var barred = rows.stream().filter(r -> r.cells().size() > 2 && r.cells().get(2).bar()).count();
        assertTrue(barred > 0);
    }

    @Test
    public void testFundsAndQualityTilesAndCoverageBar() throws Exception
    {
        var page = page(40, true);
        var funds = between(page, "<div class=\"summary\" id=\"funds-figures\">", "</div>\n");
        assertTrue(funds.contains("<dt>Funds held</dt>") && funds.contains("<dt>Value in funds</dt>"), funds);
        var quality = between(page, "<div class=\"summary\" id=\"quality-figures\">", "</div>\n");
        assertTrue(quality.contains("<dt>Looked through</dt>") && quality.contains("<dt>Data status</dt>"), quality);
        var line = between(page, "<a class=\"chip quality-line", "</a>");
        assertTrue(line.contains("<span class=\"cov\" role=\"img\" aria-label=\""), line);
        assertTrue(line.contains("linear-gradient("), line);
    }
}
