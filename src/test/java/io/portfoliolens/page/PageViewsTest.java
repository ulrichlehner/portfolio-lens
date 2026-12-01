package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.Optional;
import java.util.List;
import java.util.regex.Pattern;

import io.portfoliolens.core.BenchmarkState;
import io.portfoliolens.core.ReviewSignals;
import io.portfoliolens.core.ReviewSignals.LeftOut;
import io.portfoliolens.core.ReviewSignals.LotSubject;
import io.portfoliolens.core.ReviewSignals.Measure;
import io.portfoliolens.core.ReviewSignals.Metric;
import io.portfoliolens.core.SignalKind;

import org.junit.jupiter.api.Test;

/** The chip column and the view list, on invented values. */
public class PageViewsTest
{
    private static ReviewSection.Chip chip(String label)
    {
        return new ReviewSection.Chip(label, "sig-" + label.toLowerCase().replace(' ', '-'));
    }

    private static int occurrences(String text, String part)
    {
        return text.split(java.util.regex.Pattern.quote(part), -1).length - 1;
    }

    @Test
    public void testRowShowsTheChipsThatFitWholeAndCountsTheRest()
    {
        var cell = ReviewSection.chipCell(List.of(chip("Behind benchmark"), chip("Small position"), chip("Lot at loss")));
        assertTrue(cell.startsWith("<td class=\"chips\">") && cell.endsWith("</td>"), cell);
        // two long labels do not fit whole, so the first is shown and the others are counted
        assertEquals(1, occurrences(cell, "<a class=\"chip\" "), cell);
        assertTrue(cell.contains(">Behind benchmark</a>"), cell);
        // "+2" leads to the first signal of the row and names the others
        assertTrue(cell.contains("<a class=\"chip more\" href=\"#sig-behind-benchmark\" data-signal=\"sig-behind-benchmark\""
                        + " title=\"Small position, Lot at loss\">+2</a>"), cell);
    }

    @Test
    public void testShortLabelsShareTheColumnAndOneChipAlwaysShows()
    {
        var two = ReviewSection.chipCell(List.of(chip("Lot at loss"), chip("Overlap")));
        assertEquals(2, occurrences(two, "<a class=\"chip\" "));
        assertFalse(two.contains("chip more"), two);
        assertEquals("<td class=\"chips\"></td>", ReviewSection.chipCell(List.of()));
        var four = ReviewSection.chipCell(List.of(chip("A one"), chip("B two"), chip("C three"), chip("D four"),
                        chip("E five long label")));
        // 7 + 7 + 9 characters fit, the fourth would pass the 28 of the column
        assertEquals(3, occurrences(four, "<a class=\"chip\" "), four);
        assertTrue(four.contains("title=\"D four, E five long label\">+2</a>"), four);
        var one = ReviewSection.chipCell(List.of(chip("A label longer than the whole chip column")));
        assertEquals(1, occurrences(one, "<a class=\"chip\" "), one);
    }

    @Test
    public void testChipsKeepTheirFullLabelInTheTitle()
    {
        var cell = ReviewSection.chipCell(List.of(chip("Behind benchmark")));
        assertTrue(cell.contains("title=\"Behind benchmark\">Behind benchmark</a>"), cell);
    }

    private static ReviewSignals.Signal lot(String uuid, String name, String date, String shares, String lotReturn,
                    String value)
    {
        var measure = new Measure(Metric.LOT_RETURN, new BigDecimal(lotReturn), Optional.empty(), Optional.empty(),
                        Optional.empty());
        return new ReviewSignals.Signal(SignalKind.LOT_AT_LOSS,
                        new LotSubject(uuid, name, LocalDate.parse(date), new BigDecimal(shares)), List.of(measure),
                        SignalKind.LOT_AT_LOSS.threshold(), new BigDecimal(value));
    }

    private static int count(String text, String part)
    {
        return occurrences(text, part);
    }

