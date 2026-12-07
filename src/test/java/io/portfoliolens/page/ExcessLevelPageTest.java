package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.BenchmarkComparison.BeforeTax;
import io.portfoliolens.core.BenchmarkComparison.PeriodBenchmark;
import io.portfoliolens.core.BenchmarkState;
import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;
import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.core.ReviewSignals;
import io.portfoliolens.source.PpModel.Performance;
import io.portfoliolens.source.PpModel.PerformanceBreakdown;

/**
 * The lead card, the excess figure and the scale by level (change add-excess-levels), on invented figures. The period
 * lasts 1,461 days, exactly four years, so the usual swing is twice the tracking error.
 */
public class ExcessLevelPageTest
{
    private static final LocalDate OPENING = LocalDate.of(2022, 1, 1);
    private static final LocalDate CLOSING = LocalDate.of(2026, 1, 1);

    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    /** The tracking error that gives a usual swing of the given percentage points over the four years. */
    private static Optional<Double> swing(String points)
    {
        return Optional.of(Double.parseDouble(points) / 100 / 2);
    }

    private static PerformanceSection section(String portfolioEarned, String benchmarkEarned, String capital,
                    Optional<Double> trackingError)
    {
        var period = new Period(Kind.SINCE_FIRST_TRADE, OPENING, CLOSING, true);
        var zero = BigDecimal.ZERO;
        var breakdown = new PerformanceBreakdown(d(capital), zero, zero, zero, zero, zero, zero, zero, d(capital));
        var performance = new Performance(OPENING, CLOSING, "EUR", Optional.of(d("0.08")), Optional.of(d("0.07")),
                        breakdown);
        var result = new PeriodResult(period, performance, List.of(), zero, zero, List.of());
        var before = new BeforeTax(d(portfolioEarned), d(benchmarkEarned), d(capital), d(capital));
        var portfolioReturn = before.portfolioReturn();
        var comparison = new PeriodBenchmark(period, Optional.of(portfolioReturn), Optional.of(before.benchmarkReturn()),
                        Optional.of(before.portfolioReturn().subtract(before.benchmarkReturn())), List.of(),
                        Optional.of(before), Optional.of(portfolioReturn));
        var input = new PerformanceInput(PerformanceInput.State.OK, Optional.empty(), "EUR", List.of(period),
                        List.of(result), BenchmarkState.OK, Optional.of(CLOSING), List.of(comparison), List.of(), 0,
                        Optional.of("IE00SYNTH0001"), Optional.empty(), Optional.empty(), Optional.empty(), List.of(),
                        Optional.empty(), Optional.empty(), trackingError);
        return new PerformanceSection(input, new ReviewSignals.Result(List.of(), Map.of()));
    }

    private static String lead(PerformanceSection section)
    {
        return new OverviewSection(section, new ReviewSignals.Result(List.of(), Map.of()), null, List.of(), "")
                        .sinceFirstTradeLead();
    }

    /** 8% against 9% on 50,000: behind by EUR 500 and 1.00 pp. */
    private static String behind(Optional<Double> trackingError)
    {
        return lead(section("4000", "4500", "50000", trackingError));
    }

    private static String text(String html)
    {
        return html.replaceAll("<[^>]*>", "");
    }

    @Test
    public void testClearlyBehindInTheVerdict()
    {
        var html = behind(swing("0.40"));
        assertTrue(html.contains("<div class=\"verdict down\">Clearly behind the benchmark by EUR 500.00 and 1.00 "
                        + "<abbr title=\"percentage points\">pp</abbr> before taxes<details"), html);
    }

    @Test
    public void testAboutLevelInTheVerdict()
    {
        var html = behind(swing("3.00"));
        assertTrue(html.contains("<div class=\"verdict\">About level with the benchmark: EUR 500.00 and 1.00 "
                        + "<abbr title=\"percentage points\">pp</abbr> behind before taxes<details"), html);
    }

    @Test
    public void testWithinTheUsualSwingsInTheVerdict()
    {
        var html = behind(swing("0.80"));
        assertTrue(html.contains("<div class=\"verdict down\">Behind the benchmark, within the usual swings, by EUR 500.00"
                        + " and 1.00 <abbr title=\"percentage points\">pp</abbr> before taxes<details"), html);
        assertTrue(lead(section("4500", "4000", "50000", swing("0.80")))
                        .contains("<div class=\"verdict up\">Ahead of the benchmark, within the usual swings, by EUR 500.00"),
                        "ahead");
    }

