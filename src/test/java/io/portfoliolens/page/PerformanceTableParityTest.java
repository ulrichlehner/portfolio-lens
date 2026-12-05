package io.portfoliolens.page;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import io.portfoliolens.page.PerformanceSection.Cell;
import io.portfoliolens.page.PerformanceSection.Col;
import io.portfoliolens.page.PerformanceSection.Fit;
import io.portfoliolens.page.PerformanceSection.Row;
import io.portfoliolens.page.PerformanceSection.Table;

/**
 * The page script builds the instrument tables of the periods other than the default from data (change more-periods,
 * design D2, D3). On one table with every kind of cell it must write exactly the markup the server writes.
 */
public class PerformanceTableParityTest
{
    @TempDir
    Path temp;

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

    private static Table table()
    {
        var chips = List.of(new ReviewSection.Chip("Behind benchmark", "sig-a"), new ReviewSection.Chip("Lot at loss", "sig-b"));
        var cols = List.of(new Col("Instrument", Fit.NAME, true), Col.signed("Return", Fit.PERCENT, true),
                        new Col("Contribution", Fit.BAR_AMOUNT, true), new Col("Volatility", Fit.PERCENT, false));
        var held = List.of(
                        new Row("", List.of(new Cell("Synthetic \"A\" & <B>", "Synthetic A", List.of("short holding"), chips),
                                        new Cell("+1.00%", "0.01", List.of()),
                                        new Cell("+10.00", "10", List.of()).withBar("--z:50%;--a:50%;--b:60%;--bc:var(--c-pos)"),
                                        Cell.none()), "Currency part: 0.00\nDividends: 1.00"),
                        new Row("", List.of(new Cell("Synthetic O'Neil\u0001", "Synthetic O", List.of(), List.of()),
                                        new Cell("−2.00%", "-0.02", List.of("partial")),
                                        new Cell("−10.00", "-10", List.of()), Cell.text("12%")), null),
                        new Row("cost", List.of(Cell.text("Synthetic fees"), new Cell("−0.50%", "-0.005", List.of()),
                                        Cell.none(), Cell.none()), null));
        var sold = List.of(new Row("", List.of(new Cell("Synthetic Sold", "Synthetic Sold", List.of("sold 2026-03-12"), List.of()),
                        Cell.none(), new Cell("+1.00", "1", List.of()), Cell.none()), "Costs: −1.00"));
        var fixed = List.of(new Row("total", List.of(Cell.text("Total"), Cell.none(), new Cell("+1.00", "1", List.of()),
                        Cell.none())));
        return new Table("instruments", "Instruments", "A hint", "Amounts in EUR", "", cols, held, fixed, 2, "desc", true, sold);
    }

    @Test
    public void testScriptWritesTheServersTable() throws Exception
    {
        assumeTrue(nodeAvailable(), "Node.js runs in the dev image");
        var t = table();
        var server = new StringBuilder();
        PerformanceSection.tableHtml(server, t, "YEAR_TO_DATE-", "");
        var data = PerformanceSection.tableData(t, "YEAR_TO_DATE-").toString();
        var script = Script.LAYOUT + """
                        const t=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'));
                        process.stdout.write(Lens.perfTable(t));
                        """;
        var file = Files.writeString(temp.resolve("table.js"), script);
        var input = Files.writeString(temp.resolve("table.json"), data);
        var process = new ProcessBuilder("node", file.toString(), input.toString()).redirectErrorStream(true).start();
        var output = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        assertEquals(0, process.waitFor(), output);
        // the script builds the head the server marked for the guide (change add-page-guide)
        assertEquals(Guide.markTerms(server.toString()), output);
    }

    @Test
    public void testMeaningMarkers()
    {
        // guide "Meaning markers": signed columns get the colour of their sign, others and cost rows stay plain
        var server = new StringBuilder();
        PerformanceSection.tableHtml(server, table(), "YEAR_TO_DATE-", "");
        var html = server.toString();
        assertTrue(html.contains("<span class=\"up\">+1.00%</span>"), html);
        assertTrue(html.contains("<span class=\"down\">\u22122.00%</span>"), html);
        // the contribution column is not signed in this table, the volatility never
        assertFalse(html.contains("<span class=\"up\">+10.00"));
        assertFalse(html.contains("<span class=\"up\">12%"));
        assertEquals("0.00%", PerformanceSection.signed("0.00%"));
        // a cost row keeps its figure plain
        assertTrue(html.contains("data-v=\"-0.005\">\u22120.50%</td>"), html);
        assertEquals("<span class=\"up\">EUR +1.00</span>", PerformanceSection.signedFigure("EUR +1.00"));
    }
}