    @Test
    public void testMissingBenchmarkNamesItsCause()
    {
        var kinds = new ArrayList<ReviewSignals.KindResult>();
        for (var kind : SignalKind.values())
            kinds.add(new ReviewSignals.KindResult(kind,
                            kind == SignalKind.BEHIND_BENCHMARK || kind == SignalKind.RETURN_FOR_RISK
                                            ? Optional.of(ReviewSignals.NotEvaluated.NO_BENCHMARK)
                                            : Optional.empty(),
                            List.of()));
        var leftOut = new EnumMap<LeftOut, Integer>(LeftOut.class);
        for (var reason : LeftOut.values())
            leftOut.put(reason, 0);
        var result = new ReviewSignals.Result(kinds, leftOut);
        var expected = java.util.Map.of(BenchmarkState.NOT_CONFIGURED, "turned off with LENS_BENCHMARK=none",
                        BenchmarkState.NO_KEY, "needs an Eulerpool API key",
                        BenchmarkState.NOT_CONFIRMED, "LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true",
                        BenchmarkState.UNKNOWN_CURRENCY, "does not state the currency",
                        BenchmarkState.UNAVAILABLE, "could not be loaded");
        expected.forEach((state, text) -> {
            var html = new ReviewSection(result, "EUR", state).html();
            // the performance card names both kinds as not evaluated, with the cause
            var card = html.substring(html.indexOf("id=\"review-group-behind-benchmark\""),
                            html.indexOf("id=\"review-group-fund-duplication\""));
            assertTrue(card.contains("Not evaluated: Behind benchmark, Return for risk: ") && card.contains(text),
                            state + " " + card);
        });
    }

    @Test
    public void testLotsAreGroupedPerInstrumentWithAscendingReturns()
    {
        var lots = List.of(lot("a", "Synthetic Alpha", "2025-01-10", "5", "-0.15", "500"),
                        lot("a", "Synthetic Alpha", "2025-03-10", "3", "-0.40", "300"),
                        lot("b", "Synthetic Beta", "2025-02-01", "7", "-0.22", "2000"),
                        lot("a", "Synthetic Alpha", "2025-05-10", "2", "-0.11", "200"));
        var kinds = new ArrayList<ReviewSignals.KindResult>();
        for (var kind : SignalKind.values())
            kinds.add(new ReviewSignals.KindResult(kind, Optional.empty(),
                            kind == SignalKind.LOT_AT_LOSS ? lots : List.of()));
        var leftOut = new EnumMap<LeftOut, Integer>(LeftOut.class);
        for (var reason : LeftOut.values())
            leftOut.put(reason, 0);
        var html = new ReviewSection(new ReviewSignals.Result(kinds, leftOut), "EUR", BenchmarkState.OK).html();

        // the tile counts the four lots and is not muted
        assertTrue(html.contains("<a class=\"tile\" href=\"#review-group-lot-at-loss\""), html);
        assertTrue(html.contains("<span class=\"l\">Lots</span><span class=\"f\">4</span>"), html);
        var block = html.substring(html.indexOf("id=\"review-lot-at-loss\""),
                        html.indexOf("id=\"review-group-costs-vs-result\""));
        var chunks = block.split("<p class=\"group\">");
        assertEquals(3, chunks.length);
        // the instrument with the larger summed value comes first
        assertTrue(chunks[1].startsWith("Synthetic Beta · 1 lot</p>"), chunks[1]);
        assertTrue(chunks[2].startsWith("Synthetic Alpha · 3 lots</p>"), chunks[2]);
        assertEquals(1, count(chunks[1], "<details class=\"signal\""));
        assertEquals(3, count(chunks[2], "<details class=\"signal\""));
        // a lot row names its shares, the purchase date in its context line, and the lot return in bold
        var shown = Pattern.compile("<span class=\"n\" title=\"[^\"]*\" data-sub=\"bought [0-9-]+\">([0-9.]+) shares</span>"
                        + "([^<]*)<span class=\"sc\"").matcher(chunks[2]);
        var returns = new ArrayList<String>();
        while (shown.find())
            returns.add(shown.group(2));
        assertEquals(List.of("\u221240.00%", "\u221215.00%", "\u221211.00%"), returns.stream()
                        .map(r -> r.replaceAll("[^\\u2212\\d.%]", "")).toList());
    }
}
