package io.portfoliolens.page;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.function.ToDoubleFunction;

import io.portfoliolens.core.MonthlyReturns.GrowthPoint;

/**
 * The growth of 100 in the lead card (change lead-chart-and-gold, D1, D4): one line each for the portfolio, the
 * benchmark and gold, drawn on the server. The lines are an SVG stretched over the plot with strokes of constant
 * width; the end values, the dates and the legend are HTML, so text keeps its size at any width. A table of the
 * values is the text equivalent.
 */
final class GrowthChart
{
    /** The smallest distance of two end labels, in percent of the plot height. */
    private static final double LABEL_GAP = 11;

    private record Series(String cls, String label, ToDoubleFunction<GrowthPoint> value)
    {
    }

    private GrowthChart()
    {
    }

    static String html(List<GrowthPoint> points, String goldLabel)
    {
        if (points.size() < 3)
            return "";
        var series = new ArrayList<Series>();
        series.add(new Series("port", Texts.GrowthPortfolio, GrowthPoint::portfolio));
        series.add(new Series("bench", Texts.GrowthBenchmark, GrowthPoint::benchmark));
        var withGold = points.get(0).gold().isPresent();
        if (withGold)
            series.add(new Series("gold", goldLabel, p -> p.gold().getAsDouble()));

        double min = 100, max = 100;
        for (var p : points)
            for (var s : series)
            {
                min = Math.min(min, s.value().applyAsDouble(p));
                max = Math.max(max, s.value().applyAsDouble(p));
            }
        var margin = Math.max((max - min) * 0.06, 0.5);
        min -= margin;
        max += margin;

        var out = new StringBuilder("<figure class=\"growth\"><figcaption>").append(e(Texts.GrowthTitle))
                        .append(PageWriter.hint(Texts.GrowthHint)).append("</figcaption><ul class=\"growth-legend\">");
        for (var s : series)
            out.append("<li class=\"").append(s.cls()).append("\">").append(e(s.label())).append("</li>");
        out.append("</ul><div class=\"growth-plot\"><svg viewBox=\"0 0 1000 1000\" preserveAspectRatio=\"none\""
                        + " aria-hidden=\"true\" focusable=\"false\">");
        var base = y(100, min, max) * 10;
        out.append("<line class=\"base\" x1=\"0\" x2=\"1000\" y1=\"").append(fmt(base)).append("\" y2=\"")
                        .append(fmt(base)).append("\" vector-effect=\"non-scaling-stroke\"/>");
        // the portfolio last, so it is drawn on top
        for (int i = series.size() - 1; i >= 0; i--)
        {
            var s = series.get(i);
            out.append("<polyline class=\"").append(s.cls()).append("\" vector-effect=\"non-scaling-stroke\" points=\"");
            for (int k = 0; k < points.size(); k++)
            {
                var x = 1000.0 * k / (points.size() - 1);
                out.append(k == 0 ? "" : " ").append(fmt(x)).append(',')
                                .append(fmt(y(s.value().applyAsDouble(points.get(k)), min, max) * 10));
            }
            out.append("\"/>");
        }
        out.append("</svg>");
        // end labels, moved apart so they do not overlap
        var last = points.get(points.size() - 1);
        var ends = new ArrayList<double[]>();
        for (int i = 0; i < series.size(); i++)
            ends.add(new double[] { i, y(series.get(i).value().applyAsDouble(last), min, max) });
        ends.sort(Comparator.comparingDouble(a -> a[1]));
        for (int i = 1; i < ends.size(); i++)
            ends.get(i)[1] = Math.max(ends.get(i)[1], ends.get(i - 1)[1] + LABEL_GAP);
        var overflow = ends.get(ends.size() - 1)[1] - 100;
        if (overflow > 0)
            for (var end : ends)
                end[1] -= overflow;
        for (var end : ends)
        {
            var s = series.get((int) end[0]);
            out.append("<span class=\"growth-end ").append(s.cls()).append("\" style=\"top:")
                            .append(fmt(Math.max(0, end[1]))).append("%\">")
                            .append(e(number(s.value().applyAsDouble(last)))).append("</span>");
        }
        out.append("</div><div class=\"growth-axis\"><span>").append(e(Values.Date.format(points.get(0).date())))
                        .append("</span><span>").append(e(Values.Date.format(last.date()))).append("</span></div>");
        // the text equivalent (guide "Text equivalent")
        out.append("<details class=\"growth-values\"><summary>").append(e(Texts.GrowthValues))
                        .append("</summary><table><thead><tr><th>").append(e(Texts.GrowthDate)).append("</th>");
        for (var s : series)
            out.append("<th>").append(e(s.label())).append("</th>");
        out.append("</tr></thead><tbody>");
        for (var p : points)
        {
            out.append("<tr><td>").append(e(Values.Date.format(p.date()))).append("</td>");
            for (var s : series)
                out.append("<td>").append(e(number(s.value().applyAsDouble(p)))).append("</td>");
            out.append("</tr>");
        }
        return out.append("</tbody></table></details></figure>").toString();
    }

    /** Distance from the top in percent of the plot height. */
    private static double y(double value, double min, double max)
    {
        return (max - value) / (max - min) * 100;
    }

    private static String e(String text)
    {
        return Html.escape(text);
    }

    static String number(double value)
    {
        return String.format(Locale.ROOT, "%.1f", value);
    }

    private static String fmt(double value)
    {
        return String.format(Locale.ROOT, "%.1f", value);
    }
}
