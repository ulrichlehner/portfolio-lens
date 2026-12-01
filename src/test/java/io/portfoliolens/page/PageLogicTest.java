package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

/**
 * The page script keeps its address, the levels of the treemap, the breadcrumb and the search in
 * DOM-free functions. They run here in Node.js on a synthetic data block of about 300 companies,
 * and the results are compared with values derived from the same data.
 */
public class PageLogicTest
{
    private static final int COMPANIES = 300;
    private static final int ZEBRA = 270;
    private static final int EMPTY = 299;
    private static final double AREA = 640.0 * 380.0;
    private static final double MIN_AREA = 140;

    @TempDir
    Path temp;

    private JsonObject data;
    private final long[] direct = new long[COMPANIES];
    private final long[] indirect = new long[COMPANIES];

    private static boolean nodeAvailable()
    {
        try
        {
            return new ProcessBuilder("node", "--version").start().waitFor(10, TimeUnit.SECONDS);
        }
        catch (IOException | InterruptedException e)
        {
            return false;
        }
    }

    private long total(int i)
    {
        return direct[i] + indirect[i];
    }

    @BeforeEach
    public void buildData()
    {
        var companies = new JsonArray();
        for (int i = 0; i < COMPANIES; i++)
        {
            long total = i == EMPTY ? 0 : Math.round(1e12 * Math.pow(0.93, i));
            direct[i] = Math.round(total * 0.4);
            indirect[i] = total - direct[i];
            var name = i == ZEBRA ? "Synthetic Zebra Inc." : String.format("Synthetic Company %03d", i);
            var row = new JsonArray();
            row.add(i);
            row.add(name);
            row.add(direct[i]);
            row.add(indirect[i]);
            row.add(i);
            row.add(new JsonArray());
            companies.add(row);
        }

        var groups = new JsonObject();
        var sector = new JsonArray();
        var first = new JsonArray();
        // reverse order and a company without weight, so that sorting and filtering matter
        first.add(member(EMPTY, 1));
        for (int i = 9; i >= 0; i--)
            first.add(member(i, 1));
        sector.add(first);
        var second = new JsonArray();
        second.add(member(20, 1));
        second.add(member(21, 1));
        sector.add(second);
        groups.add("SECTOR", sector);
        var region = new JsonArray();
        var north = new JsonArray();
        north.add(member(3, 0.25));
        north.add(member(5, 1));
        region.add(north);
        groups.add("REVENUE_REGION", region);

        data = new JsonObject();
        data.add("c", companies);
        data.add("g", groups);
        data.addProperty("chartWidth", 640);
        data.addProperty("chartHeight", 380);
        data.addProperty("minTileArea", 140);
    }

    private static JsonArray member(int company, double factor)
    {
        var m = new JsonArray();
        m.add(company);
        m.add(factor);
        m.add(company);
        return m;
    }

    /** Calls {@code Lens.<function>} with the arguments; the text "$D" stands for the data block. */
    private JsonElement call(String function, Object... args) throws Exception
    {
        assumeTrue(nodeAvailable(), "Node.js runs in the dev image");
        var gson = new Gson();
        var request = new JsonObject();
        request.add("D", data);
        request.addProperty("fn", function);
        request.add("args", gson.toJsonTree(args));
        var script = Script.LAYOUT + """
                        const input=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'));
                        const args=input.args.map(a=>a==='$D'?input.D:a);
                        const r=Lens[input.fn].apply(null,args);
                        console.log(JSON.stringify(r===undefined?null:r));
                        """;
        var file = Files.writeString(temp.resolve("logic.js"), script);
        var input = Files.writeString(temp.resolve("input.json"), gson.toJson(request));
        var process = new ProcessBuilder("node", file.toString(), input.toString()).redirectErrorStream(true).start();
        var output = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        assertEquals(0, process.waitFor(), output);
        return JsonParser.parseString(output.trim());
    }

    private static List<Integer> ints(JsonArray array, String field)
    {
        var list = new ArrayList<Integer>();
        for (var e : array)
            list.add(field == null ? e.getAsInt() : e.getAsJsonObject().get(field).getAsInt());
        return list;
    }

