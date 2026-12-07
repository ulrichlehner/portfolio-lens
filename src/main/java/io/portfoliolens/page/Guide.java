package io.portfoliolens.page;

import java.text.MessageFormat;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

/**
 * The page guide (change add-page-guide): the Guide button and its menu, the welcome card, the concepts, the "How to
 * read" notes and the tour steps. The content is written here, so it is readable without scripts and testable;
 * {@link GuideScript} only shows, moves and remembers it. The tour finds its elements by {@code #id} or by
 * {@code [data-guide="…"]}, never by layout classes, so a test can check that every step has its element.
 */
final class Guide
{
    private Guide()
    {
    }

    /** A concept: its id (the anchor {@code concept-<id>}), its name and its explanation. */
    record Concept(String id, String name, String text)
    {
    }

    /** A what's new entry: its id, the date it was added, its view (empty: the view stays), element, title and text. */
    record News(String id, LocalDate added, String view, String target, String title, String text)
    {
    }

    /** A tour step: its view (empty: the view stays), the selector of its element, its title and its text. */
    record Step(String view, String target, String title, String text)
    {
    }

    /**
     * A term to mark: the text before it, the term as written in the page, and the text after it. All marks the term in
     * every table (one per card); otherwise only its first place is marked.
     */
    record Mark(String before, String term, String after, String concept, boolean all)
    {
    }

    static final List<Concept> CONCEPTS;
    static final List<Step> STEPS;
    static final List<News> NEWS;
    static
    {
        var news = new ArrayList<News>();
        for (var n : GuideTexts.WhatsNew)
            news.add(new News(n[0], LocalDate.parse(n[1]), n[2], n[3], n[4], n[5]));
        NEWS = List.copyOf(news);
        var concepts = new ArrayList<Concept>();
        for (var c : GuideTexts.Concepts)
            concepts.add(new Concept(c[0], c[1], c[2]));
        CONCEPTS = List.copyOf(concepts);
        var steps = new ArrayList<Step>();
        for (var s : GuideTexts.Steps)
            steps.add(new Step(s[0], s[1], s[2], s[3]));
        STEPS = List.copyOf(steps);
    }

    /** The terms the page marks: table headers once per table, headings and the lead card once. */
    static final List<Mark> MARKS = List.of(new Mark(">", "Held directly", "</th>", "direct-indirect", true),
                    new Mark(">", "Through funds", "</th>", "look-through", true),
                    new Mark("title=\"Share of selected value\">", "Share", "</th>", "exposure-share", true),
                    new Mark(">", "vs benchmark", "</th>", "excess-return", true),
                    new Mark(">", "Volatility", "</th>", "volatility", true),
                    new Mark(">", "Max drawdown", "</th>", "drawdown", true),
                    new Mark("title=\"Contribution\">", "Contribution", "</th>", "contribution", true),
                    new Mark(">", "Running costs vs benchmark", "</th>", "ter", true),
                    new Mark(">", "Looked through", "</th>", "coverage", true),
                    new Mark(">", "Composition date", "</th>", "composition-date", true),
                    new Mark("<th>Your portfolio</th><th>", "Benchmark", "</th>", "benchmark", false),
                    new Mark("<h3>", "Risk budget", "<", "risk-budget", false),
                    new Mark("level-note\">The ", "usual swing", " of this period", "usual-swing", false),
                    new Mark("", "<abbr title=\"" + Texts.PercentagePoints + "\">pp</abbr>", "", "pp", false));

    private static String e(String text)
    {
        return Html.escape(text);
    }

    static Concept concept(String id)
    {
        return CONCEPTS.stream().filter(c -> c.id().equals(id)).findFirst().orElseThrow();
    }

    /** The Guide button with its menu, in the top bar. It needs the script. */
    static String button()
    {
        return "<div class=\"guide needs-js\"><button type=\"button\" id=\"guide-btn\" class=\"guide-btn\""
                        + " aria-haspopup=\"true\" aria-expanded=\"false\" aria-controls=\"guide-menu\">"
                        + "<span aria-hidden=\"true\">?</span> " + e(GuideTexts.Button) + "</button>"
                        + "<div id=\"guide-menu\" class=\"guide-menu\" role=\"menu\" aria-label=\"" + e(GuideTexts.MenuLabel)
                        + "\" hidden>"
                        + item("news", GuideTexts.MenuWhatsNew, true) + item("tour", GuideTexts.MenuTour, false)
                        + item("resume", "", true) + item("restart", GuideTexts.MenuRestart, true)
                        + item("concepts", GuideTexts.MenuConcepts, false) + item("howto", GuideTexts.MenuHowTo, false)
                        + "</div></div>";
    }

    private static String item(String action, String label, boolean hidden)
    {
        return "<button type=\"button\" role=\"menuitem\" data-guide-action=\"" + action + "\"" + (hidden ? " hidden" : "")
                        + ">" + e(label) + "</button>";
    }

    /** The welcome card on the Overview, hidden until the script finds that the welcome was never answered. */
    static String welcome()
    {
        return "<div id=\"guide-welcome\" class=\"guide-welcome needs-js\" role=\"region\" aria-labelledby=\"guide-welcome-title\""
                        + " hidden><div><p id=\"guide-welcome-title\" class=\"guide-welcome-title\">" + e(GuideTexts.WelcomeTitle)
                        + "</p><p>" + e(GuideTexts.WelcomeText) + "</p></div><div class=\"guide-actions\">"
                        + "<button type=\"button\" class=\"guide-primary\" data-guide-action=\"start\">" + e(GuideTexts.WelcomeStart)
                        + "</button><button type=\"button\" data-guide-action=\"later\">" + e(GuideTexts.WelcomeLater)
                        + "</button></div></div>";
    }

