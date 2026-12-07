package io.portfoliolens.page;

import java.math.BigDecimal;
import java.text.MessageFormat;
import java.util.Locale;

import io.portfoliolens.core.ExcessLevel.Level;
import io.portfoliolens.core.ExcessLevel.Reading;
import io.portfoliolens.core.MonthlyReturns;

/**
 * The words and the scale of the levels of a gap to the benchmark (change add-excess-levels), shared by the Overview
 * lead card, the Performance excess figure and the Strategy verdict so the three cannot differ.
 */
final class LevelWords
{
    /** Where the marker of the scale stops, in usual swings from the benchmark. */
    private static final double END = 3;
    private static final double LEFT = 20;
    private static final double RIGHT = 980;
    private static final double CENTRE = (LEFT + RIGHT) / 2;

    private LevelWords()
    {
    }

    /** The name of a level, the same in every view. */
    static String name(Level level)
    {
        return switch (level)
        {
            case ABOUT_LEVEL -> Texts.LevelAbout;
            case BEHIND_WITHIN -> Texts.LevelBehindWithin;
            case AHEAD_WITHIN -> Texts.LevelAheadWithin;
            case CLEARLY_BEHIND -> Texts.LevelClearlyBehind;
            case CLEARLY_AHEAD -> Texts.LevelClearlyAhead;
        };
    }

    /**
     * The verdict of a level; {@code by} stands for the size of the gap as the caller words it and is put in place of
     * a marker, so markup in it survives escaping. {@code basis} is empty or names the taxes.
     */
    static String verdict(Reading reading, String by, String basis)
    {
        var sign = reading.difference().signum();
        var template = switch (reading.level())
        {
            case ABOUT_LEVEL -> sign > 0 ? Texts.LevelVerdictAboutAhead : sign < 0 ? Texts.LevelVerdictAboutBehind
                            : Texts.LevelVerdictAboutEven;
            case BEHIND_WITHIN -> Texts.LevelVerdictBehindWithin;
            case AHEAD_WITHIN -> Texts.LevelVerdictAheadWithin;
            case CLEARLY_BEHIND -> Texts.LevelVerdictClearlyBehind;
            case CLEARLY_AHEAD -> Texts.LevelVerdictClearlyAhead;
        };
        return Html.escape(MessageFormat.format(template, "@@", basis)).replace("@@", by);
    }

    /** The size of a usual swing or a gap in percentage points, without a sign: {@code 5.00 pp}. */
    static String plainPoints(BigDecimal fraction)
    {
        return PerformanceSection.points(fraction.abs()).replace("+", "");
    }

    /** The explanation of the usual swing, as plain text. */
    static String explanation(Reading reading)
    {
        return MessageFormat.format(Texts.LevelExplanation, plainPoints(reading.swing()));
    }

    /** The line that stands where there is no level: the history is too short. */
    static String shortHistory()
    {
        return MessageFormat.format(Texts.LevelShortHistory, MonthlyReturns.MIN_MONTHS);
    }

    /** The text alternative of the scale: the gap, the usual swing and the level. */
    static String alternative(Reading reading)
    {
        var sign = reading.difference().signum();
        var gap = sign == 0 ? Texts.LevelGapNone
                        : MessageFormat.format(sign > 0 ? Texts.LevelGapAhead : Texts.LevelGapBehind,
                                        plainPoints(reading.difference()));
        return MessageFormat.format(Texts.LevelScaleAlt, gap, plainPoints(reading.swing()), name(reading.level()));
    }

    /**
     * The scale under the verdict: a line centred on the benchmark, the range of one usual swing and of 1.96 usual
     * swings on both sides, and a marker at the gap. A gap beyond three usual swings sits at the end of the line. The
     * drawing is an SVG without script; the labels are HTML, so text keeps its size, and the figure carries the text
     * alternative.
     */
    static String scale(Reading reading)
    {
        var swings = Math.max(-END, Math.min(END, reading.swings()));
        var unit = (RIGHT - CENTRE) / END;
        var x = CENTRE + swings * unit;
        var out = new StringBuilder("<figure class=\"scale\" role=\"img\" aria-label=\"")
                        .append(Html.escape(alternative(reading))).append("\"><svg viewBox=\"0 0 1000 40\""
                                        + " preserveAspectRatio=\"none\" aria-hidden=\"true\" focusable=\"false\">");
        band(out, "outer", 1.96, unit);
        band(out, "inner", 1, unit);
        out.append("<line class=\"axis\" x1=\"").append(num(LEFT)).append("\" x2=\"").append(num(RIGHT))
                        .append("\" y1=\"20\" y2=\"20\" vector-effect=\"non-scaling-stroke\"/>");
        out.append("<line class=\"mid\" x1=\"").append(num(CENTRE)).append("\" x2=\"").append(num(CENTRE))
                        .append("\" y1=\"6\" y2=\"34\" vector-effect=\"non-scaling-stroke\"/>");
        out.append("<line class=\"marker\" x1=\"").append(num(x)).append("\" x2=\"").append(num(x))
                        .append("\" y1=\"2\" y2=\"38\" vector-effect=\"non-scaling-stroke\"/></svg>");
        out.append("<figcaption><span class=\"scale-labels\"><span>").append(Html.escape(Texts.LevelScaleLabelBehind))
                        .append("</span><span>").append(Html.escape(Texts.LevelScaleLabelBenchmark))
                        .append("</span><span>").append(Html.escape(Texts.LevelScaleLabelAhead))
                        .append("</span></span><span class=\"scale-key\">").append(Html.escape(Texts.LevelScaleKey))
                        .append("</span></figcaption></figure>");
        return out.toString();
    }

    private static void band(StringBuilder out, String cls, double swings, double unit)
    {
        var from = CENTRE - swings * unit;
        out.append("<rect class=\"").append(cls).append("\" x=\"").append(num(from)).append("\" y=\"6\" width=\"")
                        .append(num(2 * swings * unit)).append("\" height=\"28\"/>");
    }

    private static String num(double value)
    {
        return String.format(Locale.ROOT, "%.1f", value);
    }
}