    private static void assertAddress(JsonObject a, String grouping, String zoomKey, Integer depth, String chart)
    {
        if (grouping == null)
            assertTrue(a.get("g").isJsonNull());
        else
            assertEquals(grouping, a.get("g").getAsString());
        if (zoomKey == null)
            assertTrue(a.get("zoom").isJsonNull());
        else
        {
            assertEquals(zoomKey, a.getAsJsonObject("zoom").get("key").getAsString());
            assertEquals(depth.intValue(), a.getAsJsonObject("zoom").get("depth").getAsInt());
        }
        assertEquals(chart, a.get("chart").getAsString());
    }

    private JsonObject address(String hash) throws Exception
    {
        return call("parseAddress", hash).getAsJsonObject();
    }

    @Test
    public void testParseAddress() throws Exception
    {
        assertAddress(address("#grouping=SECTOR&zoom=3.1"), "SECTOR", "3", 1, "treemap");
        assertAddress(address("#grouping=COUNTRY&zoom=2.0"), "COUNTRY", "2", 0, "treemap");
        assertAddress(address("#chart=overlap&grouping=COMPANY"), "COMPANY", null, null, "treemap");
        assertAddress(address("#grouping=SECTOR&chart=overlap"), "SECTOR", null, null, "treemap");
        assertAddress(address("#grouping=COMPANY&zoom=all.2&foo=bar"), "COMPANY", "all", 2, "treemap");
        assertAddress(address(""), null, null, null, "treemap");
        assertAddress(address("#nonsense"), null, null, null, "treemap");
        assertAddress(address("#grouping=SECTOR&zoom=x.y"), "SECTOR", null, null, "treemap");
        assertAddress(address("#grouping=SECTOR&chart=pie"), "SECTOR", null, null, "treemap");
    }

    @Test
    public void testPerformanceStateInTheAddress() throws Exception
    {
        var a = address("#grouping=SECTOR&period=THREE_YEARS&psort=instruments.3.desc&zoom=3.1");
        assertAddress(a, "SECTOR", "3", 1, "treemap");
        assertEquals("THREE_YEARS", a.get("period").getAsString());
        assertEquals("instruments.3.desc", a.get("psort").getAsString());
        // addresses of earlier pages have none of it, and malformed values are ignored
        assertTrue(address("#grouping=SECTOR").get("period").isJsonNull());
        assertTrue(address("#period=three&psort=x").get("period").isJsonNull());
        assertTrue(address("#period=three&psort=x").get("psort").isJsonNull());

        var state = new JsonObject();
        state.addProperty("g", "SECTOR");
        state.addProperty("chart", "treemap");
        state.addProperty("period", "YEAR_TO_DATE");
        state.addProperty("psort", "instruments.2.asc");
        var hash = call("formatAddress", state).getAsString();
        assertEquals("#grouping=SECTOR&period=YEAR_TO_DATE&psort=instruments.2.asc", hash);
        assertEquals("YEAR_TO_DATE", address(hash).get("period").getAsString());
    }

    @Test
    public void testViewInTheAddress() throws Exception
    {
        assertEquals("funds", address("#view=funds").get("view").getAsString());
        assertEquals("exposure", address("#view=exposure&grouping=SECTOR").get("view").getAsString());
        // unknown views and bare ids that are no view are ignored
        assertTrue(address("#view=nonsense").get("view").isJsonNull());
        assertTrue(address("#c123").get("view").isJsonNull());
        // a bare view id is the link of a page without scripts
        assertEquals("quality", address("#quality").get("view").getAsString());
        var state = new JsonObject();
        state.addProperty("view", "review");
        state.addProperty("g", "SECTOR");
        state.addProperty("chart", "bars");
        state.addProperty("period", "THREE_YEARS");
        assertEquals("#view=review&grouping=SECTOR&chart=bars&period=THREE_YEARS",
                        call("formatAddress", state).getAsString());
        var viewOnly = new JsonObject();
        viewOnly.addProperty("view", "funds");
        assertEquals("#view=funds", call("formatAddress", viewOnly).getAsString());
    }

