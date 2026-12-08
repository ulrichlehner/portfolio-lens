package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

/** The texts, markup and script logic of the page guide (change add-page-guide), on invented values. */
public class GuideTest
{
    private static final Pattern ADVICE = Pattern.compile("(?i)\\b(buy|buying|sell|selling|should|must)\\b|(?<!not )\\brecommend");

    @TempDir
    Path temp;

    private static int sentences(String text)
    {
        return text.split("(?<=[.!?])\\s+(?=[A-Z])").length;
    }

    private static List<String> allTexts()
    {
        var texts = new ArrayList<String>();
        Guide.CONCEPTS.forEach(c -> texts.add(c.text()));
        Guide.STEPS.forEach(s -> texts.add(s.text()));
        Guide.NEWS.forEach(n -> texts.add(n.text()));
        texts.addAll(List.of(GuideTexts.HowToOverview, GuideTexts.HowToPerformance, GuideTexts.HowToStrategy,
                        GuideTexts.HowToReview, GuideTexts.HowToExposure, GuideTexts.HowToFunds, GuideTexts.HowToQuality,
                        GuideTexts.WelcomeText, GuideTexts.ConceptsIntro));
        return texts;
    }

    @Test
    public void testConceptsAreShortAndUnique()
    {
        assertEquals(20, Guide.CONCEPTS.size());
        var ids = new HashSet<String>();
        for (var c : Guide.CONCEPTS)
        {
            assertTrue(ids.add(c.id()), c.id());
            assertTrue(c.id().matches("[a-z-]+"), c.id());
            assertFalse(c.name().isBlank());
            assertTrue(sentences(c.text()) <= 4, c.id() + ": " + sentences(c.text()));
        }
        for (var id : List.of("look-through", "excess-return", "ttwror", "irr", "pp", "overlap", "drawdown"))
            assertTrue(ids.contains(id), id);
    }

    @Test
    public void testGuideExplainsAndNeverAdvises()
    {
        for (var text : allTexts())
            assertFalse(ADVICE.matcher(text).find(), text);
    }

    @Test
    public void testStepsFollowTheViewsWithOneToThreeEach()
    {
        var order = Views.ALL.stream().map(Views.View::id).toList();
        int last = -1;
        var perView = new java.util.HashMap<String, Integer>();
        for (var step : Guide.STEPS)
        {
            assertTrue(sentences(step.text()) <= 3, step.title());
            assertTrue(step.target().matches("#[a-z-]+|\\[data-guide=\"[a-z-]+\"\\]"), step.target());
            if (step.view().isEmpty())
                continue;
            int at = order.indexOf(step.view());
            assertTrue(at >= last, "views in their order: " + step.view());
            last = at;
            perView.merge(step.view(), 1, Integer::sum);
        }
        assertEquals(order.size(), perView.size(), "every view has a step");
        perView.values().forEach(n -> assertTrue(n >= 1 && n <= 3));
    }

    @Test
    public void testTermsAreMarkedOncePerTableAndOnlyOnce()
    {
        var html = "<table><thead><tr><th class=\"num pct\" title=\"Volatility\" data-sort=\"4\" tabindex=\"0\">Volatility</th>"
                        + "</tr></thead></table><table><tr><th>Volatility</th></tr></table>"
                        + "<div class=\"perf-block\" id=\"perf-risk\"><h3>Risk budget<details></details></h3></div>"
                        + "<h3>Risk budget</h3>";
        var marked = Guide.markTerms(html);
        // every table gets its mark; the header keeps its sort attributes
        assertEquals(2, marked.split("data-concept=\"volatility\"", -1).length - 1);
        assertTrue(marked.contains("data-sort=\"4\" tabindex=\"0\"><a class=\"term\" href=\"#concept-volatility\""
                        + " data-concept=\"volatility\">Volatility</a></th>"));
        // a heading term only at its first place
        assertEquals(1, marked.split("data-concept=\"risk-budget\"", -1).length - 1);
        // marking twice changes nothing
        assertEquals(marked, Guide.markTerms(marked));
    }

