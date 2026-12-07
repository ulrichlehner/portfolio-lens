package io.portfoliolens.testing;

import static org.junit.jupiter.api.Assertions.fail;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import com.google.gson.GsonBuilder;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import io.portfoliolens.data.PageData;

/**
 * Golden files of the page data and the page's figures (change add-page-data-contract). A run that differs from its
 * golden file fails and names the first differing paths. {@code -Dlens.golden.update=true} rewrites the files; a
 * changed golden file in a pull request is the record that a figure changed.
 */
public final class GoldenFiles
{
    private static final Path DIRECTORY = Path.of("src", "test", "resources", "golden");
    private static final int SHOWN = 12;

    private GoldenFiles()
    {
    }

    private static boolean update()
    {
        return Boolean.getBoolean("lens.golden.update");
    }

    /** Compares the whole page data with {@code <name>.json}. */
    public static void assertData(String name, JsonElement data) throws IOException
    {
        var actual = normalized(data);
        var file = DIRECTORY.resolve(name + ".json");
        if (update() || !Files.exists(file))
        {
            write(file, pretty(actual));
            if (!update())
                fail("golden file " + file + " was missing and has been written; check it and run again");
            return;
        }
        var expected = JsonParser.parseString(Files.readString(file));
        var differences = new ArrayList<String>();
        diff("", expected, actual, differences);
        if (!differences.isEmpty())
            fail("page data differs from " + file + " (" + differences.size() + " shown at most " + SHOWN + "):\n  "
                            + String.join("\n  ", differences) + "\nIf the change is intended, run with -Dlens.golden.update=true");
    }

    /**
     * Compares the fingerprints of the page data with {@code <name>.fingerprint.json}: one hash per part down to three
     * levels, so a large page data needs no large golden file and a difference still names its part.
     */
    public static void assertFingerprint(String name, JsonElement data) throws IOException
    {
        var actual = new TreeMap<String, String>();
        fingerprint("", normalized(data), 0, actual);
        var file = DIRECTORY.resolve(name + ".fingerprint.json");
        var gson = new GsonBuilder().setPrettyPrinting().create();
        if (update() || !Files.exists(file))
        {
            write(file, gson.toJson(actual) + "\n");
            if (!update())
                fail("golden file " + file + " was missing and has been written; check it and run again");
            return;
        }
        @SuppressWarnings("unchecked")
        Map<String, String> expected = gson.fromJson(Files.readString(file), TreeMap.class);
        var differences = new ArrayList<String>();
        for (var key : union(expected, actual))
            if (!java.util.Objects.equals(expected.get(key), actual.get(key)) && differences.size() < SHOWN)
                differences.add(key);
        if (!differences.isEmpty())
            fail("page data differs from " + file + " in: " + differences
                            + "\nIf the change is intended, run with -Dlens.golden.update=true");
    }

    /** Compares a text, such as the page's figures, with {@code <name>}. */
    public static void assertText(String name, String text) throws IOException
    {
        var file = DIRECTORY.resolve(name);
        if (update() || !Files.exists(file))
        {
            write(file, text);
            if (!update())
                fail("golden file " + file + " was missing and has been written; check it and run again");
            return;
        }
        var expected = Files.readString(file).split("\n", -1);
        var lines = text.split("\n", -1);
        var differences = new ArrayList<String>();
        for (int i = 0; i < Math.max(expected.length, lines.length) && differences.size() < SHOWN; i++)
        {
            var e = i < expected.length ? expected[i] : "(none)";
            var a = i < lines.length ? lines[i] : "(none)";
            if (!e.equals(a))
                differences.add("line " + (i + 1) + ": expected \"" + e + "\" but was \"" + a + "\"");
        }
        if (!differences.isEmpty())
            fail("figures differ from " + file + ":\n  " + String.join("\n  ", differences)
                            + "\nIf the change is intended, run with -Dlens.golden.update=true");
    }

    /** The hash of a text, for golden files of large pages. */
    public static String hash(String text)
    {
        try
        {
            return HexFormat.of().formatHex(
                            MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
        }
        catch (NoSuchAlgorithmException e)
        {
            throw new IllegalStateException(e);
        }
    }

    /** The page data without what differs between builds of the same code: the version. */
    private static JsonElement normalized(JsonElement data)
    {
        var copy = PageData.sorted(data.deepCopy());
        if (copy.isJsonObject() && copy.getAsJsonObject().has("run"))
            copy.getAsJsonObject().getAsJsonObject("run").addProperty("version", "(build)");
        return copy;
    }

    private static String pretty(JsonElement element)
    {
        return new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().serializeNulls().create().toJson(element)
                        + "\n";
    }

    private static void write(Path file, String text) throws IOException
    {
        Files.createDirectories(file.getParent());
        Files.writeString(file, text);
    }

    private static void diff(String path, JsonElement expected, JsonElement actual, List<String> out)
    {
        if (out.size() >= SHOWN)
            return;
        if (expected.isJsonObject() && actual.isJsonObject())
        {
            for (var key : union(expected.getAsJsonObject().asMap(), actual.getAsJsonObject().asMap()))
            {
                var e = expected.getAsJsonObject().get(key);
                var a = actual.getAsJsonObject().get(key);
                if (e == null || a == null)
                    out.add(path + "." + key + (e == null ? " added" : " removed"));
                else
                    diff(path + "." + key, e, a, out);
            }
        }
        else if (expected.isJsonArray() && actual.isJsonArray())
        {
            var e = expected.getAsJsonArray();
            var a = actual.getAsJsonArray();
            if (e.size() != a.size())
                out.add(path + " has " + a.size() + " items instead of " + e.size());
            for (int i = 0; i < Math.min(e.size(), a.size()); i++)
                diff(path + "[" + i + "]", e.get(i), a.get(i), out);
        }
        else if (!equal(expected, actual))
            out.add(path + ": expected " + expected + " but was " + actual);
    }

    private static boolean equal(JsonElement expected, JsonElement actual)
    {
        if (expected.isJsonPrimitive() && actual.isJsonPrimitive() && expected.getAsJsonPrimitive().isNumber()
                        && actual.getAsJsonPrimitive().isNumber())
            return expected.getAsBigDecimal().compareTo(actual.getAsBigDecimal()) == 0;
        return expected.equals(actual);
    }

    private static void fingerprint(String path, JsonElement element, int depth, Map<String, String> out)
    {
        if (depth < 3 && element.isJsonObject())
        {
            for (var entry : element.getAsJsonObject().entrySet())
                fingerprint(path.isEmpty() ? entry.getKey() : path + "." + entry.getKey(), entry.getValue(), depth + 1, out);
            return;
        }
        out.put(path.isEmpty() ? "(root)" : path, hash(element.toString()));
    }

    private static List<String> union(Map<String, ?> a, Map<String, ?> b)
    {
        var keys = new java.util.TreeSet<String>(a.keySet());
        keys.addAll(b.keySet());
        return new ArrayList<>(keys);
    }

    /** For a parsed object: its keys and values. */
    static Map<String, JsonElement> entries(JsonObject object)
    {
        return object.asMap();
    }
}