    @Test
    public void testAddressWithoutViewMapsToTheViewThatHoldsIt() throws Exception
    {
        // grouping, chart kind or treemap level: Exposure
        assertEquals("exposure", call("viewOfHash", "#grouping=SECTOR").getAsString());
        assertEquals("exposure", call("viewOfHash", "#grouping=COMPANY&zoom=all.1").getAsString());
        assertEquals("exposure", call("viewOfHash", "#zoom=3.0").getAsString());
        assertEquals("exposure", call("viewOfHash", "#chart=bars").getAsString());
        assertEquals("exposure", call("viewOfHash", "#chart=treemap").getAsString());
        assertEquals("exposure", call("viewOfHash", "#chart=overlap&grouping=COMPANY").getAsString());
        // period or performance sort: Performance
        assertEquals("performance", call("viewOfHash", "#period=THREE_YEARS").getAsString());
        assertEquals("performance", call("viewOfHash", "#psort=instruments.2.desc").getAsString());
        // the grouping wins when an address names both
        assertEquals("exposure", call("viewOfHash", "#grouping=SECTOR&period=YEAR_TO_DATE").getAsString());
        // nothing named: Overview
        assertEquals("overview", call("viewOfHash", "").getAsString());
        assertEquals("overview", call("viewOfHash", "#").getAsString());
        assertEquals("overview", call("viewOfHash", "#nonsense").getAsString());
        assertEquals("overview", call("viewOfHash", "#period=three&psort=x").getAsString());
        assertEquals("performance", call("viewOfHash", "#sub=kinds").getAsString());
        // a view in the address always wins
        assertEquals("funds", call("viewOfHash", "#view=funds&grouping=SECTOR").getAsString());
        assertEquals("quality", call("viewOfHash", "#quality").getAsString());
        assertEquals("performance", call("viewOfHash", "#view=performance").getAsString());
    }

    @Test
    public void testSwitchingTheViewKeepsTheRestOfTheAddress() throws Exception
    {
        // a chip or a tab changes the view and nothing else, so the grouping is not reset
        assertEquals("#view=review&grouping=SECTOR&zoom=3.1&chart=bars",
                        call("withView", "#grouping=SECTOR&zoom=3.1&chart=bars", "review").getAsString());
        assertEquals("#view=performance&grouping=SECTOR&period=THREE_YEARS&psort=instruments.2.asc",
                        call("withView", "#view=exposure&grouping=SECTOR&period=THREE_YEARS&psort=instruments.2.asc",
                                        "performance").getAsString());
        assertEquals("#view=funds", call("withView", "", "funds").getAsString());
        // an unknown view leaves the address as it is
        assertEquals("#grouping=SECTOR", call("withView", "#grouping=SECTOR", "nonsense").getAsString());
        // the result opens the view and the grouping
        var back = address(call("withView", "#grouping=COUNTRY", "review").getAsString());
        assertEquals("review", back.get("view").getAsString());
        assertEquals("COUNTRY", back.get("g").getAsString());
    }

    @Test
    public void testSubTabInTheAddress() throws Exception
    {
        assertEquals("lots", address("#view=performance&period=THREE_YEARS&sub=lots").get("sub").getAsString());
        assertTrue(address("#sub=Lots1").get("sub").isJsonNull());
        assertTrue(address("#grouping=SECTOR").get("sub").isJsonNull());
        var state = new JsonObject();
        state.addProperty("view", "performance");
        state.addProperty("period", "YEAR_TO_DATE");
        state.addProperty("sub", "kinds");
        assertEquals("#view=performance&period=YEAR_TO_DATE&sub=kinds", call("formatAddress", state).getAsString());
        // a view switch keeps the sub-tab
        assertTrue(call("withView", "#period=THREE_YEARS&sub=lots", "review").getAsString().contains("&sub=lots"));
    }