    @Test
    public void testNotesAndConceptsAreEscapedAndReadableWithoutScript()
    {
        var note = Guide.howTo("exposure", "Tiles <b>", Optional.of("A & B"));
        assertEquals("<details class=\"howto\" data-howto=\"exposure\"><summary>How to read this view</summary><p>Tiles"
                        + " &lt;b&gt; <span class=\"howto-example\">On your page: A &amp; B</span></p></details>", note);
        var concepts = Guide.concepts();
        assertTrue(concepts.startsWith("<section id=\"concepts\" class=\"concepts\"><h2>Concepts</h2>"));
        for (var c : Guide.CONCEPTS)
            assertTrue(concepts.contains("<div id=\"concept-" + c.id() + "\"><dt>"), c.id());
        assertTrue(Style.CSS.contains(".js .concepts{display:none}"));
        assertTrue(Guide.button().startsWith("<div class=\"guide needs-js\">"));
        assertTrue(Guide.welcome().contains("class=\"guide-welcome needs-js\"") && Guide.welcome().contains(" hidden>"));
        assertEquals("a, b and c", Guide.join(List.of("a", "b", "c")));
        assertEquals("<section><h2>X</h2>N<p>", Guide.afterHeading("<section><h2>X</h2><p>", "N"));
    }

    @Test
    public void testGuideTokensHaveALightAndADarkValue()
    {
        var root = Style.CSS.substring(Style.CSS.indexOf(":root{"), Style.CSS.indexOf("}", Style.CSS.indexOf(":root{")));
        var darkStart = Style.CSS.indexOf("@media (prefers-color-scheme:dark){:root{");
        var dark = Style.CSS.substring(darkStart, Style.CSS.indexOf("}}", darkStart));
        for (var token : List.of("--scrim:", "--ring:"))
        {
            assertTrue(root.contains(token), token);
            assertTrue(dark.contains(token), token);
        }
        assertTrue(root.contains("--z-guide:30"));
        assertTrue(Style.CSS.contains("transition:top var(--dur-1) var(--ease)"));
    }

    // ---- script logic in Node (dev image)

    private static boolean nodeAvailable()
    {
        try
        {
            return new ProcessBuilder("node", "--version").start().waitFor(10, TimeUnit.SECONDS);
        }
        catch (Exception e)
        {
            return false;
        }
    }

    private JsonObject node(String body) throws Exception
    {
        assumeTrue(nodeAvailable(), "Node.js runs in the dev image");
        var script = Script.LAYOUT + GuideScript.JS + "const G=Lens.guide;const out={};" + body
                        + "\nconsole.log(JSON.stringify(out));";
        var file = Files.writeString(temp.resolve("guide.js"), script);
        var process = new ProcessBuilder("node", file.toString()).redirectErrorStream(true).start();
        var output = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        assertEquals(0, process.waitFor(), output);
        return JsonParser.parseString(output.trim()).getAsJsonObject();
    }

    @Test
    public void testStoredStateHoldsOnlyTheGuideFields() throws Exception
    {
        var out = node("""
                        out.first=G.parse(null);out.broken=G.parse('{oops');
                        out.odd=G.parse('{"welcomed":"yes","step":2.5,"seen":7,"holdings":[1]}');
                        out.read=G.parse('{"v":1,"welcomed":true,"step":6,"seen":"1.28.0"}');
                        out.stored=JSON.parse(G.serialize({welcomed:true,step:6,seen:'1.28.0',value:12345,name:'x'}));
                        """);
        assertEquals("{\"welcomed\":false,\"step\":0,\"seen\":null,\"known\":[]}", out.get("first").toString());
        assertEquals(out.get("first"), out.get("broken"));
        assertEquals(out.get("first"), out.get("odd"));
        assertEquals("{\"welcomed\":true,\"step\":6,\"seen\":\"1.28.0\",\"known\":[]}", out.get("read").toString());
        // no figure or name of the portfolio is stored
        assertEquals("{\"v\":1,\"welcomed\":true,\"step\":6,\"seen\":\"1.28.0\",\"known\":[]}", out.get("stored").toString());
    }

