package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import io.portfoliolens.core.MonthlyReturns;
import io.portfoliolens.core.PerformancePeriods;
import io.portfoliolens.page.PageWriter;
import io.portfoliolens.testing.FakePpServer;
import io.portfoliolens.testing.SyntheticPerformance;
import io.portfoliolens.testing.SyntheticProviders;

/**
 * A whole run with a monthly history of 36 intervals or more: the tracking error reaches the page, and the lead card,
 * the Performance excess figure and the Strategy verdict show the same level (change add-excess-levels).
 */
public class ExcessLevelRunTest
{
    private static final String TOKEN = "synthetic-pp-token";
    private static final String BENCHMARK = SyntheticProviders.ALL_WORLD_ETF;
    private static final String FILE = "/v1/files/" + FakePpServer.FILE_ID;

    @TempDir
    Path temp;

    /** The answer of one interval: a return that moves up and down, so the portfolio differs from the benchmark. */
    private static String interval(LocalDate from, LocalDate to, int i)
    {
        var r = 0.004 + ((i * 7) % 5 - 2) * 0.006;
        var money = "{\"value\":10000.00,\"currency\":\"EUR\"}";
        var none = "{\"value\":0.00,\"currency\":\"EUR\"}";
        return "{\"openingDate\":\"" + from + "\",\"closingDate\":\"" + to
                        + "\",\"reportingCurrency\":\"EUR\",\"costMethod\":\"fifo\",\"ttwror\":"
                        + String.format(Locale.ROOT, "%.5f", r) + ",\"irr\":" + String.format(Locale.ROOT, "%.5f", r)
                        + ",\"breakdown\":{\"openingValue\":" + money + ",\"unrealizedCapitalGains\":" + none
                        + ",\"realizedCapitalGains\":" + none + ",\"income\":" + none + ",\"fees\":" + none
                        + ",\"taxes\":" + none + ",\"currencyGains\":" + none + ",\"netDeposits\":" + none
                        + ",\"closingValue\":" + money + "}}";
    }

    private String page(boolean monthly) throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            SyntheticPerformance.serve(pp, 40);
            if (monthly)
            {
                var periods = PerformancePeriods.of(SyntheticPerformance.VALUATION,
                                Optional.of(SyntheticPerformance.FIRST_TRADE));
                var since = periods.stream().filter(p -> p.kind() == PerformancePeriods.Kind.SINCE_FIRST_TRADE).findFirst()
                                .orElseThrow();
                var bounds = MonthlyReturns.boundaries(since.opening(), SyntheticPerformance.VALUATION,
                                periods.stream().filter(PerformancePeriods.Period::available)
                                                .map(PerformancePeriods.Period::opening).toList());
                for (int i = 1; i < bounds.size(); i++)
                    pp.answer(FILE + "/performance?openingDate=" + bounds.get(i - 1) + "&closingDate=" + bounds.get(i)
                                    + "&reportingCurrency=EUR&costMethod=fifo", 200,
                                    interval(bounds.get(i - 1), bounds.get(i), i));
            }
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
            return Files.readString(temp.resolve("out").resolve(PageWriter.PAGE));
        }
    }

    private static String between(String text, String from, String to)
    {
        var start = text.indexOf(from);
        assertTrue(start >= 0, from);
        var end = text.indexOf(to, start + from.length());
        return text.substring(start, end < 0 ? text.length() : end);
    }

    @Test
    public void testTrackingErrorReachesThePageAndEveryViewSaysTheSameLevel() throws Exception
    {
        var page = PerformancePageTest.expanded(page(true));
        var strategy = between(page, "<section id=\"strategy\"", "<section id=\"review\"");
        // the tracking error of the Strategy view, from the same monthly returns
        var te = Pattern.compile("tracking error ([0-9.]+)%, information ratio").matcher(strategy);
        assertTrue(te.find(), strategy);
        var days = ChronoUnit.DAYS.between(SyntheticPerformance.FIRST_TRADE.minusDays(1), SyntheticPerformance.VALUATION);
        var expected = Double.parseDouble(te.group(1)) * Math.sqrt(days / 365.25);
        // the Strategy verdict is the lead card of the period since the first trade, with the usual swing of that period
        var verdict = between(strategy, "<div class=\"lead", "<div class=\"perf-block\"");
        var swing = Pattern.compile("The usual swing of this period is ([0-9.]+) pp\\.").matcher(verdict);
        assertTrue(swing.find(), verdict);
        assertEquals(expected, Double.parseDouble(swing.group(1)), 0.05, verdict);
        assertTrue(verdict.contains("<figure class=\"scale\""), verdict);
        // the level of that period in words, the same in the Overview and in the excess figure of the Performance view
        var words = Pattern.compile("<div class=\"verdict[^\"]*\">(About level with the benchmark|Behind the benchmark, within the "
                        + "usual swings|Ahead of the benchmark, within the usual swings|Clearly behind the benchmark|"
                        + "Clearly ahead of the benchmark)").matcher(verdict);
        assertTrue(words.find(), verdict);
        var level = words.group(1);
        var overview = between(page, "<section id=\"overview\"", "<section id=\"performance\"");
        var since = between(overview, "<div class=\"variant\" data-period=\"SINCE_FIRST_TRADE\">", "<div class=\"summary");
        assertTrue(since.contains(">" + level), since);
        var performance = between(page, "<section id=\"performance\"", "<section id=\"strategy\"");
        var tile = between(between(performance, "<div class=\"variant\" data-period=\"SINCE_FIRST_TRADE\">", "</dl>"), "<dt>Excess return</dt>", "</div>");
        assertTrue(tile.contains(level), tile);
    }

    @Test
    public void testShortHistoryHasNoUsualSwing() throws Exception
    {
        var page = PerformancePageTest.expanded(page(false));
        var strategy = between(page, "<section id=\"strategy\"", "<section id=\"review\"");
        assertTrue(strategy.contains("<p class=\"vs level-note\">The history is too short to judge the size of the gap"), strategy);
        assertTrue(!strategy.contains("<figure class=\"scale\""), strategy);
    }
}