    @Test
    public void testNoPeriodInTheAddressSelectsTheDefaultInEveryStack() throws Exception
    {
        var periods = List.of("YEAR_TO_DATE", "ONE_YEAR", "THREE_YEARS", "SINCE_FIRST_TRADE");
        // the address names no period, an unknown one, or one the page does not have: the default is selected
        assertEquals("ONE_YEAR", call("pick", null, periods, "ONE_YEAR").getAsString());
        assertEquals("ONE_YEAR", call("pick", address("#view=overview&grouping=COMPANY&chart=bars").get("period")
                        .isJsonNull() ? null : "x", periods, "ONE_YEAR").getAsString());
        assertEquals("ONE_YEAR", call("pick", "NEXT_YEAR", periods, "ONE_YEAR").getAsString());
        assertEquals("THREE_YEARS", call("pick", "THREE_YEARS", periods, "ONE_YEAR").getAsString());
        // with the default shown, exactly one variant of each period stack is current: the key figures of the
        // Performance view and the Overview have a period only; the sub-tab stack has both or the sub-tab only
        int current = 0;
        for (var p : periods)
            if (call("variantOn", p, null, "ONE_YEAR", "bridge").getAsBoolean())
                current++;
        assertEquals(1, current);
        int sub = 0;
        for (var p : periods)
            if (call("variantOn", p, "bridge", "ONE_YEAR", "bridge").getAsBoolean())
                sub++;
        assertEquals(1, sub);
        assertFalse(call("variantOn", "ONE_YEAR", "kinds", "ONE_YEAR", "bridge").getAsBoolean());
        // the open lots have no period and follow the sub-tab alone
        assertTrue(call("variantOn", null, "lots", "THREE_YEARS", "lots").getAsBoolean());
        assertFalse(call("variantOn", null, "lots", "THREE_YEARS", "bridge").getAsBoolean());
    }

    @Test
    public void testChangesOfViewAndSubTabKeepEveryOtherPart() throws Exception
    {
        var all = "#view=exposure&grouping=COMPANY&zoom=all.1&chart=bars&period=THREE_YEARS&sub=kinds&psort=instruments.2.asc";
        var patch = new JsonObject();
        patch.addProperty("view", "performance");
        patch.addProperty("sub", "lots");
        assertEquals("#view=performance&grouping=COMPANY&zoom=all.1&chart=bars&period=THREE_YEARS&sub=lots"
                        + "&psort=instruments.2.asc", call("withState", all, patch).getAsString());
        // the example of the bug: chart and the rest survive a view and a sub-tab change
        var chart = new JsonObject();
        chart.addProperty("view", "performance");
        assertEquals("#view=performance&grouping=COMPANY&chart=bars",
                        call("withState", "#view=exposure&grouping=COMPANY&chart=bars", chart).getAsString());
        assertEquals("#view=review&grouping=COMPANY&zoom=all.1&chart=bars&period=THREE_YEARS&sub=kinds"
                        + "&psort=instruments.2.asc", call("withView", all, "review").getAsString());
        // null (the script) or an empty value removes a part: back on the default period and sub-tab
        var clear = new JsonObject();
        clear.addProperty("period", "");
        clear.addProperty("sub", "");
        assertEquals("#view=exposure&grouping=COMPANY&zoom=all.1&chart=bars&psort=instruments.2.asc",
                        call("withState", all, clear).getAsString());
    }

    @Test
    public void testViewsOfTheScriptAreThoseOfTheServer() throws Exception
    {
        var views = new ArrayList<String>();
        call("viewList").getAsJsonArray().forEach(e -> views.add(e.getAsString()));
        assertEquals(List.of("overview", "performance", "strategy", "review", "exposure", "funds", "quality"), views);
        assertEquals(Views.ALL.stream().map(Views.View::id).toList(), views);
    }

