package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.fail;

import java.io.IOException;
import java.lang.reflect.Modifier;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.OptionalDouble;
import java.util.Random;
import java.util.TreeMap;

import org.junit.jupiter.api.Test;

import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.JsonPrimitive;

import io.portfoliolens.core.ExcessLevel.Level;
import io.portfoliolens.http.HttpGet;
import io.portfoliolens.job.LensConfig;
import io.portfoliolens.job.LensRun;
import io.portfoliolens.testing.FakePpServer;
import io.portfoliolens.testing.SyntheticPerformance;
import io.portfoliolens.testing.SyntheticProviders;
import io.portfoliolens.core.ExcessLevel.Reading;
import io.portfoliolens.core.MonthlyReturns.GrowthPoint;

/**
 * The vectors that pin the TypeScript port of the job against the Java classes (change port-job-to-typescript):
 * {@code job/test/data/java_text_vectors.json} (used by {@code page_data_writer_test.ts}) and
 * {@code job/test/data/java_page_vectors.json} (used by {@code java_page_vectors_test.ts}). This test builds both from the
 * real Java classes on fixed inputs (fixed seeds) and asserts that the checked-in files hold the same values. A
 * difference means the Java code changed: run with {@code -Dlens.golden.update=true}, run {@code deno fmt} in {@code job/},
 * and fix the TypeScript port until its Deno tests pass again. The update writes the values; their layout is that of
 * {@code deno fmt}, and the comparison reads values, not bytes.
 */
public class JavaVectorsTest
{
    private static final Path DATA = Path.of("job", "test", "data");
    private static final String UPDATE = "-Dlens.golden.update=true";

    @Test
    public void textVectorsAreCurrent() throws Exception
    {
        check("java_text_vectors.json", textVectors());
    }

    @Test
    public void pageVectorsAreCurrent() throws Exception
    {
        check("java_page_vectors.json", pageVectors());
    }

    private static void check(String name, JsonElement actual) throws IOException
    {
        var file = DATA.resolve(name);
        var gson = new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().serializeNulls().create();
        if (Boolean.getBoolean("lens.golden.update") || !Files.exists(file))
        {
            Files.createDirectories(file.getParent());
            Files.writeString(file, gson.toJson(actual) + "\n");
            if (!Boolean.getBoolean("lens.golden.update"))
                fail(file + " was missing and has been written; run again");
            return;
        }
        var difference = first("", JsonParser.parseString(Files.readString(file)), actual);
        if (difference != null)
            fail(file + " is stale: first difference at " + difference + ". The Java code the TypeScript port is pinned"
                            + " against has changed. Run with " + UPDATE + " (and 'deno fmt' in job/), then fix the TypeScript"
                            + " port until its Deno tests pass.");
    }

    /** The first difference in the order of the checked-in file, or null. */
    private static String first(String path, JsonElement expected, JsonElement actual)
    {
        if (expected.isJsonObject() && actual.isJsonObject())
        {
            var e = expected.getAsJsonObject();
            var a = actual.getAsJsonObject();
            for (var key : e.keySet())
            {
                if (!a.has(key))
                    return path + "." + key + " (no longer built)";
                var d = first(path + "." + key, e.get(key), a.get(key));
                if (d != null)
                    return d;
            }
            for (var key : a.keySet())
                if (!e.has(key))
                    return path + "." + key + " (new)";
            return null;
        }
        if (expected.isJsonArray() && actual.isJsonArray())
        {
            var e = expected.getAsJsonArray();
            var a = actual.getAsJsonArray();
            for (int i = 0; i < Math.min(e.size(), a.size()); i++)
            {
                var d = first(path + "[" + i + "]", e.get(i), a.get(i));
                if (d != null)
                    return d;
            }
            return e.size() == a.size() ? null : path + " (" + e.size() + " items in the file, " + a.size() + " built)";
        }
        if (expected.isJsonPrimitive() && actual.isJsonPrimitive() && expected.getAsJsonPrimitive().isNumber()
                        && actual.getAsJsonPrimitive().isNumber())
            return expected.getAsBigDecimal().compareTo(actual.getAsBigDecimal()) == 0 ? null
                            : path + ": " + expected + " in the file, " + actual + " built";
        return expected.equals(actual) ? null : path + ": " + abbreviate(expected) + " in the file, " + abbreviate(actual) + " built";
    }

