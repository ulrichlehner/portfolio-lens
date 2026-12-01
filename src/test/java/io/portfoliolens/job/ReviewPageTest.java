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
import java.util.Map;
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

    /** The group card whose first kind is {@code first}. */
    private static String card(String review, String first)
    {
        return between(review, "id=\"review-group-" + first + "\"", "</section>");
    }

    /** The row pattern: subject with its context line, key value, chart with its text equivalent, reason. */
    private static final Pattern ROW = Pattern.compile("<details class=\"signal\" id=\"([^\"]+)\"><summary>"
                    + "<span class=\"n\" title=\"[^\"]*\"(?: data-sub=\"([^\"]*)\")?>([^<]*)</span>([^<]*)"
                    + "<span class=\"sc\" role=\"img\" aria-label=\"([^\"]*)\"(?: data-tracks=\"[^\"]*\")? style=\"([^\"]*)\">"
                    + "</span></summary>([^<]*)</details>");

    @Test
    public void testSectionListsEveryKindWithRuleAndThresholdWithoutScripts() throws Exception
    {
        var page = page(40, true).replaceAll("(?s)<script.*?</script>", "");
        var review = review(page);
        assertTrue(review.contains("<h2>Signals</h2>"));
        assertTrue(review.contains(Texts.ReviewStatement));
        // one card per group, in the order of the tiles, before the left-out counts
        int at = -1;
        for (var kinds : GROUP_KINDS)
        {
            var next = review.indexOf("<section class=\"review-group\" id=\"review-group-" + kinds.get(0) + "\">");
            assertTrue(next > at, kinds.get(0));
            at = next;
            var card = card(review, kinds.get(0));
            // a kind with signals has its heading with the threshold and the rule in the info hint;
            // a kind without is named with its threshold in the muted line of the card
            int kindAt = -1;
            for (var id : kinds)
            {
                var start = card.indexOf("id=\"review-" + id + "\"");
                if (start >= 0)
                {
                    assertTrue(start > kindAt, id);
                    kindAt = start;
                    var block = block(review, id);
                    assertTrue(block.contains("<span class=\"perf-range\">Threshold: "), id);
                    assertTrue(block.contains("<details class=\"hint\"><summary aria-label=\"Explanation\">"), id);
                    assertFalse(block.contains("class=\"rule\""), id);
                }
                else
                    assertTrue(card.contains("<p class=\"empty-kinds\">"), id);
            }
        }
        assertTrue(review.indexOf("id=\"review-left-out\"") > at);
        for (var threshold : List.of("2 windows below the benchmark", "50% overlap", "0.5% of the securities value",
                        "a loss of 10%"))
            assertTrue(review.contains(threshold), threshold);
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
        var row = ROW.matcher(review);
        while (row.find())
        {
            anchors.add(row.group(1));
            assertTrue(row.group(7).contains("Why it fires: "), row.group(7));
            assertFalse(row.group(5).isBlank(), row.group(1));
            assertTrue(row.group(6).startsWith("background-image:"), row.group(6));
            assertFalse(row.group(4).isBlank(), "key value " + row.group(1));
        }
        assertEquals(signals(review), anchors.size(), "every row matches the row pattern");
        assertFalse(anchors.isEmpty(), "the synthetic portfolio fires signals");
        // every chip of the page links to an existing signal, in the tables of every period
        var chips = Pattern.compile("<a class=\"chip count\" href=\"#([^\"]+)\" data-signal=\"\\1\" title=\"[^\"]*\">([^<]+)</a>")
                        .matcher(page);
        int count = 0;
        while (chips.find())
        {
            count++;
            assertTrue(anchors.contains(chips.group(1)), chips.group(1));
        }
        assertTrue(count > 0, "rows carry chips");
        // the default period's table carries the chips as markup, the other periods as data for the script (D2)
        var performance = between(page, "<section id=\"performance\"", "<section id=\"review\"");
        var start = performance.indexOf("data-period=\"ONE_YEAR\">");
        var end = performance.indexOf("<div class=\"variant", start);
        var variant = performance.substring(start, end < 0 ? performance.length() : end);
        var inVariant = Pattern.compile("<td class=\"name\"[^>]*><a class=\"chip count\" href=\"#([^\"]+)\"").matcher(variant);
        int n = 0;
        while (inVariant.find())
        {
            n++;
            assertTrue(anchors.contains(inVariant.group(1)), inVariant.group(1));
        }
        assertTrue(n > 0, "chips in the default period");
        var data = between(page, "<script type=\"application/json\" id=\"perf-data\">", "</script>");
        for (var kind : List.of("YEAR_TO_DATE", "SINCE_FIRST_TRADE"))
            assertTrue(com.google.gson.JsonParser.parseString(data.substring(data.indexOf('>') + 1)).getAsJsonObject()
                            .getAsJsonObject(kind).toString().contains("chip count"), kind);
    }

    @Test
    public void testWithoutBenchmarkNamesTheReason() throws Exception
    {
        var review = review(page(12, false));
        var performance = card(review, "behind-benchmark");
        assertTrue(performance.contains("Not evaluated: Behind benchmark, Return for risk: "
                        + "the benchmark is turned off with LENS_BENCHMARK=none."), performance);
        assertFalse(performance.contains("id=\"review-behind-benchmark\""));
        assertFalse(card(review, "fund-duplication").contains("Not evaluated"));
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

    /** One kind block of the Review view, up to the next kind or card; empty when the kind has no block. */
    private static String block(String review, String id)
    {
        var start = review.indexOf("id=\"review-" + id + "\"");
        if (start < 0)
            return "";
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

    private record Tile(String classes, String target, String label, int count, Map<String, String> lines)
    {
    }

    private static List<Tile> tiles(String review)
    {
        var tiles = new java.util.ArrayList<Tile>();
        var m = Pattern.compile("<a class=\"(tile[^\"]*)\" href=\"#([^\"]+)\" data-view=\"review\" data-target=\"\\2\">"
                        + "<span class=\"l\">([^<]*)</span><span class=\"f\">(\\d+)</span>((?:<span class=\"k[^\"]*\" "
                        + "data-n=\"[^\"]*\">[^<]*</span>)+)</a>")
                        .matcher(between(review, "<div class=\"tiles\" id=\"review-tiles\">", "</div>"));
        while (m.find())
        {
            var lines = new java.util.LinkedHashMap<String, String>();
            var line = Pattern.compile("<span class=\"k[^\"]*\" data-n=\"([^\"]*)\">([^<]*)</span>").matcher(m.group(5));
            while (line.find())
                lines.put(line.group(2), line.group(1));
            tiles.add(new Tile(m.group(1), m.group(2), m.group(3), Integer.parseInt(m.group(4)), lines));
        }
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
            assertEquals("review-group-" + GROUP_KINDS.get(i).get(0), tile.target());
            assertEquals(GROUP_KINDS.get(i).size(), tile.lines().size(), tile.label());
            int rows = 0;
            var counts = new java.util.ArrayList<>(tile.lines().values());
            for (int k = 0; k < GROUP_KINDS.get(i).size(); k++)
            {
                var n = signals(block(review, GROUP_KINDS.get(i).get(k)));
                assertEquals(String.valueOf(n), counts.get(k), tile.label() + " " + GROUP_KINDS.get(i).get(k));
                rows += n;
            }
            assertEquals(rows, tile.count(), tile.label());
            assertEquals(rows == 0, tile.classes().equals("tile muted"), tile.label() + " " + tile.classes());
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
        assertEquals("not evaluated", performance.lines().get("Behind benchmark"), performance.lines().toString());
        assertEquals("not evaluated", performance.lines().get("Return for risk"), performance.lines().toString());
        assertTrue(performance.lines().get("Behind portfolio").matches("\\d+"), performance.lines().toString());
        // the other groups do not depend on a benchmark
        assertFalse(tiles.get(1).lines().containsValue("not evaluated"), tiles.get(1).lines().toString());
    }

    @Test
    public void testEverySignalRowHasAChartAndEveryKindWithSignalsHasAnAxisAndALegend() throws Exception
    {
        var review = review(page(40, true));
        int rows = 0;
        for (var kinds : GROUP_KINDS)
        {
            var card = card(review, kinds.get(0));
            int inCard = 0;
            for (var id : kinds)
            {
                var block = block(review, id);
                var n = signals(block);
                var m = ROW.matcher(block);
                int matched = 0;
                while (m.find())
                {
                    matched++;
                    assertTrue(m.group(6).startsWith("background-image:"), id + " " + m.group(6));
                }
                assertEquals(n, matched, id);
                if (n > 0)
                {
                    // one axis per kind, with at least both ends labelled
                    var axis = between(block, "<div class=\"axis\" aria-hidden=\"true\"><b>", "</b></div>");
                    // the far end is labelled; a label close to another (an end next to the threshold) is left out
                    assertTrue(axis.contains("<span class=\"hi\" style=\"--x:1.0000\">"), id + " " + axis);
                    assertTrue(axis.split("<span").length - 1 >= 2, id + " " + axis);
                    // zero is always labelled where the scale holds it; amounts carry the currency
                    if (axis.contains("style=\"--x:") && !id.equals("fund-duplication") && !id.equals("held-via-funds")
                                    && !id.equals("small-position"))
                        assertTrue(Pattern.compile(">(0|0 pp|0%|EUR 0)</span>").matcher(axis).find(), id + " " + axis);
                    if (id.equals("costs-vs-result"))
                        assertTrue(axis.contains(">EUR "), axis);
                    assertFalse(block.contains("class=\"chart-key\""), id);
                }
                inCard += n;
            }
            assertEquals(inCard > 0, card.contains("<p class=\"legend\">"), kinds.get(0));
            rows += inCard;
        }
        assertTrue(rows > 0);
        // charts with one track per period name the tracks
        var periods = block(review, "behind-benchmark");
        if (signals(periods) > 0)
            assertTrue(periods.contains("data-tracks=\"1Y\n3Y\nMax\""), periods);
    }

    @Test
    public void testOpenedRowsShowOneValuePerLineAndTheLeftOutListHasNoZeros() throws Exception
    {
        var review = review(page(40, true));
        // the measured values one per line and the reason on its own line, as text
        var m = Pattern.compile("</summary>([^<]*)</details>").matcher(review);
        int checked = 0;
        while (m.find())
        {
            var text = m.group(1);
            var lines = text.split("\n");
            assertTrue(lines.length >= 2, text);
            assertTrue(lines[lines.length - 1].startsWith("Why it fires: "), text);
            checked++;
        }
        assertTrue(checked > 0);
        // only reasons that left something out are listed
        var leftOut = between(review, "id=\"review-left-out\"", "</div>");
        assertFalse(leftOut.contains(": 0</li>"), leftOut);
        assertTrue(leftOut.contains("<li>") || leftOut.contains("Nothing was left out of the evaluation."), leftOut);
    }
}