    @Test
    public void testFormatAddress() throws Exception
    {
        var state = new JsonObject();
        state.addProperty("g", "SECTOR");
        var zoom = new JsonObject();
        zoom.addProperty("key", "3");
        zoom.addProperty("depth", 2);
        state.add("zoom", zoom);
        state.addProperty("chart", "bars");
        var hash = call("formatAddress", state).getAsString();
        assertAddress(address(hash), "SECTOR", "3", 2, "bars");

        state.addProperty("chart", "treemap");
        var treemap = call("formatAddress", state).getAsString();
        assertFalse(treemap.contains("chart="), treemap);
        assertAddress(address(treemap), "SECTOR", "3", 2, "treemap");

        var plain = new JsonObject();
        plain.addProperty("g", "SECTOR");
        plain.addProperty("chart", "treemap");
        assertEquals("#grouping=SECTOR", call("formatAddress", plain).getAsString());
    }

    @Test
    public void testLevelOfAGroup() throws Exception
    {
        var level = call("levelMembers", "$D", "SECTOR", "0", 0).getAsJsonArray();
        // companies 0 to 9 by weight, the company without weight is left out
        var expected = new ArrayList<Integer>();
        for (int i = 0; i < 10; i++)
            expected.add(i);
        assertEquals(expected, ints(level, "idx"));
        for (int i = 0; i < level.size(); i++)
        {
            var m = level.get(i).getAsJsonObject();
            assertEquals(total(i), m.get("w").getAsDouble(), 0);
            assertEquals((double) direct[i] / total(i), m.get("d").getAsDouble(), 1e-12);
            if (i > 0)
                assertTrue(level.get(i - 1).getAsJsonObject().get("w").getAsDouble() > m.get("w").getAsDouble());
        }
    }

    @Test
    public void testPartOfACompany() throws Exception
    {
        var level = call("levelMembers", "$D", "REVENUE_REGION", "0", 0).getAsJsonArray();
        assertEquals(List.of(3, 5), ints(level, "idx").stream().sorted().toList());
        for (var e : level)
        {
            var m = e.getAsJsonObject();
            var i = m.get("idx").getAsInt();
            var factor = i == 3 ? 0.25 : 1.0;
            assertEquals(total(i) * factor, m.get("w").getAsDouble(), 1e-6);
            assertEquals((double) direct[i] / total(i), m.get("d").getAsDouble(), 1e-12);
        }
        assertEquals(5, level.get(0).getAsJsonObject().get("idx").getAsInt());
    }

    @Test
    public void testLevelThatDoesNotExist() throws Exception
    {
        assertTrue(call("levelMembers", "$D", "SECTOR", "99", 0).isJsonNull());
        assertTrue(call("levelMembers", "$D", "SECTOR", "all", 1).isJsonNull());
        assertTrue(call("levelMembers", "$D", "COMPANY", "3", 0).isJsonNull());
        assertTrue(call("levelMembers", "$D", "COMPANY", "all", 0).isJsonNull());
    }

    @Test
    public void testMergedLevels() throws Exception
    {
        double sum = 0;
        var members = new JsonArray();
        for (int i = 0; i < COMPANIES; i++)
        {
            if (total(i) <= 0)
                continue;
            sum += total(i);
            var m = new JsonObject();
            m.addProperty("w", total(i));
            m.addProperty("d", (double) direct[i] / total(i));
            m.addProperty("i", i);
            members.add(m);
        }
        var merged = call("merge", members, AREA / sum, MIN_AREA).getAsJsonObject();
        var others = ints(merged.getAsJsonArray("others"), "i");
        assertFalse(others.isEmpty());
        assertTrue(others.size() < COMPANIES - 1);

        var one = call("levelMembers", "$D", "COMPANY", "all", 1).getAsJsonArray();
        assertEquals(others, ints(one, "idx"));

        var two = ints(call("levelMembers", "$D", "COMPANY", "all", 2).getAsJsonArray(), "idx");
        assertFalse(two.isEmpty());
        assertTrue(two.size() < others.size());
        assertTrue(others.containsAll(two));

        assertTrue(call("levelMembers", "$D", "COMPANY", "all", 40).isJsonNull());
    }