    @Test
    public void testVersionHandOverAndResume() throws Exception
    {
        var out = node("""
                        var h=G.handOver({welcomed:true,step:5,seen:'1.28.0'},'1.29.0');
                        out.previous=h.previous;out.seen=h.state.seen;out.first=G.handOver(G.parse(null),'1.29.0').previous;
                        out.resume=G.resumeAt({step:5},14);out.done=G.resumeAt({step:0},14);out.stale=G.resumeAt({step:20},14);
                        out.label=G.format('Resume the tour at step {0}',6);out.count=G.format('{0} of {1}',4,14);
                        """);
        assertEquals("1.28.0", out.get("previous").getAsString());
        assertEquals("1.29.0", out.get("seen").getAsString());
        assertTrue(out.get("first").isJsonNull());
        assertEquals(5, out.get("resume").getAsInt());
        assertEquals(0, out.get("done").getAsInt());
        assertEquals(0, out.get("stale").getAsInt(), "a stored step beyond the tour starts again");
        assertEquals("Resume the tour at step 6", out.get("label").getAsString());
        assertEquals("4 of 14", out.get("count").getAsString());
    }

    @Test
    public void testWhatsNewEntriesAreShortDatedAndUnique()
    {
        assertFalse(Guide.NEWS.isEmpty());
        var ids = new HashSet<String>();
        java.time.LocalDate previous = null;
        for (var n : Guide.NEWS)
        {
            assertTrue(ids.add(n.id()) && n.id().matches("[a-z-]+"), n.id());
            assertFalse(n.added().isAfter(java.time.LocalDate.now()), n.id());
            if (previous != null)
                assertFalse(n.added().isAfter(previous), "newest first: " + n.id());
            previous = n.added();
            assertTrue(sentences(n.text()) <= 3, n.id());
            assertTrue(n.target().matches("#[a-z-]+|\\[data-guide=\"[a-z-]+\"\\]"), n.target());
            assertTrue(n.view().isEmpty() || Views.ALL.stream().anyMatch(v -> v.id().equals(n.view())), n.view());
        }
        assertTrue(Guide.button().contains("data-guide-action=\"news\" hidden>What&#39;s new</button>")
                        || Guide.button().contains("data-guide-action=\"news\" hidden>What's new</button>"), Guide.button());
    }

    @Test
    public void testTheUsualSwingHasAConceptATourNoteAndTheNewestEntry()
    {
        // change add-excess-levels: the lead card words its verdict by level, so the guide explains the usual swing
        // the entry of the switch to the new page came after it (change switch-to-new-page)
        assertEquals("new-page", Guide.NEWS.get(0).id());
        assertEquals("#newpage", Guide.NEWS.get(0).target());
        var news = Guide.NEWS.get(1);
        assertEquals("excess-levels", news.id());
        assertEquals(java.time.LocalDate.of(2026, 12, 7), news.added());
        assertEquals("[data-guide=\"lead\"]", news.target());
        assertTrue(Guide.concept("usual-swing").text().contains("tracking error"));
        var step = Guide.STEPS.stream().filter(s -> s.title().equals("The answer first")).findFirst().orElseThrow();
        assertTrue(step.text().contains("about level") && step.text().contains("usual swing"), step.text());
        assertFalse(step.text().contains("Green means"), step.text());
        assertTrue(GuideTexts.HowToOverview.contains("usual swing"));
        // the first mention of the usual swing in a lead card leads to its concept
        var marked = Guide.markTerms("<p class=\"vs level-note\">The usual swing of this period is 5.00 pp.</p>");
        assertTrue(marked.contains("<a class=\"term\" href=\"#concept-usual-swing\" data-concept=\"usual-swing\">usual swing</a>"), marked);
    }

