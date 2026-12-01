package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

/** The data colour tokens of the style sheet. */
public class StyleTest
{
    private static final String DARK_START = "@media (prefers-color-scheme:dark){:root{";

    /** The body of the first :root block, which holds the light values. */
    private static String light()
    {
        var start = Style.CSS.indexOf(":root{");
        var end = Style.CSS.indexOf("}", start);
        return Style.CSS.substring(start, end);
    }

    /** The body of the :root block inside the dark media query. */
    private static String dark()
    {
        var start = Style.CSS.indexOf(DARK_START);
        assertTrue(start >= 0);
        var end = Style.CSS.indexOf("}}", start);
        return Style.CSS.substring(start, end);
    }

    @Test
    public void testDataColoursHaveALightAndADarkValue()
    {
        for (var token : List.of("--c-pos", "--c-neg", "--c-bench"))
        {
            var value = Pattern.compile(Pattern.quote(token) + ":#[0-9a-fA-F]{6}");
            assertTrue(value.matcher(light()).find(), token + " light");
            assertTrue(value.matcher(dark()).find(), token + " dark");
        }
    }

    @Test
    public void testDarkValuesDifferFromLightValues()
    {
        for (var token : List.of("--c-pos", "--c-neg", "--c-bench"))
        {
            var m = Pattern.compile(Pattern.quote(token) + ":(#[0-9a-fA-F]{6})");
            var l = m.matcher(light());
            var d = m.matcher(dark());
            assertTrue(l.find() && d.find());
            assertFalse(l.group(1).equalsIgnoreCase(d.group(1)), token);
        }
    }

    @Test
    public void testNoColourLiteralOutsideTheTokenBlocks()
    {
        var css = Style.CSS.replace(light() + "}", "");
        css = css.replace(dark() + "}}", "");
        assertEquals(Style.CSS.length() - light().length() - 1 - dark().length() - 2, css.length());
        var hex = Pattern.compile("#[0-9a-fA-F]{3,6}\\b").matcher(css);
        var found = new java.util.ArrayList<String>();
        while (hex.find())
            found.add(css.substring(Math.max(0, hex.start() - 30), hex.end()));
        assertEquals(List.of(), found);
    }
}