    private static String abbreviate(JsonElement element)
    {
        var text = element.toString();
        return text.length() > 160 ? text.substring(0, 160) + "..." : text;
    }

    /** The vectors of {@code page_data_writer_test.ts}: Double.toString, the BigDecimal adapter, movePointLeft, row keys. */
    private static JsonObject textVectors()
    {
        var out = new JsonObject();
        var doubles = new JsonArray();
        double[] ds = { 0.0, -0.0, 1.0, 0.1, 0.5, 100.0, 1234567.0, 9999999.0, 1.0E7, 12345678.0, 123456789.123, 0.001, 0.00099,
                        1.0E-4, 1.0E-5, 0.30000000000000004, 9.999999999999999, 0.9999999999999999, -2.5, -1.0E-7, 5e-324,
                        1.7976931348623157E308, 3.141592653589793, 2.0 / 3, 1e21, 1.5e300, 0.08, 0.07, 12.5, 1e6, 123456.789e3 };
        for (double d : ds)
        {
            var o = new JsonObject();
            o.addProperty("bits", Long.toHexString(Double.doubleToLongBits(d)));
            o.addProperty("text", new JsonPrimitive(d).toString());
            doubles.add(o);
        }
        out.add("doubles", doubles);
        var decimals = new JsonArray();
        String[] bs = { "0", "0.0", "0.00", "-0.0", "1", "1.0", "1.50", "100", "100.00", "1E+3", "1E+10", "6000", "6.0E+3", "0.1",
                        "0.0000001", "1.5E-7", "0.000001", "0.0000012", "-0.0000001234", "123456789012345678901234567890.123456789000",
                        "12000.0000", "-5.5", "0.50", "12345.6789", "1E-10", "9.9999999999999999999" };
        for (var b : bs)
        {
            var d = new BigDecimal(b);
            var o = new JsonObject();
            o.addProperty("input", b);
            o.addProperty("adapter", adapter(d).toString());
            for (int digits : new int[] { 0, 2, 3 })
                o.addProperty("major" + digits, new JsonPrimitive(adapter(d).getAsBigDecimal().movePointLeft(digits)).toString());
            decimals.add(o);
        }
        out.add("decimals", decimals);
        var cents = new JsonArray();
        for (long c : new long[] { 0, 1, 5, 99, 100, 22840, -550, 2284000, -1, 123456789012L })
        {
            var o = new JsonObject();
            o.addProperty("cents", c);
            for (int digits : new int[] { 0, 2, 3 })
                o.addProperty("major" + digits, new JsonPrimitive(BigDecimal.valueOf(c).movePointLeft(digits)).toString());
            cents.add(o);
        }
        out.add("cents", cents);
        var keys = new JsonArray();
        Object[][] ks = { { "COMPANY", Map.of("x", "y") }, { "CATEGORY", "UNRESOLVED", "uuid-1", List.of(), Map.of() },
                        { "CATEGORY", "UNRESOLVED", "u", List.of(List.of(Map.of("ISIN", "IE0001"), 3)), Map.of("ISIN", "US1") },
                        { "group:sector:45" },
                        { "i:u", List.of(List.of(Map.of("ISIN", "A"), 0), List.of(Map.of("ISIN", "B"), 12)), Map.of("symbol", "S") },
                        { "COMPANY", 7, "x" } };
        for (var k : ks)
        {
            var parts = new ArrayList<String>();
            for (var p : k)
                parts.add(String.valueOf(p));
            keys.add(String.join("|", parts));
        }
        out.add("keys", keys);
        return out;
    }

    private static JsonElement adapter(BigDecimal value)
    {
        return new JsonPrimitive(value.stripTrailingZeros().scale() < 0 ? value.setScale(0) : value.stripTrailingZeros());
    }