    @Test
    public void testWhatsNewMarksOnlyUnseenRecentEntries() throws Exception
    {
        var out = node("""
                        var news=[{id:'c',added:'2026-07-01',target:'#c'},{id:'b',added:'2026-06-01',target:'#b'},
                          {id:'a',added:'2026-05-01',target:'#a'},{id:'old',added:'2025-12-01',target:'#old'},
                          {id:'gone',added:'2026-07-02',target:'#gone'}];
                        var has=function(t){return t!=='#gone';},ids=news.map(function(n){return n.id;});
                        // after an update: a and b seen, c new; an entry older than 180 days and one without its element are not
                        out.update=G.unseen(news,['a','b'],'2026-07-20T08:00:00Z',has).map(function(n){return n.id;});
                        // first use: every entry counts as seen
                        out.first=G.known({welcomed:false,known:[]},ids);
                        out.firstNew=G.unseen(news,out.first,'2026-07-20T08:00:00Z',has).length;
                        // a later opening keeps the known ids and adds nothing on its own
                        out.later=G.known({welcomed:true,known:['a','x']},ids);
                        // at most five, newest first
                        var many=[];for(var i=1;i<=7;i++)many.push({id:'n'+i,added:'2026-07-0'+i,target:'#n'});
                        out.five=G.unseen(many,[],'2026-07-20T08:00:00Z',function(){return true;}).map(function(n){return n.id;});
                        // the list of other ids is capped at 50
                        var lots=[];for(var j=0;j<70;j++)lots.push('old'+j);
                        out.capped=G.known({welcomed:true,known:lots.concat(['a'])},ids).length;
                        out.stored=JSON.parse(G.serialize({welcomed:true,step:0,seen:'1.29.0',known:['a','b']}));
                        """);
        assertEquals("[\"c\"]", out.get("update").toString());
        assertEquals("[\"c\",\"b\",\"a\",\"old\",\"gone\"]", out.get("first").toString());
        assertEquals(0, out.get("firstNew").getAsInt());
        assertEquals("[\"x\",\"a\"]", out.get("later").toString());
        assertEquals("[\"n7\",\"n6\",\"n5\",\"n4\",\"n3\"]", out.get("five").toString());
        assertEquals(51, out.get("capped").getAsInt());
        // the stored state holds the seen ids and nothing of the portfolio
        assertEquals("{\"v\":1,\"welcomed\":true,\"step\":0,\"seen\":\"1.29.0\",\"known\":[\"a\",\"b\"]}",
                        out.get("stored").toString());
    }

    @Test
    public void testStepsWithoutTheirElementAreLeftOut() throws Exception
    {
        var out = node("""
                        var steps=[{target:'#a'},{target:'[data-guide="gold"]'},{target:'#c'}];
                        out.kept=G.usable(steps,function(t){return t!=='[data-guide="gold"]';}).map(function(s){return s.target;});
                        """);
        assertEquals("[\"#a\",\"#c\"]", out.get("kept").toString());
    }

    @Test
    public void testPopoverStaysInsideTheWindow() throws Exception
    {
        var out = node("""
                        var w={width:375,height:700},p={width:351,height:200};
                        out.below=G.place({left:40,top:100,bottom:140},p,w,12);
                        out.above=G.place({left:300,top:600,bottom:650},p,w,12);
                        out.tall=G.place({left:0,top:-200,bottom:900},p,w,12);
                        """);
        assertEquals("{\"left\":12,\"top\":152}", out.get("below").toString());
        assertEquals("{\"left\":12,\"top\":388}", out.get("above").toString());
        assertEquals("{\"left\":12,\"top\":488}", out.get("tall").toString());
    }
}
