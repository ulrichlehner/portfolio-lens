package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.google.gson.JsonParser;

import io.portfoliolens.page.PageWriter;
import io.portfoliolens.testing.FakePpServer;
import io.portfoliolens.testing.SyntheticPerformance;
import io.portfoliolens.testing.SyntheticProviders;

/** The guide of the page (change add-page-guide), on a whole run with invented data and a benchmark. */
public class GuidePageTest
{
    private static final String TOKEN = "synthetic-pp-token";
    private static final String BENCHMARK = SyntheticProviders.ALL_WORLD_ETF;

    @TempDir
    Path temp;

    private String page() throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 6);
            var env = new HashMap<String, String>();
            env.put(LensConfig.PP_URL, pp.baseUrl().toString());
            env.put(LensConfig.PP_TOKEN, TOKEN);
            env.put(LensConfig.EULERPOOL_API_KEY, "synthetic-provider-key");
            env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
            env.put(LensConfig.CACHE_DIR, temp.resolve("cache").toString());
            env.put(LensConfig.OUTPUT_DIR, temp.resolve("out").toString());
            env.put(LensConfig.BENCHMARK, BENCHMARK);
            var settings = LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow();
            new LensRun(settings, new LensRun.Environment(
                            SyntheticPerformance.withBenchmark(new SyntheticProviders(), BENCHMARK),
                            Clock.fixed(Instant.parse("2026-07-20T08:00:00Z"), ZoneOffset.UTC), () -> {
                            })).run();
        }
        var page = temp.resolve("out").resolve(PageWriter.PAGE);
        // -Dlens.demo=<directory> keeps the synthetic page for a look in a browser
        var demo = System.getProperty("lens.demo");
        if (demo != null)
        {
            Files.createDirectories(Path.of(demo));
            Files.copy(page, Path.of(demo).resolve(PageWriter.PAGE), StandardCopyOption.REPLACE_EXISTING);
        }
        return Files.readString(page);
    }

    private static int count(String text, String part)
    {
        return text.split(Pattern.quote(part), -1).length - 1;
    }

    @Test
    public void testGuideOnTheWholePage() throws Exception
    {
        var page = page();
        var body = page.substring(0, page.lastIndexOf("<script type=\"application/json\" id=\"lens-data\""));

        // the Guide button is in the top bar and needs the script
        var topbar = body.substring(body.indexOf("<header class=\"topbar\">"), body.indexOf("</header>"));
        assertTrue(topbar.contains("<div class=\"guide needs-js\"><button type=\"button\" id=\"guide-btn\""));
        for (var action : List.of("tour", "resume", "restart", "concepts", "howto"))
            assertTrue(topbar.contains("data-guide-action=\"" + action + "\""), action);

        // the welcome card is hidden until the script shows it, above the lead card of the Overview
        var overview = body.indexOf("<section id=\"overview\"");
        var welcome = body.indexOf("id=\"guide-welcome\"");
        assertTrue(overview < welcome && welcome < body.indexOf("data-guide=\"lead\""));

        // every tour step has its element on this page
        for (var step : JsonParser.parseString(lensData(page)).getAsJsonObject().getAsJsonObject("guide")
                        .getAsJsonArray("steps"))
        {
            var target = step.getAsJsonObject().get("target").getAsString();
            var markup = target.startsWith("#") ? "id=\"" + target.substring(1) + "\""
                            : target.replace("[", "").replace("]", "");
            assertTrue(body.contains(markup), target);
        }

        // every what's new entry has its element on this page (change add-whats-new)
        var news = JsonParser.parseString(lensData(page)).getAsJsonObject().getAsJsonObject("guide").getAsJsonArray("news");
        assertTrue(news.size() > 0);
        for (var entry : news)
        {
            var target = entry.getAsJsonObject().get("target").getAsString();
            var markup = target.startsWith("#") ? "id=\"" + target.substring(1) + "\""
                            : target.replace("[", "").replace("]", "");
            assertTrue(body.contains(markup), target);
        }
        assertTrue(body.contains("data-guide-action=\"news\" hidden>"));

        // one "How to read" note per view, with the user's numbers where the page has them
        for (var view : List.of("overview", "performance", "strategy", "review", "exposure", "funds", "quality"))
            assertEquals(1, count(body, "<details class=\"howto\" data-howto=\"" + view + "\">"), view);
        var exposureNote = body.substring(body.indexOf("data-howto=\"exposure\""));
        exposureNote = exposureNote.substring(0, exposureNote.indexOf("</details>"));
        assertTrue(Pattern.compile("On your page: .+ is your largest company with [0-9.,]+% of the look-through\\. It comes"
                        + " from .+\\.").matcher(exposureNote).find(), exposureNote);
        assertTrue(body.contains("signals fired on this page.") || body.contains("No signal fired on this page."));

        // the concepts follow the views, and marked terms link to them, sort attributes kept
        assertTrue(body.indexOf("<section id=\"concepts\"") > body.indexOf("<section id=\"quality\""));
        for (var concept : List.of("volatility", "drawdown", "excess-return", "look-through", "direct-indirect", "pp",
                        "benchmark", "risk-budget", "coverage", "composition-date"))
        {
            assertTrue(body.contains("data-concept=\"" + concept + "\""), concept);
            assertTrue(body.contains("<div id=\"concept-" + concept + "\">"), concept);
        }
        assertTrue(Pattern.compile("<th class=\"num pct\" title=\"Volatility\" data-sort=\"\\d+\" tabindex=\"0\"><a class=\"term\"")
                        .matcher(body).find());
        // the periods the script builds later carry the marks too
        var perfData = page.substring(page.indexOf("id=\"perf-data\">"));
        assertTrue(perfData.substring(0, perfData.indexOf("</script>")).contains("data-concept=\\\"volatility\\\""));
    }

    private static String lensData(String page)
    {
        var start = page.indexOf('>', page.lastIndexOf("<script type=\"application/json\" id=\"lens-data\"")) + 1;
        return page.substring(start, page.indexOf("</script>", start));
    }
}