    /** The list of concepts below the views. Without scripts it is read in place; with them it feeds the panel. */
    static String concepts()
    {
        var out = new StringBuilder("<section id=\"concepts\" class=\"concepts\"><h2>").append(e(GuideTexts.ConceptsHeading))
                        .append("</h2><p>").append(e(GuideTexts.ConceptsIntro)).append("</p><dl>");
        for (var c : CONCEPTS)
            out.append("<div id=\"concept-").append(c.id()).append("\"><dt>").append(e(c.name())).append("</dt><dd>")
                            .append(e(c.text())).append("</dd></div>");
        return out.append("</dl></section>\n").toString();
    }

    /** A "How to read" note: the general text and, when the page has it, an example with the user's numbers. */
    static String howTo(String view, String text, Optional<String> example)
    {
        return "<details class=\"howto\" data-howto=\"" + view + "\"><summary>" + e(GuideTexts.HowToSummary)
                        + "</summary><p>" + e(text) + example.map(x -> " <span class=\"howto-example\">"
                                        + e(GuideTexts.Example) + e(x) + "</span>").orElse("")
                        + "</p></details>";
    }

    /** Puts a note right after the first heading of a view section. */
    static String afterHeading(String section, String note)
    {
        var end = section.indexOf("</h2>");
        if (end < 0)
            return section;
        end += "</h2>".length();
        return section.substring(0, end) + note + section.substring(end);
    }

    /** The "How to read" example of the Breakdown view: the largest company, its share and where it comes from. */
    static Optional<String> exposureExample(LookThroughViewPresenter.Model company)
    {
        for (var row : company.rows())
            if (row instanceof LookThroughViewPresenter.CompanyRow c && c.shareText().isPresent())
            {
                var sources = new ArrayList<String>();
                for (var contribution : c.contributions())
                {
                    var label = contribution.direct() ? GuideTexts.HowToExposureDirect : contribution.label();
                    if (!sources.contains(label))
                        sources.add(label);
                    if (sources.size() == 3)
                        break;
                }
                if (sources.isEmpty())
                    return Optional.empty();
                return Optional.of(MessageFormat.format(GuideTexts.HowToExposureExample, c.label(), c.shareText().get(),
                                join(sources)));
            }
        return Optional.empty();
    }

    /** "a", "a and b", "a, b and c". */
    static String join(List<String> parts)
    {
        if (parts.size() == 1)
            return parts.get(0);
        return String.join(", ", parts.subList(0, parts.size() - 1)) + " and " + parts.get(parts.size() - 1);
    }

    /** The tour steps for the embedded data. */
    static JsonArray stepsJson()
    {
        var steps = new JsonArray();
        for (var s : STEPS)
        {
            var step = new JsonObject();
            step.addProperty("view", s.view());
            step.addProperty("target", s.target());
            step.addProperty("title", s.title());
            step.addProperty("text", s.text());
            steps.add(step);
        }
        return steps;
    }

    /** The what's new entries for the embedded data; the script picks the ones the user has not seen. */
    static JsonArray newsJson()
    {
        var news = new JsonArray();
        for (var n : NEWS)
        {
            var entry = new JsonObject();
            entry.addProperty("id", n.id());
            entry.addProperty("added", n.added().toString());
            entry.addProperty("view", n.view());
            entry.addProperty("target", n.target());
            entry.addProperty("title", n.title());
            entry.addProperty("text", n.text());
            news.add(entry);
        }
        return news;
    }

    /** The labels the script shows. */
    static JsonObject labelsJson()
    {
        var labels = new JsonObject();
        labels.addProperty("back", GuideTexts.Back);
        labels.addProperty("next", GuideTexts.Next);
        labels.addProperty("done", GuideTexts.Done);
        labels.addProperty("close", GuideTexts.Close);
        labels.addProperty("stepOf", GuideTexts.StepOf);
        labels.addProperty("resume", GuideTexts.MenuResume);
        labels.addProperty("concepts", GuideTexts.ConceptsHeading);
        labels.addProperty("whatsNew", GuideTexts.MenuWhatsNew);
        labels.addProperty("newCount", GuideTexts.WhatsNewCount);
        labels.addProperty("show", GuideTexts.WhatsNewShow);
        labels.addProperty("all", GuideTexts.WhatsNewAll);
        labels.addProperty("newMark", GuideTexts.NewMark);
        labels.addProperty("newMarkLabel", GuideTexts.NewMarkLabel);
        return labels;
    }

    /** Marks the terms of {@link #MARKS} as links to their concept. */
    static String markTerms(String html)
    {
        var out = html;
        for (var mark : MARKS)
        {
            var find = mark.before() + mark.term() + mark.after();
            var replace = mark.before() + "<a class=\"term\" href=\"#concept-" + mark.concept() + "\" data-concept=\""
                            + mark.concept() + "\">" + mark.term() + "</a>" + mark.after();
            if (mark.all())
                out = out.replace(find, replace);
            // a term marked once stays the only one, also when the marks run again
            else if (!out.contains("data-concept=\"" + mark.concept() + "\""))
            {
                var at = out.indexOf(find);
                if (at >= 0)
                    out = out.substring(0, at) + replace + out.substring(at + find.length());
            }
        }
        return out;
    }
}
