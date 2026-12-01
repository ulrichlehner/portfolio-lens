package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Modifier;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.HashSet;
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

/** The Review section and the signal chips, written by whole runs on invented data. */
public class ReviewPageTest
{
    private static final String TOKEN = "synthetic-pp-token";
    private static final String KEY = "synthetic-provider-key";
    private static final String BENCHMARK = SyntheticProviders.ALL_WORLD_ETF;
    private static final List<String> KINDS = List.of("behind-benchmark", "behind-portfolio", "return-for-risk",
                    "fund-duplication", "held-via-funds", "small-position", "lot-at-loss", "costs-vs-result");

    @TempDir
    Path temp;

    private String page(int instruments, boolean benchmark) throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, instruments);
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
        }
        return Files.readString(temp.resolve("out").resolve(PageWriter.PAGE));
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

    private static String kind(String review, String id)
    {
        return between(review, "id=\"review-" + id + "\"", "</div>");
    }

    @Test
    public void testSectionListsEveryKindWithRuleAndThresholdWithoutScripts() throws Exception
    {
        var page = page(40, true).replaceAll("(?s)<script.*?</script>", "");
        var review = review(page);
        assertTrue(review.contains("<h2>Review</h2>"));
        assertTrue(review.contains(Texts.ReviewStatement));
        for (var id : KINDS)
        {
            var block = kind(review, id);
            assertTrue(block.contains("<span class=\"perf-range\">Threshold: "), id);
            assertTrue(block.contains("<details class=\"rule\"><summary>Rule</summary>"), id);
        }
        assertTrue(kind(review, "behind-benchmark").contains("Threshold: 2 windows below the benchmark"));
        assertTrue(kind(review, "fund-duplication").contains("Threshold: 50% overlap"));
        assertTrue(kind(review, "small-position").contains("Threshold: 0.5% of the securities value"));
        assertTrue(kind(review, "lot-at-loss").contains("Threshold: a loss of 10%"));
        assertTrue(kind(review, "costs-vs-result").contains("Fund running costs are not included."));
        // the kinds follow each other in the fixed order
        int at = -1;
        for (var id : KINDS)
        {
            var next = review.indexOf("id=\"review-" + id + "\"");
            assertTrue(next > at, id);
            at = next;
        }
        assertTrue(review.indexOf("id=\"review-left-out\"") > at);
        for (var reason : List.of(Texts.ReviewLeftOutShortHolding, Texts.ReviewLeftOutRecentLot,
                        Texts.ReviewLeftOutIncompleteLotData))
            assertTrue(review.contains(reason + ": "), reason);
    }

    @Test
    public void testSignalsHaveAnchorsAndChipsLinkToThem() throws Exception
    {
        var page = page(40, true);
        var review = review(page);
        var anchors = new HashSet<String>();
        // a row is a disclosure: subject, chart with its text equivalent and short value; the reason opens below
        var li = Pattern.compile("<details class=\"signal\" id=\"([^\"]+)\"><summary><span class=\"n\" title=\"[^\"]*\">"
                        + "([^<]*)</span><span class=\"sc\" role=\"img\" aria-label=\"([^\"]*)\" style=\"([^\"]*)\"></span>"
                        + "([^<]*)</summary>([^<]*)</details>").matcher(review);
        while (li.find())
        {
            anchors.add(li.group(1));
            assertTrue(li.group(6).contains("Why it fires: "), li.group(6));
            assertFalse(li.group(3).isBlank(), li.group(1));
            assertTrue(li.group(4).startsWith("background-image:"), li.group(4));
            assertFalse(li.group(5).isBlank(), li.group(1));
        }
        assertFalse(anchors.isEmpty(), "the synthetic portfolio fires signals");
        // every chip of the page links to an existing signal, in the tables of every period
        var chips = Pattern.compile("<a class=\"chip(?: more)?\" href=\"#([^\"]+)\" data-signal=\"\\1\" title=\"[^\"]*\">([^<]+)</a>")
                        .matcher(page);
        int count = 0;
        while (chips.find())
        {
            count++;
            assertTrue(anchors.contains(chips.group(1)), chips.group(1));
        }
        assertTrue(count > 0, "rows carry chips");
        // the tables of the other periods are rendered by the server with the same chips
        var performance = between(page, "<section id=\"performance\"", "<section id=\"review\"");
        for (var kind : List.of("YEAR_TO_DATE", "ONE_YEAR", "SINCE_FIRST_TRADE"))
        {
            var start = performance.indexOf("data-period=\"" + kind + "\">");
            var end = performance.indexOf("<div class=\"variant", start);
            var variant = performance.substring(start, end < 0 ? performance.length() : end);
            var inVariant = Pattern.compile("<td class=\"chips\"><a class=\"chip\" href=\"#([^\"]+)\"").matcher(variant);
            int n = 0;
            while (inVariant.find())
            {
                n++;
                assertTrue(anchors.contains(inVariant.group(1)), inVariant.group(1));
            }
            assertTrue(n > 0, "chips in the variant of " + kind);
        }
    }

    @Test
    public void testWithoutBenchmarkNamesTheReason() throws Exception
    {
        var review = review(page(12, false));
        for (var id : List.of("behind-benchmark", "return-for-risk"))
            assertTrue(kind(review, id).contains("Not evaluated: the benchmark is turned off with LENS_BENCHMARK=none."),
                            id);
        assertFalse(kind(review, "small-position").contains("Not evaluated"));
    }

    @Test
    public void testNoRecommendationWords() throws Exception
    {
        var words = Pattern.compile("\\b(buy|sell|hold|reduce|increase|rebalance|should|consider|avoid|recommend\\w*|"
                        + "advice|advise|switch|invest|good|bad|poor|best|worst|weak|strong)\\b",
                        Pattern.CASE_INSENSITIVE);
        for (var field : Texts.class.getFields())
        {
            if (!Modifier.isStatic(field.getModifiers()) || !field.getName().startsWith("Review")
                            || field.getName().equals("ReviewStatement"))
                continue;
            var text = (String) field.get(null);
            assertFalse(words.matcher(text).find(), field.getName() + ": " + text);
            assertFalse(text.contains("\u2014"), field.getName() + " has an em dash");
        }
        // the statement names the word once, to deny it
        assertTrue(Texts.ReviewStatement.contains("not recommendations"));
        assertFalse(Texts.ReviewStatement.contains("\u2014"));

        var text = review(page(40, true)).replace(Texts.ReviewStatement, "").replaceAll("<[^>]*>", " ")
                        .replaceAll("Synthetic [A-Za-z0-9 -]*", " ");
        var found = words.matcher(text);
        assertEquals(null, found.find() ? found.group() : null);
    }

    @Test
    public void testSamplePageForTheBrowser() throws Exception
    {
        var page = page(24, true);
        // scratch/ is private and ignored by Git; the sample is for a look in a browser
        var scratch = Path.of("scratch");
        if (Files.isDirectory(scratch))
            Files.writeString(scratch.resolve("review-sample.html"), page);
        assertTrue(review(page).contains("class=\"signal\""));
    }

    private static final List<List<String>> GROUP_KINDS = List.of(
                    List.of("behind-benchmark", "behind-portfolio", "return-for-risk"),
                    List.of("fund-duplication", "held-via-funds", "small-position"), List.of("lot-at-loss"),
                    List.of("costs-vs-result"));
    private static final List<String> GROUP_LABELS = List.of("Performance", "Structure", "Lots", "Costs");

    /** One kind block of the Review view, up to the next one. */
    private static String block(String review, String id)
    {
        var start = review.indexOf("id=\"review-" + id + "\"");
        assertTrue(start >= 0, id);
        var next = review.indexOf("id=\"review-", start + 10);
        return review.substring(start, next < 0 ? review.length() : next);
    }

    private static int signals(String text)
    {
        var m = Pattern.compile("<details class=\"signal\"").matcher(text);
        int n = 0;
        while (m.find())
            n++;
        return n;
    }

    private record Tile(String classes, String target, String label, int count, String small)
    {
    }

    private static List<Tile> tiles(String review)
    {
        var tiles = new java.util.ArrayList<Tile>();
        var m = Pattern.compile("<a class=\"(tile[^\"]*)\" href=\"#([^\"]+)\" data-view=\"review\" data-target=\"\\2\">"
                        + "<span class=\"l\">([^<]*)</span><span class=\"f\">(\\d+)</span><small>([^<]*)</small></a>")
                        .matcher(between(review, "<div class=\"tiles\" id=\"review-tiles\">", "</div>"));
        while (m.find())
            tiles.add(new Tile(m.group(1), m.group(2), m.group(3), Integer.parseInt(m.group(4)), m.group(5)));
        return tiles;
    }

    @Test
    public void testTilesFollowTheGroupsAndCountTheirSignals() throws Exception
    {
        var review = review(page(40, true));
        var tiles = tiles(review);
        assertEquals(GROUP_LABELS, tiles.stream().map(Tile::label).toList());
        int total = 0;
        for (int i = 0; i < tiles.size(); i++)
        {
            var tile = tiles.get(i);
            assertEquals("review-" + GROUP_KINDS.get(i).get(0), tile.target());
            int rows = 0;
            for (var id : GROUP_KINDS.get(i))
                rows += signals(block(review, id));
            assertEquals(rows, tile.count(), tile.label());
            assertEquals(rows == 0, tile.classes().equals("tile muted"), tile.label() + " " + tile.classes());
            assertFalse(tile.small().isBlank());
            if (rows == 0)
                assertTrue(tile.small().equals("No signal") || tile.small().contains("not evaluated"), tile.small());
            total += rows;
        }
        assertTrue(total > 0, "the synthetic portfolio fires signals");
    }

    @Test
    public void testTileLineNamesNotEvaluatedKinds() throws Exception
    {
        var tiles = tiles(review(page(12, false)));
        var performance = tiles.get(0);
        assertEquals("Performance", performance.label());
        assertTrue(performance.small().contains("Behind benchmark: not evaluated"), performance.small());
        assertTrue(performance.small().contains("not evaluated"), performance.small());
        // the other groups do not depend on a benchmark
        assertFalse(tiles.get(1).small().contains("not evaluated"), tiles.get(1).small());
    }

    @Test
    public void testEverySignalRowHasAChartAndEveryKindWithSignalsHasAKey() throws Exception
    {
        var review = review(page(40, true));
        var row = Pattern.compile("<details class=\"signal\" id=\"[^\"]+\"><summary><span class=\"n\" title=\"[^\"]*\">"
                        + "[^<]*</span><span class=\"sc\" role=\"img\" aria-label=\"([^\"]*)\" style=\"([^\"]*)\"></span>");
        int rows = 0;
        for (var id : KINDS)
        {
            var block = block(review, id);
            var n = signals(block);
            var m = row.matcher(block);
            int matched = 0;
            while (m.find())
            {
                matched++;
                assertFalse(m.group(1).isBlank(), id);
                assertTrue(m.group(2).startsWith("background-image:"), id + " " + m.group(2));
            }
            assertEquals(n, matched, id);
            rows += n;
            if (n > 0)
            {
                assertTrue(Pattern.compile("<p class=\"chart-key\">[^<]+</p>").matcher(block).find(), id);
                assertTrue(block.contains("<div class=\"sigs\">"), id);
            }
        }
        assertTrue(rows > 0);
    }
}
