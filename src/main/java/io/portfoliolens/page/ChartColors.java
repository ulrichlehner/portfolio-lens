package io.portfoliolens.page;

/**
 * Colours of the company charts, ported from the user's fork: {@code --c-direct} (green) for value held directly,
 * {@code --c-indirect} (blue) for value held through funds. A treemap tile blends between them by the direct part of
 * its company: the tile carries that part as {@code --d}, and the stylesheet mixes the two tokens with it, so the
 * colours live only on {@code :root}.
 */
public final class ChartColors
{
    private ChartColors()
    {
    }

    /** The direct part of a company in percent, in 20 steps of 5, clamped to 0 to 100. */
    public static int directPercent(double directFraction)
    {
        return (int) Math.round(Math.max(0, Math.min(1, directFraction)) * 20) * 5;
    }

    /** The style attribute value of a treemap tile. */
    public static String tileStyle(double directFraction)
    {
        return "--d:" + directPercent(directFraction) + "%";
    }
}
