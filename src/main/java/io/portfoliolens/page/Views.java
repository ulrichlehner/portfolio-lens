package io.portfoliolens.page;

import java.util.List;
import java.util.stream.Collectors;

/**
 * The views of the page in their order. One list serves the server (sections and top bar tabs) and the script
 * (the valid values of {@code view} in the page address), so they cannot drift apart.
 */
final class Views
{
    private Views()
    {
    }

    /** A view: the id of its section, which is also its address value, and its heading. */
    record View(String id, String heading)
    {
    }

    static final String EXPOSURE = "exposure";
    static final String FUNDS = "funds";
    static final String QUALITY = "quality";

    static final List<View> ALL = List.of(new View(OverviewSection.ID, Texts.OverviewHeading),
                    new View(PerformanceSection.ID, Texts.PerformanceHeading), new View(StrategySection.ID, Texts.StrategyHeading),
                    new View(ReviewSection.ID, Texts.ReviewHeading), new View(EXPOSURE, "Breakdown"),
                    new View(FUNDS, "Funds"), new View(QUALITY, "Data quality"));

    /** The view ids as a JavaScript array literal. */
    static String idsJs()
    {
        return ALL.stream().map(v -> "'" + v.id() + "'").collect(Collectors.joining(",", "[", "]"));
    }

    static String heading(String id)
    {
        return ALL.stream().filter(v -> v.id().equals(id)).findFirst().orElseThrow().heading();
    }
}
