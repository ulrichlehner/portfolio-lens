package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

/** The small charts of the page: value ranges, table cell bars and Review chart layers, on invented values. */
public class ChartsTest
{
    private static double property(String style, String name)
    {
        var m = Pattern.compile("--" + name + ":([0-9.]+)%").matcher(style);
        assertTrue(m.find(), name + " in " + style);
        return Double.parseDouble(m.group(1));
    }

    private static String list(String style, String property)
    {
        var m = Pattern.compile(property + ":([^;]*)").matcher(style);
        assertTrue(m.find(), property + " in " + style);
        return m.group(1);
    }

    /** The number of top-level entries of a comma separated list, ignoring commas inside parentheses. */
    private static int entries(String list)
    {
        int depth = 0, count = 1;
        for (char c : list.toCharArray())
        {
            if (c == '(')
                depth++;
            else if (c == ')')
                depth--;
            else if (c == ',' && depth == 0)
                count++;
        }
        return count;
    }

    @Test
    public void testDomainOfAlwaysContainsZeroAndScales()
    {
        var domain = Charts.Domain.of(List.of(-1.0, 3.0));
        assertTrue(domain.holdsZero());
        assertEquals(25, domain.zero(), 1e-9);
        assertEquals(0, domain.at(-1), 1e-9);
        assertEquals(100, domain.at(3), 1e-9);
        var positive = Charts.Domain.of(List.of(2.0, 4.0));
        assertTrue(positive.holdsZero());
        assertEquals(0, positive.zero(), 1e-9);
        assertEquals(50, positive.at(2), 1e-9);
        var negative = Charts.Domain.of(List.of(-4.0, -2.0));
        assertEquals(100, negative.zero(), 1e-9);
        // no values or equal values still give a range of positive width
        var empty = Charts.Domain.of(List.of());
        assertTrue(empty.max() > empty.min());
        assertTrue(Charts.Domain.of(List.of(0.0, 0.0)).max() > 0);
    }

    @Test
    public void testDomainSpanHasNoZeroAndKeepsAMargin()
    {
        var domain = Charts.Domain.span(List.of(1000.0, 1100.0));
        assertFalse(domain.holdsZero());
        assertTrue(domain.at(1000) > 0 && domain.at(1000) < 10, "min " + domain.at(1000));
        assertTrue(domain.at(1100) < 100 && domain.at(1100) > 90, "max " + domain.at(1100));
        assertTrue(domain.at(1000) < domain.at(1050) && domain.at(1050) < domain.at(1100));
        assertEquals(new Charts.Domain(0, 1), Charts.Domain.span(List.of()));
        // one value only still gives a range
        var single = Charts.Domain.span(List.of(500.0));
        assertTrue(single.max() > single.min());
    }

    @Test
    public void testAtClampsToTheChart()
    {
        var domain = Charts.Domain.of(List.of(-1.0, 3.0));
        assertEquals(0, domain.at(-100), 0);
        assertEquals(100, domain.at(100), 0);
    }

    @Test
    public void testCellBarForAPositiveValue()
    {
        var domain = Charts.Domain.of(List.of(-1.0, 3.0));
        var style = Charts.cellBar(domain, 2);
        assertEquals(25, property(style, "z"), 0.05);
        assertEquals(25, property(style, "a"), 0.05);
        assertEquals(75, property(style, "b"), 0.05);
        assertTrue(style.endsWith("--bc:var(--c-pos)"), style);
    }

    @Test
    public void testCellBarForANegativeValue()
    {
        var domain = Charts.Domain.of(List.of(-1.0, 3.0));
        var style = Charts.cellBar(domain, -1);
        assertEquals(25, property(style, "z"), 0.05);
        assertEquals(0, property(style, "a"), 0.05);
        assertEquals(25, property(style, "b"), 0.05);
        assertTrue(style.endsWith("--bc:var(--c-neg)"), style);
    }

    @Test
    public void testCellBarWithoutZeroInTheRangeHasNoZeroLine()
    {
        var domain = Charts.Domain.span(List.of(100.0, 200.0));
        var style = Charts.cellBar(domain, 120, 180, Charts.TOTAL);
        assertFalse(style.contains("--z:"), style);
        assertTrue(property(style, "a") < property(style, "b"));
        assertTrue(style.endsWith("--bc:var(--muted)"), style);
        // from and to may come in either order
        assertEquals(style, Charts.cellBar(domain, 180, 120, Charts.TOTAL));
    }

    @Test
    public void testCellBarIsAtLeastHalfAPercentWide()
    {
        var domain = Charts.Domain.of(List.of(-1000.0, 1000.0));
        var style = Charts.cellBar(domain, 0.001);
        assertTrue(property(style, "b") - property(style, "a") >= 0.5 - 1e-9, style);
        var zero = Charts.cellBar(domain, 0);
        assertTrue(property(zero, "b") - property(zero, "a") >= 0.5 - 1e-9, zero);
    }

    @Test
    public void testCellMarkIsNarrowAndMuted()
    {
        var domain = Charts.Domain.span(List.of(100.0, 200.0));
        var style = Charts.cellMark(domain, 150);
        assertTrue(style.contains("--bc:var(--muted)"), style);
        var width = property(style, "b") - property(style, "a");
        assertTrue(width > 0 && width <= 1.5, style);
        var middle = (property(style, "a") + property(style, "b")) / 2;
        assertEquals(domain.at(150), middle, 0.2);
    }

    @Test
    public void testColourFollowsTheSign()
    {
        assertEquals("--c-neg", Charts.colourOf(-0.01));
        assertEquals("--c-pos", Charts.colourOf(0.01));
        assertEquals("--c-pos", Charts.colourOf(0));
    }

    @Test
    public void testPctDropsAZeroDecimal()
    {
        assertEquals("25%", Charts.pct(25));
        assertEquals("29.7%", Charts.pct(29.7));
        assertEquals("0%", Charts.pct(0));
    }

    @Test
    public void testLayersStyleHasOneEntryPerLayerInEveryList()
    {
        var domain = Charts.Domain.of(List.of(-1.0, 3.0));
        var layers = new Charts.Layers(domain).zero().threshold(1).bar(0, 2).bar(1, -1).dot(2, 1.5, Charts.BENCH);
        assertEquals(5, layers.layers());
        var style = layers.style();
        assertTrue(style.startsWith("background-image:"), style);
        for (var property : List.of("background-image", "background-size", "background-position",
                        "background-repeat"))
            assertEquals(5, entries(list(style, property)), property + " in " + style);
        assertNotNull(style);
    }

    @Test
    public void testLayerKinds()
    {
        var domain = Charts.Domain.of(List.of(-1.0, 3.0));
        var threshold = new Charts.Layers(domain).threshold(1).style();
        assertEquals("repeat-y", list(threshold, "background-repeat"));
        assertTrue(list(threshold, "background-image").contains("linear-gradient"), threshold);
        var dot = new Charts.Layers(domain).dot(0, 1, Charts.BENCH).style();
        assertTrue(list(dot, "background-image").startsWith("radial-gradient("), dot);
        assertTrue(dot.contains("var(--c-bench)"), dot);
        var bar = new Charts.Layers(domain).bar(0, -1).style();
        assertTrue(bar.contains("var(--c-neg)") && bar.contains("no-repeat"), bar);
        assertEquals(0, new Charts.Layers(domain).layers());
    }
}
