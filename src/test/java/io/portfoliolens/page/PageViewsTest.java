package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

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
    public void testRowWithThreeSignalsShowsTwoChipsAndTheRest()
    {
        var cell = ReviewSection.chipCell(List.of(chip("Behind benchmark"), chip("Small position"), chip("Lot at loss")));
        assertTrue(cell.startsWith("<td class=\"chips\">") && cell.endsWith("</td>"), cell);
        assertEquals(2, occurrences(cell, "<a class=\"chip\" "), cell);
        assertTrue(cell.contains(">Behind benchmark</a>") && cell.contains(">Small position</a>"), cell);
        assertFalse(cell.contains(">Lot at loss</a>"), cell);
        // "+1" leads to the first signal of the row
        assertTrue(cell.contains("<a class=\"chip more\" href=\"#sig-behind-benchmark\" data-signal=\"sig-behind-benchmark\""
                        + " title=\"1 more signal\">+1</a>"), cell);
    }

    @Test
    public void testRowWithFewerSignalsHasNoCount()
    {
        var two = ReviewSection.chipCell(List.of(chip("Behind benchmark"), chip("Small position")));
        assertEquals(2, occurrences(two, "<a class=\"chip\" "));
        assertFalse(two.contains("chip more"), two);
        assertEquals("<td class=\"chips\"></td>", ReviewSection.chipCell(List.of()));
        var four = ReviewSection.chipCell(List.of(chip("A one"), chip("B two"), chip("C three"), chip("D four")));
        assertTrue(four.contains("title=\"2 more signals\">+2</a>"), four);
    }

    @Test
    public void testChipsKeepTheirFullLabelInTheTitle()
    {
        var cell = ReviewSection.chipCell(List.of(chip("Behind benchmark")));
        assertTrue(cell.contains("title=\"Behind benchmark\">Behind benchmark</a>"), cell);
    }
}
