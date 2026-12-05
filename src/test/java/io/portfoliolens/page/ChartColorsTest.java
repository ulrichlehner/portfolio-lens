package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

public class ChartColorsTest
{
    @Test
    public void testTileCarriesItsDirectPartForTheStylesheetMix()
    {
        assertEquals("--d:0%", ChartColors.tileStyle(0));
        assertEquals("--d:100%", ChartColors.tileStyle(1));
        assertEquals("--d:50%", ChartColors.tileStyle(0.5));
    }

    @Test
    public void testTwentyStepsAndClamping()
    {
        assertEquals(50, ChartColors.directPercent(0.51));
        assertEquals(55, ChartColors.directPercent(0.525));
        assertEquals(100, ChartColors.directPercent(3));
        assertEquals(0, ChartColors.directPercent(-1));
    }

    @Test
    public void testTheStylesheetMixesTheTwoTokens()
    {
        assertTrue(Style.CSS.contains(".tm-tile{fill:color-mix(in srgb,var(--c-direct) var(--d),var(--c-indirect))"));
    }
}
