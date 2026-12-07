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
import java.util.Optional;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import io.portfoliolens.data.PageData;
import io.portfoliolens.page.PageWriter;
import io.portfoliolens.testing.FakePpServer;
import io.portfoliolens.testing.GoldenFiles;
import io.portfoliolens.testing.PageFigures;
import io.portfoliolens.testing.SchemaCheck;
import io.portfoliolens.testing.SyntheticPerformance;
import io.portfoliolens.testing.SyntheticUniverse;

/** A generated portfolio of about 4,000 companies: page size and element budget. */
public class LargePortfolioTest
{
    private static final String TOKEN = "synthetic-pp-token";
    private static final Pattern ELEMENT = Pattern.compile("<[a-zA-Z]");

    @TempDir
    Path temp;

    static int elements(String html)
    {
        var matcher = ELEMENT.matcher(html);
        int count = 0;
        while (matcher.find())
            count++;
        return count;
    }

    @Test
    public void testPageOfFourThousandCompanies() throws Exception
    {
        var universe = new SyntheticUniverse(4000, 10, 20).concentrated(36).withSmallPositions();
        try (var pp = new FakePpServer(TOKEN).serve("/v1/version", "pp/version.json").serve("/v1/files",
                        "pp/files-one.json"))
        {
            pp.answer("/v1/files/" + FakePpServer.FILE_ID + "/holdings", 200, universe.holdingsJson());
            pp.answer("/v1/files/" + FakePpServer.FILE_ID + "/instruments", 200, universe.instrumentsJson());
            // four periods of performance data for 200 instruments and a benchmark
            SyntheticPerformance.serve(pp, 200, true);
            var env = new HashMap<String, String>();
            env.put(LensConfig.PP_URL, pp.baseUrl().toString());
            env.put(LensConfig.PP_TOKEN, TOKEN);
            env.put(LensConfig.EULERPOOL_API_KEY, "synthetic-key");
            env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
            env.put(LensConfig.RUN_TIMEOUT, "PT5M");
            env.put(LensConfig.BENCHMARK, "IE00BK5BQT80");
            env.put(LensConfig.CACHE_DIR, temp.resolve("cache").toString());
            env.put(LensConfig.OUTPUT_DIR, temp.resolve("out").toString());
            var settings = LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow();
            new LensRun(settings, new LensRun.Environment(SyntheticPerformance.withBenchmark(universe, "IE00BK5BQT80"),
                            Clock.fixed(Instant.parse("2026-07-20T08:00:00Z"), ZoneOffset.UTC), () -> {
                            })).run();
        }
        var page = Files.readString(temp.resolve("out").resolve(PageWriter.PAGE));
        var bytes = page.getBytes(java.nio.charset.StandardCharsets.UTF_8).length;
        var elements = elements(page);
        System.out.println("LARGE PORTFOLIO: bytes=" + bytes + " elements=" + elements + " requests="
                        + universe.providerRequests() + " " + universe.requestsByPath());
        var demo = System.getProperty("lens.demo");
        if (demo != null)
        {
            Files.createDirectories(Path.of(demo));
            Files.writeString(Path.of(demo).resolve("large.html"), page);
            Files.copy(temp.resolve("out").resolve(PageData.FILE), Path.of(demo).resolve("large.json"),
                            java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        }
        assertTrue(page.contains("Invented Company 1 Inc."));
        // the page data of the large portfolio: a fingerprint per part, since the whole file is too large for a
        // golden file, the figures of the page as a hash, and every figure of the page in the data
        var pageData = Files.readString(temp.resolve("out").resolve(PageData.FILE));
        var pageDataBytes = pageData.getBytes(java.nio.charset.StandardCharsets.UTF_8).length;
        System.out.println("LARGE PORTFOLIO PAGE DATA: bytes=" + pageDataBytes);
        assertTrue(pageDataBytes < 12_000_000, "page data size " + pageDataBytes);
        var pageJson = com.google.gson.JsonParser.parseString(pageData);
        assertEquals(java.util.List.of(), SchemaCheck.problems(PageDataTest.schema(), pageJson));
        GoldenFiles.assertFingerprint("large", pageJson);
        GoldenFiles.assertText("large.figures.sha256", GoldenFiles.hash(PageFigures.snapshot(page)) + "\n");
        PageDataTest.assertParity(page, pageJson);
        // the default period is markup and the others are data the script builds from (change more-periods, D2), so
        // every available period of the 200 instruments fits the same budget
        assertTrue(page.contains("id=\"perf-data\""));
        assertTrue(page.contains("data-id=\"instruments\""));
        var available = Pattern.compile("id=\"perf-tab-[A-Z_]+\"[^>]*aria-selected=\"(true|false)\" tabindex=\"-?[01]\">")
                        .matcher(page).results().count();
        // per available period: key figures with instruments, bridge, kinds and the Overview; and the open lots once
        assertEquals(available * 4 + 1, Pattern.compile("<div class=\"variant").matcher(page).results().count());
        assertTrue(page.contains("data-period=\"THREE_YEARS\""));
        // the Review section holds the signals of 200 instruments and 30 funds, within the same budget
        var review = page.substring(page.indexOf("<section id=\"review\""), page.indexOf("<section id=\"exposure\""));
        var signals = Pattern.compile("<details class=\"signal\"").matcher(review).results().count();
        System.out.println("LARGE PORTFOLIO SIGNALS: " + signals + " review bytes=" + review.length());
        assertTrue(signals > 100, "signals " + signals);
        assertTrue(page.contains("data-signal=\""));
        // a few MB at most for about 4,000 companies (finding of the first real run: 21.8 MB); the bet scoreboard adds about 75 KB for 200 instruments
        assertTrue(bytes < 3_200_000, "page size " + bytes);
        assertTrue(elements < 30_000, "elements " + elements);
        // the merged tile can be explored: its members are in the embedded data and match its label
        var start = page.indexOf("<script type=\"application/json\" id=\"lens-data\">");
        var data = com.google.gson.JsonParser.parseString(page.substring(page.indexOf('>', start) + 1,
                        page.indexOf("</script>", start)).replace("\\u003c", "<").replace("\\u003e", ">")
                        .replace("\\u0026", "&")).getAsJsonObject();
        var allMembers = data.getAsJsonObject("m").getAsJsonObject("COMPANY").getAsJsonArray("all").size();
        assertTrue(allMembers > 1000, "merged members " + allMembers);
        var label = String.format(java.util.Locale.ENGLISH, "%,d companies, ", allMembers);
        assertTrue(page.contains("data-zoom=\"all\" aria-label=\"" + label), "label with " + label);
        assertTrue(page.contains("Click to explore"));
        assertTrue(data.getAsJsonObject("m").getAsJsonObject("SECTOR").size() > 0, "group tails can be explored");
        // the default budget covers the first fill of 4,000 companies in one day
        var status = com.google.gson.JsonParser.parseString(Files.readString(temp.resolve("out/status.json")))
                        .getAsJsonObject();
        System.out.println("LARGE PORTFOLIO STATUS " + status);
        var kinds = status.getAsJsonObject("signals").getAsJsonObject("kinds");
        System.out.println("LARGE PORTFOLIO SIGNAL COUNTS " + kinds);
        assertTrue(kinds.getAsJsonObject("fund-duplication").get("count").getAsInt() == 45, kinds.toString());
        assertTrue(kinds.getAsJsonObject("held-via-funds").get("count").getAsInt() >= 30, kinds.toString());
        // every kind fires, so the size budget above covers a Review section with all of them
        for (var kind : io.portfoliolens.core.SignalKind.values())
            assertTrue(kinds.getAsJsonObject(kind.id()).get("count").getAsInt() > 0, kind + " " + kinds);
        assertTrue(kinds.getAsJsonObject("lot-at-loss").get("count").getAsInt() >= 40, kinds.toString());
        assertTrue(status.get("pendingLookups").getAsInt() == 0, status.toString());
        assertTrue(status.getAsJsonObject("budget").get("usedUnits").getAsLong() < 20000, status.toString());
    }
}