    private static JsonArray equalMembers(int count, int firstIndex)
    {
        var members = new JsonArray();
        for (int i = 0; i < count; i++)
        {
            var m = new JsonObject();
            m.addProperty("w", 1);
            m.addProperty("d", 0.5);
            m.addProperty("i", firstIndex + i);
            members.add(m);
        }
        return members;
    }

    @Test
    public void testExploredLevelShowsMembersUntilHalfIsMerged() throws Exception
    {
        var members = equalMembers(2800, 0);
        var first = call("merge", members, AREA / 2800, MIN_AREA, true).getAsJsonObject();
        assertEquals(1400, first.getAsJsonArray("shown").size());
        assertEquals(1400, first.getAsJsonArray("others").size());

        // the merged rest is the next level: everything fits and nothing is merged
        var next = call("merge", first.getAsJsonArray("others"), AREA / 1400, MIN_AREA, true).getAsJsonObject();
        assertEquals(1400, next.getAsJsonArray("shown").size());
        assertEquals(0, next.getAsJsonArray("others").size());
    }

    @Test
    public void testExploredLevelShowsAtMostThreeThousandMembers() throws Exception
    {
        var level = call("merge", equalMembers(7000, 0), AREA / 7000, MIN_AREA, true).getAsJsonObject();
        assertEquals(3000, level.getAsJsonArray("shown").size());
        assertEquals(4000, level.getAsJsonArray("others").size());
    }

    @Test
    public void testExploredLevelWithSmallRestIsUnchanged() throws Exception
    {
        var members = new JsonArray();
        for (int i = 0; i < 40; i++)
        {
            var m = new JsonObject();
            m.addProperty("w", i < 10 ? 100 : 1);
            m.addProperty("d", 0.5);
            m.addProperty("i", i);
            members.add(m);
        }
        double scale = AREA / 1030;
        var plain = call("merge", members, scale, 300);
        assertEquals(30, plain.getAsJsonObject().getAsJsonArray("others").size());
        assertEquals(plain, call("merge", members, scale, 300, true));
    }

    @Test
    public void testCrumbs() throws Exception
    {
        var all = call("crumbs", "all", 2, null).getAsJsonArray();
        assertEquals(List.of("All", "Smaller companies", "Smaller companies (2)"), names(all));
        assertTrue(all.get(0).getAsJsonObject().get("level").isJsonNull());
        assertLevel(all.get(1), "all", 1);
        assertLevel(all.get(2), "all", 2);

        var group = call("crumbs", "3", 1, "Synthetic Sector").getAsJsonArray();
        assertEquals(List.of("All", "Synthetic Sector", "Smaller companies"), names(group));
        assertTrue(group.get(0).getAsJsonObject().get("level").isJsonNull());
        assertLevel(group.get(1), "3", 0);
        assertLevel(group.get(2), "3", 1);
    }

    private static List<String> names(JsonArray crumbs)
    {
        var list = new ArrayList<String>();
        for (var e : crumbs)
            list.add(e.getAsJsonObject().get("name").getAsString());
        return list;
    }

    private static void assertLevel(JsonElement crumb, String key, int depth)
    {
        var level = crumb.getAsJsonObject().getAsJsonObject("level");
        assertNotNull(level);
        assertEquals(key, level.get("key").getAsString());
        assertEquals(depth, level.get("depth").getAsInt());
    }

    @Test
    public void testSearch() throws Exception
    {
        assertEquals(List.of(ZEBRA), ints(call("search", "$D", "zebra").getAsJsonArray(), null));
        assertEquals(List.of(ZEBRA), ints(call("search", "$D", "ZEBRA").getAsJsonArray(), null));

        // "company 01" matches the names 010 to 019
        var several = ints(call("search", "$D", "Company 01").getAsJsonArray(), null);
        var expected = new ArrayList<Integer>();
        for (int i = 10; i < 20; i++)
            expected.add(i);
        assertEquals(expected, several);

        assertTrue(call("search", "$D", "no such company").getAsJsonArray().isEmpty());
        assertTrue(call("search", "$D", "").getAsJsonArray().isEmpty());
        assertTrue(call("search", "$D", "   ").getAsJsonArray().isEmpty());
    }
}
