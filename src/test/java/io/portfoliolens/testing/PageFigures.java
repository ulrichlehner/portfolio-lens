package io.portfoliolens.testing;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.NavigableSet;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.HashSet;
import java.util.regex.Pattern;

import com.google.gson.JsonElement;
import com.google.gson.JsonParser;

/**
 * The figures a page shows, and whether the page data holds each of them (change add-page-data-contract).
 * <p>
 * A figure is a number in a text of the page, including the period variants the page keeps as embedded HTML. A figure is
 * found in the page data when the data holds a number that the page's rounding turns into it, as is or as a
 * percentage, or a count of a list, or a sum of one field over a list.
 */
public final class PageFigures
{
    private static final Pattern SCRIPT = Pattern.compile("<script(?![^>]*application/json)[^>]*>.*?</script>|<style[^>]*>.*?</style>",
                    Pattern.DOTALL);
    private static final Pattern VARIANTS = Pattern.compile(
                    "<script type=\"application/json\" id=\"(ov-data|perf-data)\"[^>]*>(.*?)</script>", Pattern.DOTALL);
    private static final Pattern OTHER_JSON = Pattern.compile("<script type=\"application/json\"[^>]*>.*?</script>",
                    Pattern.DOTALL);
    /** The guide's texts: concepts, "How to read" notes and the tour, which explain and hold no figures of the portfolio. */
    private static final Pattern GUIDE = Pattern.compile(
                    "<(details|aside|div)[^>]*class=\"[^\"]*(howto|concept|guide)[^\"]*\".*?</\\1>|<div id=\"concept-[^\"]*\">.*?</div>",
                    Pattern.DOTALL);
    private static final Pattern ENTITY = Pattern.compile("&#(x?)([0-9a-fA-F]+);");
    private static final Pattern TAG = Pattern.compile("<[^>]+>");
    private static final Pattern NUMBER = Pattern.compile("(\\d[\\d,]*(?:\\.\\d+)?)");
    private static final Pattern DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
    private static final Pattern SORT_KEY = Pattern.compile("-?\\d+\\.\\d{5,}");
    private static final Pattern STYLE = Pattern.compile("--[a-z]+:.*");

    private PageFigures()
    {
    }

    /** The texts of the page that hold a figure, one line each, in page order. */
    public static List<String> texts(String html)
    {
        var parts = new StringBuilder();
        var body = SCRIPT.matcher(html).replaceAll("");
        var variants = VARIANTS.matcher(body);
        while (variants.find())
            strings(JsonParser.parseString(variants.group(2).replace("<\\/", "</")), parts);
        body = OTHER_JSON.matcher(body).replaceAll("");
        var all = GUIDE.matcher(body + "\n" + parts).replaceAll("");
        var texts = new ArrayList<String>();
        for (var node : TAG.split(all))
            for (var line : unescape(node).split("\n"))
            {
                var text = line.strip();
                if (!text.isEmpty() && NUMBER.matcher(text).find() && !STYLE.matcher(text).matches()
                                && !SORT_KEY.matcher(text).matches())
                    texts.add(text);
            }
        return texts;
    }

    private static void strings(JsonElement element, StringBuilder out)
    {
        if (element.isJsonPrimitive() && element.getAsJsonPrimitive().isString())
            out.append(element.getAsString()).append('\n');
        else if (element.isJsonArray())
            element.getAsJsonArray().forEach(e -> strings(e, out));
        else if (element.isJsonObject())
            element.getAsJsonObject().entrySet().forEach(e -> strings(e.getValue(), out));
    }

    private static String unescape(String text)
    {
        var named = text.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&nbsp;", " ")
                        .replace("&middot;", "\u00b7").replace("&ndash;", "\u2013").replace("&minus;", "\u2212");
        var numeric = ENTITY.matcher(named).replaceAll(m -> java.util.regex.Matcher.quoteReplacement(
                        Character.toString(Integer.parseInt(m.group(2), m.group(1).isEmpty() ? 10 : 16))));
        return numeric.replace("&amp;", "&");
    }

    /**
     * The texts of the page with a figure that the page data does not hold, with how often each occurs; names the
     * page data holds as text are not figures.
     */
    public static Map<String, Integer> missing(String html, JsonElement data)
    {
        var numbers = new TreeSet<BigDecimal>();
        var strings = new HashSet<String>();
        collect(data, numbers, strings);
        var missing = new TreeMap<String, Integer>();
        for (var text : texts(html))
        {
            if (strings.contains(text))
                continue;
            var withoutDates = DATE.matcher(text).replaceAll(" ");
            var matcher = NUMBER.matcher(withoutDates);
            while (matcher.find())
            {
                var token = matcher.group(1).replace(",", "");
                if (token.endsWith("."))
                    token = token.substring(0, token.length() - 1);
                var value = new BigDecimal(token);
                if (!holds(numbers, value) && !holds(numbers, value.movePointLeft(2)))
                    missing.merge(text, 1, Integer::sum);
            }
        }
        return missing;
    }

    /** Whether a number rounds or truncates to {@code value} at its scale. */
    private static boolean holds(NavigableSet<BigDecimal> numbers, BigDecimal value)
    {
        var unit = BigDecimal.ONE.movePointLeft(Math.max(0, value.scale()));
        var low = value.subtract(unit.divide(BigDecimal.valueOf(2)));
        var high = value.add(unit);
        var candidate = numbers.ceiling(low);
        return candidate != null && candidate.compareTo(high) <= 0;
    }

    private static void collect(JsonElement element, Set<BigDecimal> numbers, Set<String> strings)
    {
        if (element.isJsonPrimitive())
        {
            var primitive = element.getAsJsonPrimitive();
            if (primitive.isNumber())
                numbers.add(primitive.getAsBigDecimal().abs());
            else if (primitive.isString())
            {
                strings.add(primitive.getAsString());
                try
                {
                    numbers.add(new BigDecimal(primitive.getAsString()).abs());
                }
                catch (NumberFormatException e)
                {
                    // not a number
                }
            }
        }
        else if (element.isJsonArray())
        {
            var array = element.getAsJsonArray();
            numbers.add(BigDecimal.valueOf(array.size()));
            var sums = new TreeMap<String, BigDecimal>();
            for (var item : array)
            {
                if (item.isJsonObject())
                    for (var entry : item.getAsJsonObject().entrySet())
                        if (entry.getValue().isJsonPrimitive() && entry.getValue().getAsJsonPrimitive().isNumber())
                            sums.merge(entry.getKey(), entry.getValue().getAsBigDecimal(), BigDecimal::add);
                collect(item, numbers, strings);
            }
            sums.values().forEach(v -> numbers.add(v.abs()));
        }
        else if (element.isJsonObject())
            element.getAsJsonObject().entrySet().forEach(e -> collect(e.getValue(), numbers, strings));
    }

    /** The figure texts as one block for a golden file; equal pages give equal blocks. */
    public static String snapshot(String html)
    {
        return String.join("\n", texts(html)) + "\n";
    }

    static BigDecimal round(BigDecimal value, int scale)
    {
        return value.setScale(scale, RoundingMode.HALF_UP);
    }
}
