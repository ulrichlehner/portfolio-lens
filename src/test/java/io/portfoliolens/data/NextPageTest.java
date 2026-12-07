package io.portfoliolens.data;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.IOException;

import org.junit.jupiter.api.Test;

/** The new page template with the page data in its slot (change add-new-page-first-view). */
public class NextPageTest
{
    private static final String SLOT = "<script type=\"application/json\" id=\"lens-data\"></script>";

    @Test
    public void testDataGoesIntoTheSlot() throws Exception
    {
        var page = PageData.nextPage("<p>a</p>" + SLOT + "<p>b</p>", "{\"x\":1}\n");
        assertEquals("<p>a</p><script type=\"application/json\" id=\"lens-data\">{\"x\":1}</script><p>b</p>", page);
    }

    /** A name such as "</script>" must not end the script element early. */
    @Test
    public void testClosingTagIsEscaped() throws Exception
    {
        var page = PageData.nextPage(SLOT, "{\"name\":\"a</script><b>\"}");
        assertEquals("<script type=\"application/json\" id=\"lens-data\">{\"name\":\"a<\\/script><b>\"}</script>", page);
    }

    @Test
    public void testTemplateWithoutSlot()
    {
        assertThrows(IOException.class, () -> PageData.nextPage("<p>no slot</p>", "{}"));
    }
}
