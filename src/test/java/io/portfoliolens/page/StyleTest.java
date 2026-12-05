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
        for (var token : List.of("--c-pos", "--c-neg", "--c-bench", "--c-share", "--c-share-2", "--c-cost", "--hover"))
        {
            var value = Pattern.compile(Pattern.quote(token) + ":#[0-9a-fA-F]{6}");
            assertTrue(value.matcher(light()).find(), token + " light");
            assertTrue(value.matcher(dark()).find(), token + " dark");
        }
    }

    @Test
    public void testDarkValuesDifferFromLightValues()
    {
        for (var token : List.of("--c-pos", "--c-neg", "--c-bench", "--c-share", "--c-share-2", "--c-cost", "--hover"))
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
        var hex = Pattern.compile("#[0-9a-fA-F]{3,6}\\b|\\b(rgba?|hsla?)\\(").matcher(css);
        var found = new java.util.ArrayList<String>();
        while (hex.find())
            found.add(css.substring(Math.max(0, hex.start() - 30), hex.end()));
        assertEquals(List.of(), found);
    }

    @Test
    public void testOneDisclosureControlWithoutTextTriangles()
    {
        // the text triangles and the browser marker are gone; one chevron serves tables, status lists and Review rows
        assertFalse(Style.CSS.contains("25B6") || Style.CSS.contains("25BC"));
        for (var selector : List.of("td>details>summary::before", ".toggle::before", ".status details:not(.hint)>summary::before",
                        ".sigs>details>summary::after"))
            assertTrue(Style.CSS.contains(selector), selector);
        assertTrue(Style.CSS.contains("border:solid var(--muted);border-width:0 1.5px 1.5px 0"));
        assertTrue(Style.CSS.contains(".sigs>details>summary:hover{background-color:var(--hover)}"));
        assertTrue(Style.CSS.contains("@media (prefers-reduced-motion:reduce)"));
        // hover and focus use tokens: the focus ring is the page's one ring in the accent colour
        assertTrue(Style.CSS.contains(":focus-visible{outline:2px solid var(--accent)"));
    }

    @Test
    public void testTileLinesLeadFromLabelToCount()
    {
        // a dotted leader between the label and its count, as a pseudo-element, so a line adds no element
        assertTrue(Style.CSS.contains(".tile .k::before{content:\"\";order:1;flex:1;"));
        assertTrue(Style.CSS.contains("border-bottom:1px dotted var(--line)"));
        assertTrue(Style.CSS.contains(".tile .k[data-n=\"0\"]::after{color:var(--muted)}"));
    }

    @Test
    public void testInfoHintGetsNoDisclosureChevron()
    {
        // an info hint inside a status line opens a popover; the status chevron must not match it
        assertFalse(Style.CSS.contains(".status details>summary"));
        assertFalse(Style.CSS.contains(".status details[open]>summary"));
    }

    @Test
    public void testChipsAndFixedTableHeadersAreNotCut()
    {
        // a chip shows its whole label (the server shows only the chips that fit); headers of the fixed tables wrap
        assertFalse(Pattern.compile("td \\.chip\\{[^}]*(max-width|ellipsis)").matcher(Style.CSS).find());
        assertTrue(Style.CSS.contains("table.perf th{white-space:normal;overflow:visible;"));
    }

    @Test
    public void testHoverRowsBetweenLinesAreFlat()
    {
        // a Review row sits between separator lines, so its hover background has square corners
        assertFalse(Pattern.compile("\\.sigs>details>summary\\{[^}]*border-radius").matcher(Style.CSS).find());
    }

    @Test
    public void testOverlapTextHasAContrastColourOnDarkCells()
    {
        var value = Pattern.compile("--mx-on:#[0-9a-fA-F]{6}");
        assertTrue(value.matcher(light()).find());
        assertTrue(value.matcher(dark()).find());
        assertTrue(Style.CSS.contains(".mx-text.on,.mx-detail.on{fill:var(--mx-on);stroke:none}"));
    }

    @Test
    public void testFourFontSizesForHtmlText()
    {
        // four size tokens; every size of HTML text uses one of them, chart text inside the SVGs keeps chart units
        for (var token : List.of("--fs-s:12px", "--fs-m:14px", "--fs-l:17px", "--fs-xl:22px"))
            assertTrue(light().contains(token), token);
        var chartRules = Pattern.compile("\\.(tm-label|bar-label|mx-text|mx-detail)[^{]*\\{[^}]*\\}");
        var css = chartRules.matcher(Style.CSS.replace(light(), "")).replaceAll("");
        var size = Pattern.compile("font-size:([^;}]+)").matcher(css);
        var others = new java.util.TreeSet<String>();
        while (size.find())
            if (!size.group(1).matches("var\\(--fs-(s|m|l|xl)\\)|0"))
                others.add(size.group(1));
        assertEquals(java.util.Set.of(), others);
        assertFalse(Pattern.compile("font:\\s*\\d+px").matcher(css).find());
    }

    @Test
    public void testSpacingTokensAndCards()
    {
        for (var token : List.of("--sp-1:4px", "--sp-2:8px", "--sp-3:16px", "--sp-4:32px"))
            assertTrue(light().contains(token), token);
        // sections of Overview, Performance, Funds and Data quality are cards
        assertTrue(Style.CSS.contains(".perf-block,#funds>.perf-scroll,figure.funds-overlap,#quality>.coverage,#quality>.status,.lead{"
                        + "margin:var(--sp-3) 0 0;padding:var(--sp-3);background:var(--panel);border:1px solid var(--line);border-radius:var(--r-l)}"));
    }

    @Test
    public void testReviewRowsAndTallExposureAndOverlap()
    {
        // the value follows the subject and the chart takes the rest; opened rows keep their line breaks
        assertTrue(Style.CSS.contains("grid-template-columns:minmax(14em,26em) var(--w-pct) minmax(300px,1fr) 16px"));
        assertTrue(Style.CSS.contains("color:var(--muted);white-space:pre-line}"));
        assertTrue(Style.CSS.contains(".sigs>details>summary{align-items:baseline;"));
        // a tall window shows both Exposure charts without tabs
        assertTrue(Style.CSS.contains("@media (min-height:960px) and (min-width:1100px){.js .chart-pane .tabs{display:none}"));
        // the overlap matrix keeps its own aspect, so its labels keep their size
        assertTrue(Style.CSS.contains(".funds-overlap .chart-box{aspect-ratio:auto}"));
    }

    @Test
    public void testOneTabDesignAndTheSignalBadge()
    {
        // every tab row shares one rule: no padding or pill, the accent underline and text colour, one weight
        assertTrue(Style.CSS.contains(".sections a,.tabs button{display:inline-flex;"));
        assertTrue(Style.CSS.contains("padding:0;font:inherit;font-weight:400;"));
        assertTrue(Style.CSS.contains(".sections a[aria-selected=true],.tabs button[aria-selected=true]{color:var(--fg);border-bottom-color:var(--accent)}"));
        assertFalse(Pattern.compile("\\.tabs button\\[aria-selected=true\\]\\{[^}]*font-weight").matcher(Style.CSS).find());
        assertFalse(Pattern.compile("\\.sections a(:hover|\\[aria-selected=true\\])\\{[^}]*background").matcher(Style.CSS).find());
        // the count is a badge in the accent colour with a contrast token in light and dark
        var token = Pattern.compile("--on-accent:#[0-9a-fA-F]{6}");
        assertTrue(token.matcher(light()).find() && token.matcher(dark()).find());
        assertTrue(Style.CSS.contains("border-radius:var(--r-pill);background:var(--accent);color:var(--on-accent)"));
    }

    @Test
    public void testPairedCardsHaveEqualHeight()
    {
        // cards side by side form a grid row of equal height
        assertTrue(Style.CSS.contains(".ov-pair{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--sp-3);margin-top:var(--sp-3);align-items:stretch}"));
    }

    private static double luminance(String hex)
    {
        double[] c = new double[3];
        for (int i = 0; i < 3; i++)
        {
            var v = Integer.parseInt(hex.substring(1 + 2 * i, 3 + 2 * i), 16) / 255.0;
            c[i] = v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        }
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }

    private static String token(String block, String name)
    {
        var m = Pattern.compile(Pattern.quote(name) + ":(#[0-9a-fA-F]{6})").matcher(block);
        assertTrue(m.find(), name);
        return m.group(1);
    }

    @Test
    public void testEmphasisLevelsAreReadable()
    {
        // guide "Readable contrast": every text level at least 4.5:1 on the page and the card surface, light and dark
        for (var block : List.of(light(), dark()))
            for (var text : List.of("--fg", "--muted", "--faint"))
                for (var surface : List.of("--bg", "--panel"))
                {
                    var a = luminance(token(block, text));
                    var b = luminance(token(block, surface));
                    var ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
                    assertTrue(ratio >= 4.5, text + " on " + surface + ": " + ratio);
                }
        // guide "Emphasis levels": meta lines use the faint level
        for (var rule : List.of(".meta{color:var(--faint)", ".table-unit{margin:0 0 var(--sp-1);font-size:var(--fs-s);color:var(--faint)",
                        ".status-line,.status-explanation{color:var(--faint)", "footer{border-top:1px solid var(--line);margin-top:var(--sp-4);padding-top:var(--sp-2);color:var(--faint)"))
            assertTrue(Style.CSS.contains(rule), rule);
    }

    @Test
    public void testOneAlignmentLinePerCardWithChevronsInTheGutter()
    {
        // guide "One alignment line per card": no outer cell padding in cards, lists without indent
        assertTrue(Style.CSS.contains(".perf-block table th:first-child,.perf-block table td:first-child,"));
        assertTrue(Style.CSS.contains(".table-pane table td:first-child{padding-left:0}"));
        assertTrue(Style.CSS.contains(".table-pane table td:last-child{padding-right:0}"));
        assertTrue(Style.CSS.contains("ul.signals{margin:0 0 var(--sp-2);padding:0;list-style:none}"));
        // guide "Controls and markers in the gutter": the chevron of a first cell sits left of the line, and a scroll
        // container in a card reaches into the gutter so it does not clip it
        assertTrue(Style.CSS.contains("td:first-child>details>summary::before,#quality>.status>details:not(.hint)>summary::before{left:-14px}"));
        assertTrue(Style.CSS.contains(".perf-block .perf-scroll{margin-left:calc(-1 * var(--sp-3));padding-left:var(--sp-3)}"));
    }

    private static double contrast(String a, String b)
    {
        var x = luminance(a);
        var y = luminance(b);
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    }

    @Test
    public void testStateColoursKeepTheContrastOnTheirTints()
    {
        // guide "State colours": every text level used in the state card keeps 4.5:1 on the state backgrounds, in both
        // themes; faint is not used there, and the neutral levels are replaced by the tinted ones (lead-card-look, D3)
        for (var block : List.of(light(), dark()))
            for (var bg : List.of("--good-bg", "--bad-bg", "--panel"))
                for (var fg : List.of("--good", "--bad"))
                {
                    var tint = token(block, bg);
                    var text = token(block, fg);
                    assertTrue(contrast(text, tint) >= 4.5, fg + " on " + bg + ": " + contrast(text, tint));
                }
        // the tinted text levels of each state card on its own tint
        for (var block : List.of(light(), dark()))
            for (var state : List.of("good", "bad"))
                for (var level : List.of("fg", "muted"))
                {
                    var tint = token(block, "--" + state + "-bg");
                    var text = token(block, "--" + state + "-" + level);
                    assertTrue(contrast(text, tint) >= 4.5, state + "-" + level + ": " + contrast(text, tint));
                }
    }

    @Test
    public void testLeadCardBoldsTheHeadlineRowAndTheAmounts()
    {
        // change lead-card-look, D5: the eye goes to the verdict, the headline row and the largest drivers
        assertTrue(Style.CSS.contains(".lead-compare tbody tr:not(.alt)>*{font-weight:600}.lead-compare .rate{font-weight:400}"));
        assertTrue(Style.CSS.contains(".lead-why li>span:last-child{white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:600}"));
    }

    @Test
    public void testStateCardTintsItsText()
    {
        // guide "State colours": text levels in the state card take the hue of its tint
        assertTrue(Style.CSS.contains(".lead.pos{--fg:var(--good-fg);--muted:var(--good-muted);color:var(--fg)}"));
        assertTrue(Style.CSS.contains(".lead.neg{--fg:var(--bad-fg);--muted:var(--bad-muted);color:var(--fg)}"));
    }

    @Test
    public void testViewTabCountIsNotClipped()
    {
        // change lead-card-layout, D4: the scrolling tab row has room above for the lifted count, and takes it back
        var lift = Pattern.compile("\\.sections \\.count\\{[^}]*transform:translateY\\(-([0-9]+)px\\)").matcher(Style.CSS);
        assertTrue(lift.find());
        var row = Pattern.compile("\\.sections\\{[^}]*overflow-x:auto;[^}]*padding-top:([0-9]+)px;margin-top:-([0-9]+)px").matcher(Style.CSS);
        assertTrue(row.find());
        assertTrue(Integer.parseInt(row.group(1)) >= Integer.parseInt(lift.group(1)));
        assertEquals(row.group(1), row.group(2));
    }

    @Test
    public void testStateCardHasAnOutlineOnItsTint()
    {
        // guide "State colours": the state card keeps the card radius and has the state outline on its tint; faint text
        // in it takes the muted level
        for (var token : List.of("--good-line", "--bad-line"))
        {
            token(light(), token);
            token(dark(), token);
        }
        assertTrue(Style.CSS.contains(".lead.pos{background:var(--good-bg);border-color:var(--good-line)}.lead.neg{background:var(--bad-bg);border-color:var(--bad-line)}"));
        var states = Style.CSS.substring(Style.CSS.indexOf(".lead.pos,.lead.neg{"));
        assertFalse(states.substring(0, states.indexOf("}")).contains("border-radius"));
        assertTrue(Style.CSS.contains(".lead.pos .vs.alt,.lead.neg .vs.alt,.lead.pos .table-unit,.lead.neg .table-unit{color:var(--muted)}"));
    }

    @Test
    public void testLineColoursAndStripesKeepTheirContrast()
    {
        // change lead-chart-and-gold, D5 and D7: chart lines at 3:1 on the card and both state tints; text at 4.5:1
        // on the row stripe
        for (var block : List.of(light(), dark()))
        {
            for (var line : List.of("--c-port", "--c-gold", "--c-bench"))
                for (var surface : List.of("--panel", "--good-bg", "--bad-bg"))
                    assertTrue(contrast(token(block, line), token(block, surface)) >= 3,
                                    line + " on " + surface + ": " + contrast(token(block, line), token(block, surface)));
            for (var text : List.of("--fg", "--muted", "--faint", "--good", "--bad"))
                assertTrue(contrast(token(block, text), token(block, "--row-alt")) >= 4.5, text + " on --row-alt");
            assertFalse(token(block, "--row-alt").equalsIgnoreCase(token(block, "--hover")));
        }
        // stripes only in tables with more than five data rows, detail, group and total rows not counted
        assertTrue(Style.CSS.contains("table.perf:has(>tbody>tr:nth-child(6 of :not(.detail,.group,.total))) tbody>tr:nth-child(even of :not(.detail,.group,.total))>td"));
        // guide "Meaning markers": colour and sign, no icon
        assertTrue(Style.CSS.contains(".up{color:var(--good)}.down{color:var(--bad)}"));
        assertFalse(Style.CSS.contains(".up::before") || Style.CSS.contains("\\25b2\"/"));
    }

    @Test
    public void testNarrowScreensKeepThePageWidth()
    {
        // on a phone the lead table puts the row label on its own line and the figures in a grid that never cuts
        // them, and the period tabs scroll sideways like the view tabs instead of widening the page
        var narrow = Style.CSS.substring(Style.CSS.indexOf("@media (max-width:640px){.lead-compare"));
        assertTrue(narrow.contains(".lead-compare tr{display:grid;grid-template-columns:minmax(min-content,1fr) minmax(min-content,1fr) auto;"));
        assertTrue(narrow.contains(".lead-compare tbody th{grid-column:1/-1;"));
        assertTrue(Style.CSS.contains(".tabs{min-width:0;max-width:100%;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none;"));
    }

    @Test
    public void testStripesAndHoverKeepTheBars()
    {
        // a bar is the background image of its cell: stripes and hover set only the colour, so the bar stays
        assertTrue(Style.CSS.contains("+tr.detail>td{background-color:var(--row-alt)}"));
        assertTrue(Style.CSS.contains(".sigs>details>summary:hover{background-color:var(--hover)}"));
        assertFalse(Style.CSS.contains("{background:var(--row-alt)}") || Style.CSS.contains("{background:var(--hover)}"));
    }

    @Test
    public void testSpaceAboveHeadings()
    {
        // a signal kind starts a step below the rows before it, and closer below the legend or the group heading
        assertTrue(Style.CSS.contains(".review-kind{margin:var(--sp-4) 0 0}.legend+.review-kind,h3+.review-kind{margin-top:var(--sp-3)}"));
        assertTrue(Style.CSS.contains(".perf-period{font-size:var(--fs-m);margin:var(--sp-3) 0 var(--sp-2)}"));
    }

    @Test
    public void testTouchScreens()
    {
        // an opened info hint is moved back inside the window
        assertTrue(Script.JS.contains("matches('details.hint')") && Script.JS.contains("p.style.translate="));
        // rows that scroll sideways do not pan vertically or pass the swipe to the page
        assertTrue(Style.CSS.contains(".sections,.perf-scroll,.sigs{overflow-y:hidden;overscroll-behavior-x:contain}"));
        // touch targets of 40px for tabs and controls and room for them in the top bar; inputs at 17px, so iOS does not
        // zoom in on focus; the info hint at least 24px
        var touch = Style.CSS.substring(Style.CSS.indexOf("@media (pointer:coarse){"));
        assertTrue(touch.startsWith("@media (pointer:coarse){:root{--ctl-h:40px;--bar-h:78px}.bar-main{height:42px}"
                        + "select,input[type=search]{font-size:var(--fs-l)}"));
        assertTrue(touch.contains(".hint>summary{padding:var(--sp-1) 7px;margin:-4px -4px}"));
        assertTrue(touch.contains("@media (pointer:coarse) and (max-width:700px){:root{--bar-h:108px}.bar-main{height:72px}"
                        + ".js{--bar-h:78px}.js .bar-main{height:42px}}"));
        // the tab rows fade out at the right edge where more tabs follow
        assertTrue(Style.CSS.contains(".sections,.tabs{padding-right:var(--sp-4);-webkit-mask-image:"));
    }
}
