package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

import javax.xml.parsers.DocumentBuilderFactory;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import io.portfoliolens.page.PageWriter;
import io.portfoliolens.testing.FakePpServer;
import io.portfoliolens.testing.Fixtures;
import io.portfoliolens.testing.SyntheticProviders;

/** Renders a page from synthetic data and checks its structure (breakdown-view spec). */
public class PageSmokeTest
{
    private static final String TOKEN = "synthetic-pp-token";
    private static final String KEY = "synthetic-provider-key";
    private static final String HOSTILE = "Synthetic <script>alert(1)</script> & \"Co\"";

    @TempDir
    Path temp;

    private String render() throws Exception
    {
        return render(Map.of());
    }

    private String render(Map<String, String> extra) throws Exception
    {
        return render(extra, new SyntheticProviders());
    }

    private String render(Map<String, String> extra, io.portfoliolens.http.HttpGet http) throws Exception
    {
        try (var pp = new FakePpServer(TOKEN).serveStandard())
        {
            var holdings = Fixtures.read("pp/holdings.json").replace("Synthetic German Share", HOSTILE.replace("\"", "\\\""));
            var instruments = Fixtures.read("pp/instruments.json").replace("Synthetic German Share",
                            HOSTILE.replace("\"", "\\\""));
            pp.answer("/v1/files/" + FakePpServer.FILE_ID + "/holdings", 200, holdings);
            pp.answer("/v1/files/" + FakePpServer.FILE_ID + "/instruments", 200, instruments);
            var env = new java.util.HashMap<>(Map.of(LensConfig.PP_URL, pp.baseUrl().toString(), LensConfig.PP_TOKEN, TOKEN,
                            LensConfig.EULERPOOL_API_KEY, KEY, LensConfig.LOCAL_STORAGE_CONFIRMED, "true",
                            LensConfig.CACHE_DIR, temp.resolve("cache").toString(), LensConfig.OUTPUT_DIR,
                            temp.resolve("out").toString()));
            env.putAll(extra);
            var settings = LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow();
            new LensRun(settings, new LensRun.Environment(http,
                            Clock.fixed(Instant.parse("2026-07-20T08:00:00Z"), ZoneOffset.UTC), () -> {
                            })).run();
        }
        var page = PageWriter.classic(temp.resolve("out"));
        // -Dlens.demo=<directory> keeps the synthetic page for a look in a browser
        var demo = System.getProperty("lens.demo");
        if (demo != null)
        {
            Files.createDirectories(Path.of(demo));
            Files.copy(page, Path.of(demo).resolve(PageWriter.PAGE), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        }
        return Files.readString(page);
    }

    @Test
    public void testPageStructure() throws Exception
    {
        var page = render();

        // every SVG is well-formed XML
        var svg = Pattern.compile("<svg[\\s\\S]*?</svg>").matcher(page);
        int count = 0;
        var factory = DocumentBuilderFactory.newInstance();
        while (svg.find())
        {
            count++;
            factory.newDocumentBuilder().parse(new ByteArrayInputStream(
                            svg.group().replace("<svg", "<svg xmlns=\"http://www.w3.org/2000/svg\"")
                                            .getBytes(StandardCharsets.UTF_8)));
        }
        assertTrue(count >= 14, "coverage bar and two charts per grouping (7 groupings), plus the overlap matrix: " + count);

        // values are escaped
        assertFalse(page.contains("<script>alert(1)</script>"));
        assertTrue(page.contains("Synthetic &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Co&quot;"));

        // nothing is loaded from the network
        assertFalse(Pattern.compile("(src|href)=\"(https?:)?//").matcher(page).find());
        assertFalse(page.contains("@import") || page.contains("url("));
        assertEquals(3, page.split("<script").length - 1, "the js class script, the data block and the main script");

        // no secrets or paths
        assertFalse(page.contains(TOKEN));
        assertFalse(page.contains(KEY));
        assertFalse(page.contains(temp.toString()));
        assertFalse(page.contains("/synthetic/path"));

        // without scripts the Company grouping is visible and the others hidden
        assertTrue(page.contains("id=\"view-COMPANY\" data-grouping=\"COMPANY\" data-title=\"Breakdown by Company\">"));
        assertTrue(page.contains("id=\"view-SECTOR\" data-grouping=\"SECTOR\" data-title=\"Breakdown by Sector\" hidden>"));
        // the heading follows the grouping: the script takes it from the embedded data
        assertTrue(page.contains("<h1 id=\"heading\">Breakdown by Company</h1>"));
        assertTrue(page.contains("\"COUNTRY\":\"Breakdown by Country (headquarters)\""));
        // tile colour legend: green held directly to blue through funds, swatches under the bars
        assertTrue(page.contains("<span class=\"legend-caption\">Tile color:</span> Held directly <span class=\"gradient\"></span>"
                        + " Through funds"));
        // the colours come from the tokens only: no hex value in the legend or on a tile
        assertTrue(page.contains(".chart-legend .gradient{background:linear-gradient(to right,var(--c-direct),var(--c-indirect))}"));
        assertTrue(page.contains("<span class=\"legend-caption\">Bar color:</span>"));
        assertTrue(page.contains("class=\"tm-tile\" style=\"--d:"));
        assertFalse(page.contains("class=\"tm-tile\" fill="));
        var overlapStart = page.indexOf("<figure class=\"chart funds-overlap\" data-chart=\"overlap\"");
        var overlap = page.substring(overlapStart, page.indexOf("</figure>", overlapStart));
        assertFalse(overlap.contains("legend-caption"), "no colour legend for the overlap matrix");
        assertFalse(overlap.substring(0, overlap.indexOf('>')).contains("hidden"), "the overlap figure is never hidden");
        // same-coloured tiles are separated by a stroke
        assertTrue(page.contains("stroke:var(--bg);stroke-width:1;vector-effect:non-scaling-stroke"));
        assertTrue(page.contains("<select id=\"grouping\" disabled>"));

        // generation time, staleness slot, data status collapsed on load, dark palette
        assertTrue(page.contains("<time id=\"generated\" datetime=\"2026-07-20T08:00:00Z\">"));
        assertTrue(page.contains("id=\"stale\" class=\"stale\" hidden"));
        assertTrue(page.contains("<details id=\"data-status\">"));
        assertTrue(page.contains("@media (prefers-color-scheme:dark)"));
        assertFalse(page.contains("Market classification"));

        assertStructure(page);

        // the inline script parses (Node.js runs in the dev image)
        var script = page.substring(page.lastIndexOf("<script>") + "<script>".length(), page.lastIndexOf("</script>"));
        var file = java.nio.file.Files.writeString(temp.resolve("page.js"), script);
        try
        {
            var check = new ProcessBuilder("node", "--check", file.toString()).redirectErrorStream(true).start();
            var output = new String(check.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            assertEquals(0, check.waitFor(), output);
        }
        catch (java.io.IOException e)
        {
            org.junit.jupiter.api.Assumptions.abort("Node.js not available: " + e.getMessage());
        }
    }

    @Test
    public void testTopBarHoldsTheViewTabsAndNothingOfOneView() throws Exception
    {
        var page = render();
        var header = page.substring(page.indexOf("<header"), page.indexOf("</header>"));
        assertTrue(Pattern.compile("<h1 id=\"heading\">[^<]*</h1><nav class=\"sections\"[^>]*>(<a [^>]*>[^<]*(<span[^>]*>[^<]*</span>)?</a>)+</nav>(<a id=\"newpage\" class=\"newpage\" href=\"index.html\">New page</a>)?<div class=\"guide needs-js\">")
                        .matcher(header).find(), "the view tabs follow the heading and end the bar line");
        // controls of one view are in its toolbar (design D9), not in the bar
        assertFalse(header.contains("<select") || header.contains("type=\"search\"") || header.contains("perf-tabs"),
                        header);
        var exposure = section(page, "exposure");
        var toolbar = exposure.substring(exposure.indexOf("<div class=\"toolbar"), exposure.indexOf("</div>",
                        exposure.indexOf("<div class=\"toolbar")));
        assertTrue(toolbar.contains("<select id=\"grouping\" disabled>") && toolbar.contains("id=\"search\"")
                        && toolbar.contains("<label for=\"grouping\">"), toolbar);
        // the toolbar comes right after the heading of its view and its "How to read" note, and needs the script
        assertTrue(Pattern.compile("</h2>\n<details class=\"howto\" data-howto=\"exposure\">.*?</details><div class=\"toolbar needs-js\">")
                        .matcher(exposure).find());
    }

    /** The text of a section: from its opening tag to the next top-level section or the end of the page. */
    private static String section(String page, String id)
    {
        var start = page.indexOf("<section id=\"" + id + "\"");
        assertTrue(start >= 0, "section " + id);
        var next = page.indexOf("<section id=\"", start + 1);
        return page.substring(start, next < 0 ? page.length() : next);
    }

    @Test
    public void testSectionsAndNavigation() throws Exception
    {
        var page = render();
        var order = List.of("overview", "performance", "strategy", "review", "exposure", "funds", "quality");
        int at = -1;
        for (var id : order)
        {
            var next = page.indexOf("<section id=\"" + id + "\" class=\"page-section\"><h2>");
            assertTrue(next > at, "order of the seven views at " + id);
            at = next;
        }
        assertEquals(order.size(), occurrences(page, "class=\"page-section\""));
        // the guide's welcome card and "How to read" note follow the heading (change add-page-guide)
        assertTrue(Pattern.compile("<h2>Overview</h2><div id=\"guide-welcome\"[\\s\\S]*?</details>\n<div id=\"overview-body\">")
                        .matcher(page).find());
        var nav = Pattern.compile("<nav class=\"sections\"[^>]*>([\\s\\S]*?)</nav>").matcher(page);
        assertTrue(nav.find());
        // the tabs are links to the headings, so they work without scripts
        var links = Pattern.compile("<a href=\"#([a-z]+)\" data-view=\"\\1\">").matcher(nav.group(1));
        var ids = new java.util.ArrayList<String>();
        while (links.find())
        {
            ids.add(links.group(1));
            assertTrue(page.contains("<section id=\"" + links.group(1) + "\""), "target of " + links.group(1));
        }
        assertEquals(order, ids);
        assertTrue(nav.group(1).matches("(?s).*Overview.*Performance.*Signals.*Breakdown.*Funds.*Data quality.*"),
                        nav.group(1));
        // the Signals tab shows the number of signals that fired as a badge; the address id stays "review"
        var signals = occurrences(section(page, "review"), "<details class=\"signal\"");
        assertTrue(signals > 0);
        assertTrue(nav.group(1).contains("<a href=\"#review\" data-view=\"review\">Signals<span class=\"count\" title=\""
                        + signals + " signals\">" + signals + "</span></a>"), nav.group(1));
        assertEquals(1, occurrences(nav.group(1), "class=\"count\""));
    }

    @Test
    public void testPageWithoutScriptsShowsEveryView() throws Exception
    {
        var page = render();
        // the root element gets its view and the js class from the script only
        assertTrue(page.startsWith("<!doctype html>\n<html lang=\"en\">"));
        var noScript = page.replaceAll("(?s)<script.*?</script>", "");
        assertFalse(noScript.contains("data-view=\"overview\"></html") || noScript.contains("<html lang=\"en\" "));
        for (var id : List.of("overview", "performance", "strategy", "review", "exposure", "funds", "quality"))
            assertTrue(noScript.contains("<section id=\"" + id + "\" class=\"page-section\">"), id);
        // no section is hidden or switched off by the markup; the style hides views only when a script has set one
        assertFalse(Pattern.compile("<section id=\"(overview|performance|review|exposure|funds|quality)\"[^>]*(hidden|current)")
                        .matcher(noScript).find());
        var css = css(page);
        assertTrue(css.contains("html[data-view] .page-section:not(.current)"));
        // without the js class nothing hides a view
        assertFalse(Pattern.compile("(^|\\})[^{}]*page-section[^{}]*\\{display:none").matcher(css.replace(
                        "html[data-view] .page-section:not(.current),.js:not([data-view]) .page-section:not(#overview){display:none}",
                        "")).find());
        // the toolbars need the script, the tabs do not
        assertEquals(1, occurrences(noScript, "class=\"toolbar needs-js\""), "the Exposure toolbar; this page has no performance");
        assertTrue(css.contains("html:not(.js) .needs-js{display:none}"));
    }

    @Test
    public void testStyleKeepsTheLayoutStable() throws Exception
    {
        var css = css(render());
        assertTrue(css.contains("html{scrollbar-gutter:stable}"));
        assertTrue(css.contains("table,.summary dd{font-variant-numeric:tabular-nums}"));
        assertTrue(css.contains("table.perf{table-layout:fixed;"));
        assertFalse(css.contains("table-layout:auto"));
        // the column widths are tokens in ch, resolved at the header
        for (var token : List.of("--w-name", "--w-amt", "--w-pct", "--w-pp", "--w-date", "--w-chips"))
            assertTrue(css.contains(token + ":"), token);
        assertTrue(css.contains("table.perf th.amt{width:var(--w-amt)}"));
        // the rules of the views, toolbars and tabs use tokens only
        var rules = Pattern.compile("(?s)(\\.toolbar[^{]*|\\.sections[^{]*|\\.stack[^{]*|td \\.chip[^{]*|\\.nm[^{]*)\\{([^}]*)\\}")
                        .matcher(css);
        int checked = 0;
        while (rules.find())
        {
            checked++;
            var body = rules.group(2);
            assertFalse(Pattern.compile("#[0-9a-fA-F]{3}|rgb|hsl|box-shadow").matcher(body).find(), rules.group(0));
            assertFalse(Pattern.compile("border-radius:\\d").matcher(body).find(), rules.group(0));
        }
        assertTrue(checked > 8, "rules checked " + checked);
        // every colour token has a dark value where it has a light one (the page defines --accent for both)
        assertTrue(css.contains("--accent:#2563a8") && css.contains("--accent:#8db8f2"));
    }

    @Test
    public void testDataQualityLineAndMark() throws Exception
    {
        var page = render();
        var line = Pattern.compile("<a class=\"chip quality-line([^\"]*)\" href=\"#quality\"[^>]*>([\\s\\S]*?)</a>")
                        .matcher(page);
        assertTrue(line.find());
        // the Overview and the Exposure summary each lead to the Data quality view
        assertEquals(2, occurrences(page, "quality-line"));
        assertTrue(line.group(2).contains("<span>Looked through 93.25% \u00b7 2 of 2 funds</span>"), line.group(2));
        // the synthetic portfolio keeps an unresolved value, which is the first problem
        assertEquals(" attention", line.group(1));
        assertTrue(line.group(2).contains("Unresolved value: "), line.group(2));

        // the largest company is above 10 percent and carries the mark in its card
        var card = Pattern.compile("<dt>Largest company</dt><dd>([\\s\\S]*?)</dd>").matcher(page);
        assertTrue(card.find());
        assertTrue(card.group(1).startsWith("<span class=\"card-mark\">"), card.group(1));
        assertEquals(1, occurrences(section(page, "exposure"), "class=\"card-mark\""));
    }

    @Test
    public void testFailedLookupRaisesAttentionWithItsText() throws Exception
    {
        var page = render(Map.of(), failEtfHoldings());
        var line = Pattern.compile("<a class=\"chip quality-line([^\"]*)\" href=\"#quality\"[^>]*>([\\s\\S]*?)</a>")
                        .matcher(page);
        assertTrue(line.find());
        assertEquals(" attention", line.group(1));
        assertTrue(line.group(2).contains("<span>&#9888;</span>"), line.group(2));
    }

    @Test
    public void testFundsAreListedOnceAndNotInTheDataStatus() throws Exception
    {
        var page = render();
        var funds = section(page, "funds");
        var names = new java.util.ArrayList<String>();
        var summaries = Pattern.compile("<tbody><tr class=\"top\"[\\s\\S]*?<summary>([^<]*)</summary>").matcher(funds);
        while (summaries.find())
            names.add(summaries.group(1));
        assertEquals(2, names.size(), names.toString());
        assertEquals(2, occurrences(funds, "<tbody><tr class=\"top\""));
        for (var name : names)
            assertEquals(1, occurrences(funds, ">" + name + "</summary>"), name);
        assertTrue(funds.contains("<tr class=\"detail\"") && funds.contains("colspan=\"8\""));
        assertTrue(funds.contains("<th class=\"chips\">Signals</th>") && occurrences(funds, "<td class=\"chips\">") == 2);

        // the data status lists no fund row and no fund table
        var quality = section(page, "quality");
        var statusStart = quality.indexOf("<details id=\"data-status\">");
        var statusEnd = quality.indexOf("<script", statusStart);
        var status = quality.substring(statusStart, statusEnd < 0 ? quality.length() : statusEnd);
        for (var name : names)
            assertFalse(status.contains(name), "no fund row of " + name);
        assertFalse(status.contains("<table class=\"funds\""));
        assertEquals(occurrences(status, "<table"), occurrences(status, "<table class=\"securities\""));

        // coverage and notices come after the Funds section
        var fundsAt = page.indexOf("<section id=\"funds\"");
        assertTrue(page.indexOf("<section class=\"coverage\">") > fundsAt);
        assertTrue(page.indexOf("<ul class=\"notices\">") > fundsAt);
        assertEquals(1, occurrences(page, "<section class=\"coverage\">"));
        assertEquals(1, occurrences(page, "<ul class=\"notices\">"));
    }

    @Test
    public void testFundsTableColumnsMatchAndTheNameKeepsAWidth() throws Exception
    {
        var page = render();
        var funds = section(page, "funds");
        var table = funds.substring(funds.indexOf("<table class=\"funds\""),
                        funds.indexOf("</table>", funds.indexOf("<table class=\"funds\"")));
        var columns = occurrences(table.substring(0, table.indexOf("</thead>")), "<th ");
        assertEquals(8, columns);
        var rows = Pattern.compile("<tr class=\"top\"[\\s\\S]*?</tr>").matcher(table);
        int checked = 0;
        while (rows.find())
        {
            checked++;
            assertEquals(columns, Pattern.compile("<td[ >]").matcher(rows.group()).results().count(), rows.group());
        }
        assertEquals(2, checked);
        assertEquals(checked, occurrences(table, "<tr class=\"detail\"><td colspan=\"" + columns + "\""));

        // the other columns have fixed widths; the minimum width of the table leaves room for the name
        var css = css(page);
        assertTrue(funds.contains("<div class=\"perf-scroll\"><table class=\"funds\">"));
        assertTrue(css.contains("table.funds{min-width:78em}"));
        assertFalse(css.contains("table.funds th.state{width:24%}"));
        assertTrue(css.contains("table.funds tr.top>td:first-child,table.funds td:first-child summary{white-space:nowrap;"));
    }

    /** Answers the fund compositions of the provider with a server error. */
    private static io.portfoliolens.http.HttpGet failEtfHoldings()
    {
        var delegate = new SyntheticProviders();
        return (uri, headers) -> uri.getPath().startsWith("/api/1/etf/holdings/")
                        ? io.portfoliolens.testing.RecordingHttp.json(500, "") : delegate.get(uri, headers);
    }

    /** The style sheet of the page. */
    private static String css(String page)
    {
        return page.substring(page.indexOf("<style>") + 7, page.indexOf("</style>"));
    }

    private static int occurrences(String text, String part)
    {
        int count = 0;
        for (int at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + part.length()))
            count++;
        return count;
    }

    private static final String[] GROUPINGS = { "COMPANY", "COUNTRY", "REGION", "SECTOR", "INDUSTRY", "CURRENCY",
                    "REVENUE_REGION" };

    private static void assertStructure(String page)
    {
        // a. no overlap figure in the chart pane; one in the Funds section
        var overlap = "data-chart=\"overlap\"";
        var paneStart = page.indexOf("<div class=\"chart-pane\"");
        var tablePane = page.indexOf("<div class=\"table-pane\"");
        assertTrue(paneStart >= 0 && tablePane > paneStart);
        assertFalse(page.substring(paneStart, tablePane).contains(overlap), "no overlap figure in the chart pane");
        assertEquals(1, occurrences(page, "<figure class=\"chart funds-overlap\" " + overlap), "one overlap figure");
        var fundsSection = section(page, "funds");
        assertEquals(1, occurrences(fundsSection, "<figure class=\"chart funds-overlap\" " + overlap)
                        + occurrences(fundsSection, "At least two decomposed funds are needed"),
                        "the Funds section holds one overlap figure or the message");

        // b. per grouping one treemap, one bars figure and one view; only COMPANY is visible
        for (var grouping : GROUPINGS)
        {
            var hidden = grouping.equals("COMPANY") ? ">" : " hidden>";
            for (var kind : new String[] { "treemap", "bars" })
            {
                var figure = "<figure class=\"chart\" data-chart=\"" + kind + "\" data-grouping=\"" + grouping + "\"";
                assertEquals(1, occurrences(page, figure), kind + " figure of " + grouping);
                assertTrue(page.contains(figure + hidden), kind + " figure of " + grouping + " visibility");
            }
            var view = Pattern.compile("<section class=\"view\" id=\"view-" + grouping + "\"[^>]*>").matcher(page);
            assertTrue(view.find(), "view of " + grouping);
            assertEquals(grouping.equals("COMPANY") ? 0 : 1, view.group().endsWith(" hidden>") ? 1 : 0,
                            "view visibility of " + grouping);
            assertFalse(view.find(), "one view of " + grouping);
        }
        assertEquals(GROUPINGS.length, occurrences(page, "<section class=\"view\""));

        // c. treemap and bars of the Company grouping have the same box
        var treemapBox = Pattern.compile("<svg class=\"treemap\" data-grouping=\"COMPANY\" viewBox=\"([^\"]*)\"")
                        .matcher(page);
        var barsBox = Pattern.compile("<figure class=\"chart\" data-chart=\"bars\" data-grouping=\"COMPANY\"[\\s\\S]*?"
                        + "<svg class=\"bars\" viewBox=\"([^\"]*)\"").matcher(page);
        assertTrue(treemapBox.find() && barsBox.find(), "both Company charts are drawn");
        assertEquals(treemapBox.group(1), barsBox.group(1));
        assertEquals("0 0 640 380", treemapBox.group(1));

        // d. all breakdown tables have the same head cell classes
        var heads = Pattern.compile("<table class=\"breakdown\"[^>]*><thead>([\\s\\S]*?)</thead>").matcher(page);
        var first = (String) null;
        int tables = 0;
        while (heads.find())
        {
            tables++;
            var classes = new java.util.ArrayList<String>();
            var th = Pattern.compile("<th class=\"([^\"]*)\"").matcher(heads.group(1));
            while (th.find())
                classes.add(th.group(1));
            var sequence = String.join("|", classes);
            if (first == null)
                first = sequence;
            assertEquals(first, sequence);
        }
        assertEquals(GROUPINGS.length, tables);
        assertEquals("rank|name|num|num|num|num share", first);
        var headTexts = Pattern.compile("<table class=\"breakdown\"[^>]*><thead>([\\s\\S]*?)</thead>").matcher(page);
        while (headTexts.find())
        {
            var text = headTexts.group(1).replaceAll("<[^>]*>", "|").replaceAll("\\|+", "|");
            assertTrue(text.contains("|Held directly|Through funds|Total|Share|"), text);
        }
        assertFalse(page.contains("Resolved") || page.contains("Indirect") || page.contains("Funds broken down"),
                        "the old terms do not occur");

        // e. every company block has a detail row with the contributions
        var blocks = Pattern.compile("<tbody class=\"block company\"[\\s\\S]*?</tbody>").matcher(page);
        int companies = 0;
        while (blocks.find())
        {
            companies++;
            assertTrue(blocks.group().contains("<tr class=\"detail\">"), "detail row");
            assertTrue(blocks.group().contains("<ul class=\"contrib sums\">"), "contributions list");
            assertTrue(blocks.group().indexOf("<tr class=\"detail\">") < blocks.group().indexOf("<ul class=\"contrib sums\">"));
        }
        assertTrue(companies > 0, "company blocks");

        // f. a grouped treemap has one zoom overlay per group, the Company treemap none
        var maps = Pattern.compile("<svg class=\"treemap\" data-grouping=\"([A-Z_]+)\"[\\s\\S]*?</svg>").matcher(page);
        int grouped = 0;
        while (maps.find())
        {
            var groups = occurrences(maps.group(), "class=\"tm-group\"");
            var zooms = occurrences(maps.group(), "class=\"tm-zoom\"");
            if (maps.group(1).equals("COMPANY"))
                assertEquals(0, zooms, "no overlays in the Company treemap");
            else if (groups > 0)
            {
                grouped++;
                assertEquals(groups, zooms, "overlays of " + maps.group(1));
            }
        }
        assertTrue(grouped > 0, "at least one grouped treemap");

        // g. the chart tabs: treemap and bars only
        for (var tab : new String[] { "treemap", "bars" })
            assertTrue(page.contains("role=\"tab\" id=\"tab-" + tab + "\" data-chart=\"" + tab + "\""), tab);
        assertEquals(2, occurrences(page.substring(paneStart, tablePane), "role=\"tab\""), "two tab buttons");

        // h. explanations and the rows of the data status
        assertTrue(page.contains("<details class=\"hint\">"));
        var funds = page.indexOf("<table class=\"funds\"");
        assertTrue(funds >= 0, "fund table");
        var fundTable = page.substring(funds, page.indexOf("</table>", funds));
        assertTrue(fundTable.contains("title=\"") && fundTable.contains("<tr class=\"detail\">"));

        // i. stable layout
        assertTrue(page.contains("table-layout:fixed"));
        assertTrue(page.contains("scrollbar-gutter:stable"));
    }
}