    @Test
    public void testHistoryTooShortInTheVerdict()
    {
        var html = behind(Optional.empty());
        assertTrue(html.contains("<div class=\"verdict\">Behind the benchmark by EUR 500.00 and 1.00 "
                        + "<abbr title=\"percentage points\">pp</abbr> before taxes<details"), html);
        assertTrue(html.contains("<p class=\"vs level-note\">The history is too short to judge the size of the gap: at least"
                        + " 36 months are needed.</p>"), html);
        assertFalse(html.contains("<figure class=\"scale\""), html);
        assertFalse(html.contains("usual swing of this period"), html);
    }

    @Test
    public void testExplanationNamesTheUsualSwing()
    {
        var html = text(lead(section("8000", "10240", "100000", swing("5.00"))));
        assertTrue(html.contains("The usual swing of this period is 5.00 pp. A portfolio like this one ends within 5.00 pp of"
                        + " the benchmark in about two of three such periods by chance alone."), html);
    }

    @Test
    public void testLeadCardCarriesAStateOnlyWhenClear()
    {
        assertTrue(behind(swing("0.40")).startsWith("<div class=\"lead neg\" data-guide=\"lead\">"));
        assertTrue(lead(section("4500", "4000", "50000", swing("0.40")))
                        .startsWith("<div class=\"lead pos\" data-guide=\"lead\">"));
        // inside the usual swings, about level and without a level the card has no state background
        assertTrue(behind(swing("0.80")).startsWith("<div class=\"lead\" data-guide=\"lead\">"));
        assertTrue(behind(swing("3.00")).startsWith("<div class=\"lead\" data-guide=\"lead\">"));
        assertTrue(behind(Optional.empty()).startsWith("<div class=\"lead\" data-guide=\"lead\">"));
    }

    @Test
    public void testDifferenceAboutLevelStaysPlain()
    {
        var html = lead(section("8000", "10240", "100000", swing("5.00")));
        assertTrue(html.contains("<td class=\"pp\"><span class=\"even\">−2.24 <abbr title=\"percentage points\">pp</abbr></span>"),
                        html);
        assertTrue(html.contains("<td class=\"money\"><span class=\"even\">EUR −2,240.00</span>"), html);
        // beyond the usual swings the difference keeps its colour
        var clear = lead(section("8000", "10240", "100000", swing("1.00")));
        assertTrue(clear.contains("<td class=\"pp\"><span class=\"bad down\">−2.24 "), clear);
    }

    private static double markerX(String html)
    {
        var m = Pattern.compile("<line class=\"marker\" x1=\"([0-9.]+)\"").matcher(html);
        assertTrue(m.find(), html);
        return Double.parseDouble(m.group(1));
    }

    @Test
    public void testScaleMarkerInsideTheInnerRange()
    {
        var html = lead(section("8000", "10240", "100000", swing("5.00")));
        // the centre is 500; one usual swing reaches 160 to each side, so 2.24 of 5.00 pp behind is left of the centre
        // and inside the inner range
        var x = markerX(html);
        assertTrue(x < 500 && x > 340, "marker at " + x);
        assertTrue(html.contains("<rect class=\"inner\" x=\"340.0\""), html);
        assertTrue(html.contains("<rect class=\"outer\" x=\"186.4\""), html);
        // the scale stands under the verdict and has a text alternative
        assertTrue(html.indexOf("<figure class=\"scale\"") > html.indexOf("class=\"verdict")
                        && html.indexOf("<figure class=\"scale\"") < html.indexOf("<table class=\"lead-compare\">"), html);
        assertTrue(html.contains("role=\"img\" aria-label=\"Scale of the gap to the benchmark. Gap: 2.24 pp behind. "
                        + "Usual swing: 5.00 pp. Level: About level with the benchmark.\""), html);
        assertTrue(html.contains("<svg viewBox=\"0 0 1000 40\" preserveAspectRatio=\"none\" aria-hidden=\"true\""), html);
    }

