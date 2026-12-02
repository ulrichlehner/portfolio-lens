package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.List;
import java.util.OptionalDouble;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.MonthlyReturns.GrowthPoint;

/** The growth chart and the gold line of the lead card (change lead-chart-and-gold), on invented figures. */
public class GrowthChartTest
{
    private static GrowthPoint p(String date, double portfolio, double benchmark, OptionalDouble gold)
    {
        return new GrowthPoint(LocalDate.parse(date), portfolio, benchmark, gold);
    }

    @Test
    public void testThreeLinesWithEndValuesAndTextEquivalent()
    {
        var points = List.of(p("2026-01-20", 100, 100, OptionalDouble.of(100)),
                        p("2026-02-20", 101.5, 102, OptionalDouble.of(90)),
                        p("2026-03-20", 100.99, 104, OptionalDouble.of(110)));
        var html = GrowthChart.html(points, "Gold");
        assertEquals(3, html.split("<polyline ", -1).length - 1);
        // the portfolio is drawn last, so it lies on top
        assertTrue(html.lastIndexOf("<polyline class=\"port\"") > html.lastIndexOf("<polyline class=\"gold\""));
        assertTrue(html.contains("vector-effect=\"non-scaling-stroke\""));
        for (var end : List.of(">101.0</span>", ">104.0</span>", ">110.0</span>"))
            assertTrue(html.contains(end), end);
        assertTrue(html.contains("<li class=\"gold\">Gold</li>"));
        // the values as a table, one row per boundary
        var details = html.substring(html.indexOf("<details class=\"growth-values\">"));
        assertEquals(4, details.split("<tr>", -1).length - 1);
        assertTrue(details.contains("<td>90.0</td>"));
    }

    @Test
    public void testWithoutGoldAndTooShort()
    {
        var points = List.of(p("2026-01-20", 100, 100, OptionalDouble.empty()),
                        p("2026-02-20", 99, 101, OptionalDouble.empty()), p("2026-03-20", 98, 102, OptionalDouble.empty()));
        var html = GrowthChart.html(points, "Gold");
        assertEquals(2, html.split("<polyline ", -1).length - 1);
        assertFalse(html.contains("class=\"gold\""));
        assertEquals("", GrowthChart.html(points.subList(0, 2), "Gold"));
    }

    @Test
    public void testEndLabelsDoNotOverlap()
    {
        // three lines ending at almost the same value get labels at least one line height apart
        var points = List.of(p("2026-01-20", 100, 100, OptionalDouble.of(100)),
                        p("2026-02-20", 120, 80, OptionalDouble.of(100)),
                        p("2026-03-20", 105, 105.2, OptionalDouble.of(105.1)));
        var html = GrowthChart.html(points, "Gold");
        var tops = java.util.regex.Pattern.compile("growth-end [a-z]+\" style=\"top:([0-9.]+)%").matcher(html).results()
                        .map(m -> Double.parseDouble(m.group(1))).sorted().toList();
        assertEquals(3, tops.size());
        for (int i = 1; i < tops.size(); i++)
            assertTrue(tops.get(i) - tops.get(i - 1) >= 10.9, tops.toString());
    }
}