    private static JsonElement pageVectors() throws Exception
    {
        return new GsonBuilder().serializeNulls().create().toJsonTree(pageMap());
    }

    static String sha(String s) throws Exception
    {
        var d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
        var sb = new StringBuilder();
        for (var b : d) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    static String bits(double d) { return Long.toHexString(Double.doubleToRawLongBits(d)); }

    static Map<String, Object> m(Object... kv)
    {
        var map = new LinkedHashMap<String, Object>();
        for (int i = 0; i < kv.length; i += 2) map.put((String) kv[i], kv[i + 1]);
        return map;
    }

    static List<Double> ds(double... v) { var l = new ArrayList<Double>(); for (var x : v) l.add(x); return l; }


    private static Map<String, Object> pageMap() throws Exception
    {
        // texts
        var texts = new LinkedHashMap<String, String>();
        for (var f : Texts.class.getDeclaredFields())
            if (Modifier.isStatic(f.getModifiers()) && f.getType() == String.class)
            {
                f.setAccessible(true);
                texts.put(f.getName(), (String) f.get(null));
            }
        var joined = new StringBuilder();
        new TreeMap<>(texts).forEach((k, v) -> joined.append(k).append('=').append(v).append('\n'));

        var v = new LinkedHashMap<String, Object>();
        v.put("textsCount", texts.size());
        v.put("textsSha256", sha(joined.toString()));
        v.put("styleSha256", sha(Style.CSS));
        v.put("styleLength", Style.CSS.length());

        // %.1f
        var rnd = new Random(20260101);
        var fixed = new ArrayList<Double>();
        for (var x : new double[] { 0, -0.0, 0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95, 1.05, 2.675, 0.04,
                        -0.04, -0.05, -0.06, 0.049999999999999996, 0.95, 99.95, 99.949999999999, 100, 1e-7, 123456789.05,
                        1e15 + 0.5, 1e21, 1e22, 1.5e300, Double.MIN_VALUE, Double.MAX_VALUE, 0.1 + 0.2, 4.35, 1.005,
                        8.25, 8.35, 0.5, 1.5, 2.5, 33.35, 66.65, 12.25, 12.35, 5e-324, 0.9999999999999999,
                        9.999999999999998, 25, 29.7, 49.95, 70.05, 1000.05, -1000.05, -12.349999999999 })
            fixed.add(x);
        for (int i = 0; i < 900; i++) fixed.add(Math.round(rnd.nextDouble() * 200000 - 100000) / 100.0);
        for (int i = 0; i < 400; i++) fixed.add(rnd.nextDouble() * 200 - 100);
        for (int i = 0; i < 250; i++) fixed.add(Math.round(rnd.nextDouble() * 20000) / 200.0);
        for (int i = 0; i < 300; i++) fixed.add(Double.longBitsToDouble(rnd.nextLong() & 0x7fffffffffffffffL) % 1e6);
        for (int i = 0; i < 200; i++) fixed.add(Math.pow(10, rnd.nextInt(30) - 10) * rnd.nextDouble());
        var fx = new ArrayList<Object>();
        for (var d : fixed)
            if (Double.isFinite(d))
                fx.add(m("bits", bits(d), "text", String.format(Locale.ROOT, "%.1f", d), "pct", Charts.pct(d)));
        v.put("fixed", fx);
        var nonFinite = new ArrayList<Object>();
        for (var d : new double[] { Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY })
            nonFinite.add(m("text", String.format(Locale.ROOT, "%.1f", d), "isNaN", Double.isNaN(d), "sign", d > 0 ? 1 : d < 0 ? -1 : 0));
        v.put("nonFinite", nonFinite);

        // html
        var esc = new ArrayList<Object>();
        for (var s : new String[] { "", "plain", "a&b<c>d\"e'f", "tab\tnl\ncr\r", "ctl\u0001\u001f x\u007f", "é−😀", "&amp;" })
            esc.add(m("in", s, "out", Html.escape(s), "script", Html.scriptJson(s)));
        v.put("escape", esc);
        v.put("escapeNull", Html.escape(null));

        // views
        v.put("viewsIds", Views.idsJs());
        var heads = new LinkedHashMap<String, String>();
        for (var view : Views.ALL) heads.put(view.id(), Views.heading(view.id()));
        v.put("viewHeadings", heads);

        // chart colors
        var cc = new ArrayList<Object>();
        for (var d : new double[] { 0, 1, 0.5, 0.51, 0.525, 0.025, 0.075, 3, -1, 0.0249999, 0.0250001, 0.99, 0.333333, 0.666667, 0.125, 0.375, 0.875, 0.9749, 0.9751, 1e-9, -0.0, 0.0125 })
            cc.add(m("in", d, "percent", ChartColors.directPercent(d), "style", ChartColors.tileStyle(d)));
        v.put("chartColors", cc);

        // charts
        var domains = new ArrayList<Object[]>();
        domains.add(new Object[] { "of", ds(-1, 3) });
        domains.add(new Object[] { "of", ds(2, 4) });
        domains.add(new Object[] { "of", ds(-4, -2) });
        domains.add(new Object[] { "of", ds(-1000, 1000) });
        domains.add(new Object[] { "of", ds() });
        domains.add(new Object[] { "of", ds(0, 0) });
        domains.add(new Object[] { "of", ds(-12.34, 56.78, 3.3) });
        domains.add(new Object[] { "span", ds(100, 200) });
        domains.add(new Object[] { "span", ds(1000, 1100) });
        domains.add(new Object[] { "span", ds(500) });
        domains.add(new Object[] { "span", ds() });
        domains.add(new Object[] { "span", ds(99.5, 120.25, 101.1, 130.7) });
        domains.add(new Object[] { "padded", ds(-3, 8) });
        var dom = new ArrayList<Object>();
        var points = ds(-1000, -12.5, -1, -0.001, 0, 0.3, 2, 2.5, 3, 7.7, 50, 150, 1e6);
        for (var d : domains)
        {
            var kind = (String) d[0];
            @SuppressWarnings("unchecked")
            var values = (List<Double>) d[1];
            var domain = kind.equals("of") ? Charts.Domain.of(values) : kind.equals("span") ? Charts.Domain.span(values)
                            : Charts.Domain.of(values).padded(0.05);
            var cases = new ArrayList<Object>();
            for (var p : points)
            {
                cases.add(m("at", p, "pos", bits(domain.at(p)), "bar", Charts.cellBar(domain, p), "mark", Charts.cellMark(domain, p),
                                "bar4", Charts.cellBar(domain, p / 2, p, Charts.TOTAL), "bar4r", Charts.cellBar(domain, p, p / 2, Charts.BENCH),
                                "colour", Charts.colourOf(p)));
            }
            var layers = new ArrayList<Object>();
            var script = new Object[][] { { "zero" }, { "threshold", 1.0 }, { "bar1", 0, 2.0 }, { "bar1", 1, -1.0 },
                            { "dot", 2, 1.5, Charts.BENCH }, { "bar3", 0, 0.5, 8.0, Charts.POS } };
            for (int n = 0; n <= script.length; n++)
            {
                var l = new Charts.Layers(domain);
                for (int i = 0; i < n; i++)
                {
                    var s = script[i];
                    switch ((String) s[0])
                    {
                        case "zero" -> l.zero();
                        case "threshold" -> l.threshold((Double) s[1]);
                        case "bar1" -> l.bar((Integer) s[1], (Double) s[2]);
                        case "bar3" -> l.bar((Integer) s[1], (Double) s[2], (Double) s[3], (String) s[4]);
                        default -> l.dot((Integer) s[1], (Double) s[2], (String) s[3]);
                    }
                }
                layers.add(m("count", n, "layers", l.layers(), "style", l.style()));
            }
            dom.add(m("kind", kind, "values", values, "min", bits(domain.min()), "max", bits(domain.max()), "holdsZero", domain.holdsZero(),
                            "zero", bits(domain.zero()), "cases", cases, "layers", layers));
        }
        v.put("domains", dom);
        v.put("layerScript", Arrays.asList(new Object[] { "zero" }, new Object[] { "threshold", 1.0 }, new Object[] { "bar1", 0, 2.0 },
                        new Object[] { "bar1", 1, -1.0 }, new Object[] { "dot", 2, 1.5, Charts.BENCH }, new Object[] { "bar3", 0, 0.5, 8.0, Charts.POS }));

        // growth chart
        var growth = new ArrayList<Object>();
        var grnd = new Random(77);
        for (int c = 0; c < 14; c++)
        {
            int n = c < 2 ? 2 + c : 3 + grnd.nextInt(18);
            boolean gold = c % 3 != 0;
            var pts = new ArrayList<GrowthPoint>();
            var jp = new ArrayList<Object>();
            double a = 100, b = 100, g = 100;
            var date = LocalDate.of(2025, 1, 31);
            for (int i = 0; i < n; i++)
            {
                if (i > 0)
                {
                    double sc = c % 4 == 0 ? 0.002 : 0.04;
                    a *= 1 + (grnd.nextGaussian() * sc);
                    b *= 1 + (grnd.nextGaussian() * sc);
                    g *= 1 + (grnd.nextGaussian() * sc);
                }
                var pa = c == 5 && i == n - 1 ? 105 : a;
                var pb = c == 5 && i == n - 1 ? 105.2 : b;
                var pg = c == 5 && i == n - 1 ? 105.1 : g;
                pts.add(new GrowthPoint(date, pa, pb, gold ? OptionalDouble.of(pg) : OptionalDouble.empty()));
                jp.add(m("date", date.toString(), "portfolio", pa, "benchmark", pb, "gold", gold ? (Object) pg : null));
                date = date.plusMonths(1).withDayOfMonth(1).plusMonths(1).minusDays(1);
            }
            var label = c % 2 == 0 ? "Gold" : "Gold <EUR> & more";
            growth.add(m("points", jp, "goldLabel", label, "html", GrowthChart.html(pts, label), "number", GrowthChart.number(pts.get(0).portfolio())));
        }
        v.put("growth", growth);

        // level words
        var lw = new ArrayList<Object>();
        var diffs = new String[] { "0", "0.0123", "-0.0123", "0.1", "-0.1", "0.0004", "-0.00004", "0.12345678", "-0.9", "1234.5", "0.005", "-0.005" };
        var swings = new String[] { "0.0123", "0.05", "0.004", "0.02", "0.00001", "0.5" };
        int ci = 0;
        for (var level : Level.values())
            for (var diff : diffs)
                for (var swing : swings)
                {
                    if ((ci++) % 11 != 0 && !diff.equals("0.0123") && !diff.equals("-0.9")) continue;
                    var r = new Reading(new BigDecimal(diff), new BigDecimal(swing), level);
                    lw.add(m("difference", diff, "swing", swing, "level", level.name(), "name", LevelWords.name(level),
                                    "verdict", LevelWords.verdict(r, "<b>5.00 pp</b>", ""), "verdictTaxes", LevelWords.verdict(r, "3 & 4", " (after taxes)"),
                                    "plain", LevelWords.plainPoints(r.difference()), "explanation", LevelWords.explanation(r),
                                    "alternative", LevelWords.alternative(r), "scale", LevelWords.scale(r), "swings", bits(r.swings())));
                }
        v.put("levelWords", lw);
        v.put("shortHistory", LevelWords.shortHistory());

        // treemap
        var tm = new ArrayList<Object>();
        var trnd = new Random(5);
        var areas = new TreemapLayout.Rect[] { new TreemapLayout.Rect(0, 0, 600, 400), new TreemapLayout.Rect(0, 0, 6, 4),
                        new TreemapLayout.Rect(10.5, 20.25, 333.3, 777.7), new TreemapLayout.Rect(0, 0, 0, 10), new TreemapLayout.Rect(3, 3, 100, 100) };
        var weightSets = new ArrayList<List<Double>>();
        weightSets.add(ds(6, 6, 4, 3, 2, 2, 1));
        weightSets.add(ds(0, -1));
        weightSets.add(ds(1));
        weightSets.add(ds(50, 10, 8, 6));
        weightSets.add(ds(0.3, 0.2, 0.1, 0.1, 0.05, 0.0001, 12, 7, 7, 7, 7));
        for (int s = 0; s < 6; s++)
        {
            var l = new ArrayList<Double>();
            int n = 5 + trnd.nextInt(60);
            for (int i = 0; i < n; i++) l.add(Math.exp(trnd.nextGaussian() * 1.5) * (trnd.nextInt(10) == 0 ? 0 : 1));
            weightSets.add(l);
        }
        var big = new ArrayList<Double>();
        big.add(1000d);
        for (int i = 0; i < 500; i++) big.add(0.01 + i * 0.0001);
        weightSets.add(big);
        for (var ws : weightSets)
            for (var area : ws.size() > 100 ? new TreemapLayout.Rect[] { areas[0] } : ws.size() > 20 ? new TreemapLayout.Rect[] { areas[0], areas[2] } : areas)
                for (var lastMode : ws.size() > 100 ? new int[] { 0 } : new int[] { 0, 1 })
                {
                    double lastW = lastMode == 1 ? Collections.max(ws) : Double.NaN;
                    var tiles = lastMode == 0 ? TreemapLayout.squarify(ws, w -> w, area)
                                    : TreemapLayout.squarify(ws, w -> w, w -> w == lastW, area);
                    var jt = new ArrayList<Object>();
                    for (var t : tiles) jt.add(m("item", t.item(), "rect", rect(t.rect())));
                    tm.add(m("weights", ws, "area", rect(area), "lastIsMax", lastMode == 1, "tiles", jt));
                }
        v.put("squarify", tm);
        var gr = new ArrayList<Object>();
        var groupSets = new ArrayList<List<List<Double>>>();
        groupSets.add(List.of(ds(5, 3), ds(2)));
        groupSets.add(List.of(ds(10, 1, 1, 1), ds(4, 4, 4), ds(2, 1), ds(0.1)));
        groupSets.add(List.of(ds(100, 50, 25), ds(60), ds(0.5, 0.4, 0.3, 0.2, 0.1), ds(30, 30), ds(7, 7, 7, 7, 7, 7)));
        for (var groups : groupSets)
            for (var area : new TreemapLayout.Rect[] { areas[0], areas[2], areas[4], new TreemapLayout.Rect(0, 0, 50, 30) })
                for (var lastMode : new int[] { 0, 1 })
                {
                    var layout = lastMode == 0
                                    ? TreemapLayout.grouped(groups, TreemapLayout.class == null ? null : (List<Double> g) -> sum(g), g -> g, w -> w, area)
                                    : TreemapLayout.grouped(groups, (List<Double> g) -> sum(g), g -> g, w -> w, w -> w == 1.0, area);
                    var jl = new ArrayList<Object>();
                    for (var gt : layout)
                    {
                        var jm = new ArrayList<Object>();
                        for (var t : gt.members()) jm.add(m("item", t.item(), "rect", rect(t.rect())));
                        jl.add(m("group", gt.group(), "rect", rect(gt.rect()), "header", gt.header(), "members", jm));
                    }
                    gr.add(m("groups", groups, "area", rect(area), "lastIsOne", lastMode == 1, "layout", jl));
                }
        v.put("grouped", gr);
        v.put("treemapConstants", m("header", TreemapLayout.GROUP_HEADER, "border", TreemapLayout.GROUP_BORDER,
                        "minWidth", TreemapLayout.MINIMUM_GROUP_WIDTH, "minHeight", TreemapLayout.MINIMUM_GROUP_HEIGHT));
        var rr = new TreemapLayout.Rect(1.5, 2.5, 10, 8).inset(1, 2, 3, 4);
        v.put("inset", rect(rr));
        v.put("insetClamped", rect(new TreemapLayout.Rect(1, 1, 3, 3).inset(2, 2, 2, 2)));

        var exc = new LinkedHashMap<String, String>();
        for (var e : io.portfoliolens.core.TradeMirror.Exclusion.values()) exc.put(e.name(), Texts.leftOutReason(e));
        v.put("leftOut", exc);

        // the script of the classic page (change port-job-to-typescript, phase 6b): the whole text and its parts
        var script = new LinkedHashMap<String, Object>();
        script.put("layout", digest(Script.LAYOUT));
        script.put("view", digest(ViewScript.JS));
        script.put("performance", digest(PerformanceScript.JS));
        script.put("guide", digest(GuideScript.JS));
        script.put("whole", digest(Script.JS));
        script.put("withoutGuide", digest(Script.JS.substring(0, Script.JS.length() - GuideScript.JS.length())));
        v.put("script", script);

        // the four sections on several synthetic inputs: the digest and the length of each HTML text, the text itself
        // in target/section-vectors for the diagnosis of a difference
        var sections = new LinkedHashMap<String, Object>();
        var diagnosis = Path.of("target", "section-vectors");
        Files.createDirectories(diagnosis);
        for (var c : SectionFixtures.CASES)
            for (var part : SectionFixtures.render(c).entrySet())
            {
                var key = c.name() + "." + part.getKey();
                sections.put(key, digest(part.getValue()));
                Files.writeString(diagnosis.resolve(key + ".html"), part.getValue());
            }
        v.put("sections", sections);

        // the whole classic page of the two golden runs (change port-job-to-typescript, phase 6c): the digest and the
        // length of lens-classic.html, the page itself in target/classic-page for the diagnosis of a difference
        var classic = new LinkedHashMap<String, Object>();
        var pages = Path.of("target", "classic-page");
        Files.createDirectories(pages);
        for (var name : List.of("standard", "performance"))
        {
            var page = classicPage(name);
            classic.put(name, digest(page));
            Files.writeString(pages.resolve(name + ".html"), page);
        }
        v.put("classicPage", classic);

        return v;
    }

    private static final String TOKEN = "synthetic-pp-token-7f3a";
    private static final String KEY = "synthetic-provider-key-91c2";

    /** The classic page of a run that {@code PageDataTest} makes: fixed clock, recorded-style synthetic answers. */
    private static String classicPage(String name) throws Exception
    {
        var temp = Files.createTempDirectory("classic-page");
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            HttpGet http = new SyntheticProviders();
            var env = new java.util.HashMap<String, String>();
            if (name.equals("performance"))
            {
                SyntheticPerformance.serve(pp, 20);
                http = SyntheticPerformance.withBenchmark(new SyntheticProviders(), SyntheticProviders.ALL_WORLD_ETF);
                env.put(LensConfig.BENCHMARK, SyntheticProviders.ALL_WORLD_ETF);
            }
            env.put(LensConfig.PP_URL, pp.baseUrl().toString());
            env.put(LensConfig.PP_TOKEN, TOKEN);
            env.put(LensConfig.EULERPOOL_API_KEY, KEY);
            env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
            env.put(LensConfig.CACHE_DIR, temp.resolve("cache").toString());
            env.put(LensConfig.OUTPUT_DIR, temp.resolve("out").toString());
            var settings = LensConfig.load(env, java.util.Optional.empty(), temp, true).settings().orElseThrow();
            new LensRun(settings, new LensRun.Environment(http,
                            java.time.Clock.fixed(java.time.Instant.parse("2026-07-20T08:00:00Z"), java.time.ZoneOffset.UTC),
                            () -> {
                            })).run();
            return Files.readString(PageWriter.classic(temp.resolve("out")));
        }
    }

    private static Map<String, Object> digest(String text) throws Exception
    {
        return m("sha256", sha(text), "length", text.length());
    }

    static double sum(List<Double> g) { double t = 0; for (var x : g) t += x; return t; }

    static String rect(TreemapLayout.Rect r)
    {
        return bits(r.x()) + " " + bits(r.y()) + " " + bits(r.width()) + " " + bits(r.height());
    }
}