    @Test
    public void testScaleMarkerFarOutsideSitsAtTheEnd()
    {
        // 9.00 pp ahead with a usual swing of 2.00 pp is 4.5 usual swings: the marker stops at the right end
        var html = lead(section("19000", "10000", "100000", swing("2.00")));
        assertEquals(980.0, markerX(html), 0.01);
        assertTrue(html.contains("Gap: 9.00 pp ahead. Usual swing: 2.00 pp. Level: Clearly ahead of the benchmark."), html);
        var left = lead(section("1000", "10000", "100000", swing("2.00")));
        assertEquals(20.0, markerX(left), 0.01);
    }

    @Test
    public void testNoScaleWithoutAUsualSwing()
    {
        assertFalse(behind(Optional.empty()).contains("<figure class=\"scale\""));
        assertFalse(behind(Optional.empty()).contains("<svg"));
    }

    @Test
    public void testPerformanceExcessFigureUsesTheSameLevel()
    {
        var about = section("8000", "10240", "100000", swing("5.00"));
        var item = about.panels().get(0).items().stream().filter(i -> i.label().equals(Texts.PerformanceExcessReturn))
                        .findFirst().orElseThrow();
        assertTrue(item.note().endsWith("About level with the benchmark"), item.note());
        assertFalse(item.signed(), "an about-level excess stays plain");
        assertTrue(item.hint().contains("The usual swing of this period is 5.00 pp."), item.hint());
        assertTrue(text(lead(about)).contains(item.note().substring(item.note().lastIndexOf(" · ") + 3)), item.note());
        var clear = section("8000", "10240", "100000", swing("1.00"));
        var clearItem = clear.panels().get(0).items().stream().filter(i -> i.label().equals(Texts.PerformanceExcessReturn))
                        .findFirst().orElseThrow();
        assertTrue(clearItem.note().endsWith("Clearly behind the benchmark"), clearItem.note());
        assertTrue(clearItem.signed());
        // no level without a usual swing: the figure and its note stay as before
        var none = section("8000", "10240", "100000", Optional.empty());
        var noneItem = none.panels().get(0).items().stream().filter(i -> i.label().equals(Texts.PerformanceExcessReturn))
                        .findFirst().orElseThrow();
        assertFalse(noneItem.note().contains("benchmark,") || noneItem.note().contains("level"), noneItem.note());
        assertTrue(noneItem.signed());
    }

    @Test
    public void testPeriodSinceTheFirstTradeWithPricesStartingLaterHasALevel()
    {
        // the benchmark has no return for the whole period, the money comparison from the comparison start exists
        var start = LocalDate.of(2024, 1, 1);
        var period = new Period(Kind.SINCE_FIRST_TRADE, OPENING, CLOSING, true);
        var zero = BigDecimal.ZERO;
        var breakdown = new PerformanceBreakdown(d("100000"), zero, zero, zero, zero, zero, zero, zero, d("100000"));
        var performance = new Performance(OPENING, CLOSING, "EUR", Optional.of(d("0.08")), Optional.of(d("0.07")),
                        breakdown);
        var result = new PeriodResult(period, performance, List.of(), zero, zero, List.of());
        var before = new BeforeTax(d("6500"), d("10000"), d("100000"), d("100000"));
        var comparison = new PeriodBenchmark(period, Optional.empty(), Optional.empty(), Optional.empty(), List.of(),
                        Optional.of(before), Optional.empty());
        var input = new PerformanceInput(PerformanceInput.State.OK, Optional.empty(), "EUR", List.of(period),
                        List.of(result), BenchmarkState.OK, Optional.of(CLOSING), List.of(comparison), List.of(), 0,
                        Optional.of("IE00SYNTH0001"), Optional.empty(), Optional.empty(), Optional.empty(), List.of(),
                        Optional.empty(), Optional.of(start), Optional.of(0.02));
        var html = lead(new PerformanceSection(input, new ReviewSignals.Result(List.of(), Map.of())));
        // 3.50 pp behind; the usual swing over the 731 days from the comparison start is 2.83 pp (over the four years from
        // the first trade it would be 4.00 pp, and the gap about level)
        assertTrue(html.contains("<div class=\"verdict down\">Behind the benchmark, within the usual swings, by EUR 3,500.00"), html);
        assertTrue(text(html).contains("The usual swing of this period is 2.83 pp."), html);
        assertTrue(html.contains("<figure class=\"scale\""), html);
        assertTrue(html.startsWith("<div class=\"lead\" data-guide=\"lead\">"), html);
    }
}
