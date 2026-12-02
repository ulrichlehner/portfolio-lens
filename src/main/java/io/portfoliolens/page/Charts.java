package io.portfoliolens.page;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;

/**
 * The small charts of the page (design D1, D2). They add no element: a table bar is a background of the cell that
 * holds the value, and a Review chart is a stack of background layers on one element. Positions are percentages of
 * the element's width, so the charts follow the fixed column widths and need no script.
 * <p>
 * Colours are the data colour tokens of {@code Style}: {@code --c-pos} (green) and {@code --c-neg} (red) for the sign of a value,
 * {@code --c-bench} for the benchmark, the exposure colours for shares. A threshold is a dashed line in the text
 * colour, because it is a rule rather than data.
 */
final class Charts
{
    static final String POS = "--c-pos";
    static final String NEG = "--c-neg";
    static final String BENCH = "--c-bench";
    static final String DIRECT = "--c-direct";
    static final String INDIRECT = "--c-indirect";
    static final String TOTAL = "--muted";
    static final String SHARE = "--c-share";
    static final String SHARE_2 = "--c-share-2";
    static final String COST = "--c-cost";
    /** The portfolio as a comparison dot, set apart from the benchmark colour. */
    static final String PORTFOLIO = "--fg";

    /** Height of one track of a Review chart, the gap between tracks, the top margin and the number of tracks. */
    static final int TRACK = 7;
    static final int GAP = 4;
    static final int TOP = 2;
    static final int TRACKS = 3;
    static final int HEIGHT = TOP * 2 + TRACKS * TRACK + (TRACKS - 1) * GAP;

    private Charts()
    {
    }

    /** The value range of a chart. It always contains zero, so bars start at a common zero line. */
    record Domain(double min, double max)
    {
        static Domain of(Collection<Double> values)
        {
            double min = 0, max = 0;
            for (var v : values)
            {
                min = Math.min(min, v);
                max = Math.max(max, v);
            }
            if (max - min <= 0)
                max = min + 1;
            return new Domain(min, max);
        }

        /** A range from the smallest to the largest value, without zero, with a margin at both ends. */
        static Domain span(Collection<Double> values)
        {
            double min = Double.MAX_VALUE, max = -Double.MAX_VALUE;
            for (var v : values)
            {
                min = Math.min(min, v);
                max = Math.max(max, v);
            }
            if (values.isEmpty())
                return new Domain(0, 1);
            var margin = Math.max((max - min) * 0.04, Math.abs(max) * 0.001 + 0.01);
            return new Domain(min - margin, max + margin);
        }

        /** The range widened at both ends by a share of its width, so marks at the ends are not cut. */
        Domain padded(double share)
        {
            var margin = (max - min) * share;
            return new Domain(min - margin, max + margin);
        }

        boolean holdsZero()
        {
            return min <= 0 && max >= 0;
        }

        /** The position of a value in percent of the width, clamped to the chart. */
        double at(double value)
        {
            return Math.max(0, Math.min(100, (value - min) / (max - min) * 100));
        }

        double zero()
        {
            return at(0);
        }
    }

    static double d(BigDecimal value)
    {
        return value.doubleValue();
    }

    static String pct(double value)
    {
        var text = String.format(Locale.ROOT, "%.1f", value);
        return (text.endsWith(".0") ? text.substring(0, text.length() - 2) : text) + "%";
    }

    static String colourOf(double value)
    {
        return value < 0 ? NEG : POS;
    }

    /**
     * The custom properties of a table cell with a bar from {@code from} to {@code to}: zero line {@code --z}, bar
     * start {@code --a}, bar end {@code --b} and colour {@code --bc}. A bar is at least half a percent wide, so a
     * small value stays visible.
     */
    static String cellBar(Domain domain, double from, double to, String colour)
    {
        var a = domain.at(Math.min(from, to));
        var b = Math.max(domain.at(Math.max(from, to)), a + 0.5);
        return zeroProperty(domain) + "--a:" + pct(a) + ";--b:" + pct(Math.min(b, 100)) + ";--bc:var(" + colour + ")";
    }

    /** A bar from zero to the value, coloured by its sign. */
    static String cellBar(Domain domain, double value)
    {
        return cellBar(domain, 0, value, colourOf(value));
    }

    /** A total in a waterfall: a mark at the value instead of a bar, because its length from zero is not a step. */
    static String cellMark(Domain domain, double value)
    {
        var at = domain.at(value);
        var a = Math.max(0, Math.min(at, 100) - 0.6);
        return zeroProperty(domain) + "--a:" + pct(a) + ";--b:" + pct(Math.min(a + 1.2, 100)) + ";--bc:var(" + TOTAL
                        + ")";
    }

    /** The zero line; without it the style draws none. */
    private static String zeroProperty(Domain domain)
    {
        return domain.holdsZero() ? "--z:" + pct(domain.zero()) + ";" : "";
    }

    /** The background layers of one Review chart: bars and dots on tracks, threshold and zero lines. */
    static final class Layers
    {
        private final Domain domain;
        private final List<String> images = new ArrayList<>();
        private final List<String> sizes = new ArrayList<>();
        private final List<String> positions = new ArrayList<>();
        private final List<String> repeats = new ArrayList<>();

        Layers(Domain domain)
        {
            this.domain = domain;
        }

        private static int top(int track)
        {
            return TOP + track * (TRACK + GAP);
        }

        private void add(String image, String size, String position, String repeat)
        {
            images.add(image);
            sizes.add(size);
            positions.add(position);
            repeats.add(repeat);
        }

        /** A bar on a track from one value to another. */
        Layers bar(int track, double from, double to, String colour)
        {
            var a = domain.at(Math.min(from, to));
            var b = Math.min(100, Math.max(domain.at(Math.max(from, to)), a + 0.5));
            add("linear-gradient(to right,transparent " + pct(a) + ",var(" + colour + ") " + pct(a) + " " + pct(b)
                            + ",transparent " + pct(b) + ")", "100% " + TRACK + "px", "0 " + top(track) + "px",
                            "no-repeat");
            return this;
        }

        /** A bar on a track from zero to the value, coloured by its sign. */
        Layers bar(int track, double value)
        {
            return bar(track, 0, value, colourOf(value));
        }

        /** A dot on a track, for a benchmark or a comparison value. */
        Layers dot(int track, double at, String colour)
        {
            var y = top(track) + TRACK / 2.0;
            add("radial-gradient(circle at " + pct(domain.at(at)) + " " + y + "px,var(" + colour
                            + ") 3.5px,var(--bg) 4px,var(--bg) 5px,transparent 5.5px)", "100% 100%", "0 0", "no-repeat");
            return this;
        }

        /** A dashed vertical line at the threshold. */
        Layers threshold(double at)
        {
            add("linear-gradient(var(--fg) 50%,transparent 50%)", "1px 4px", pct(domain.at(at)) + " 0", "repeat-y");
            return this;
        }

        /** The zero line, when zero is inside the chart. */
        Layers zero()
        {
            add("linear-gradient(var(--muted),var(--muted))", "1px 100%", pct(domain.zero()) + " 0", "no-repeat");
            return this;
        }

        /** The inline style of the element; the first layer is drawn on top. */
        String style()
        {
            return "background-image:" + String.join(",", images.reversed()) + ";background-size:"
                            + String.join(",", sizes.reversed()) + ";background-position:"
                            + String.join(",", positions.reversed()) + ";background-repeat:"
                            + String.join(",", repeats.reversed());
        }

        int layers()
        {
            return images.size();
        }
    }
}
