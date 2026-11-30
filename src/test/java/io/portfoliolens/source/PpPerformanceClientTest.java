package io.portfoliolens.source;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.net.URI;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.source.PpException.Kind;
import io.portfoliolens.testing.RecordingHttp;

/** Request shape and tolerant parsing of the performance and trade reads, on synthetic JSON. */
public class PpPerformanceClientTest
{
    private static final String PERFORMANCE = """
                    {"openingDate":"2025-12-31","closingDate":"2026-05-20","reportingCurrency":"EUR",
                     "costMethod":"fifo","ttwror":0.05,"irr":null,"futureField":{"a":1},
                     "breakdown":{"openingValue":{"value":1000,"currency":"EUR"},
                       "unrealizedCapitalGains":{"value":40,"currency":"EUR"},
                       "realizedCapitalGains":{"value":10,"currency":"EUR"},
                       "income":{"value":5,"currency":"EUR"},"fees":{"value":-2,"currency":"EUR"},
                       "taxes":{"value":-3,"currency":"EUR"},"currencyGains":{"value":1,"currency":"EUR"},
                       "netDeposits":{"value":100,"currency":"EUR"},
                       "closingValue":{"value":1151,"currency":"EUR"}}}""";

    private static final String INSTRUMENTS = """
                    {"openingDate":"2025-12-31","closingDate":"2026-05-20","reportingCurrency":"EUR",
                     "items":[
                      {"uuid":"u-1","name":"Alpha Fund","currencyCode":"USD",
                       "valuation":{"shares":2.5,"openingValue":{"value":100,"currency":"EUR"},
                         "closingValue":{"value":120,"currency":"EUR"},"periodCostBasis":{"value":90,"currency":"EUR"}},
                       "gains":{"realizedCapitalGains":{"value":1,"currency":"EUR"},
                         "realizedCurrencyComponent":{"value":0.5,"currency":"EUR"},
                         "unrealizedCapitalGains":{"value":30,"currency":"EUR"},
                         "unrealizedCurrencyComponent":{"value":2,"currency":"EUR"}},
                       "income":{"dividends":{"value":4,"currency":"EUR"},"dividendCount":2,"lastDividend":"2026-03-01"},
                       "expenses":{"fees":{"value":1,"currency":"EUR"},"taxes":{"value":2,"currency":"EUR"}},
                       "moneyWeighted":{"irr":null},
                       "timeWeighted":{"ttwror":0.2,"ttwrorAnnualized":null},
                       "risk":{"volatility":0.1,"semiVolatility":null,"maxDrawdown":0.05,"longestDrawdownDays":12},
                       "futureGroup":{"x":1}},
                      {"uuid":"u-2","name":"Beta Corp","currencyCode":"EUR"}]}""";

    private static final String TRADES = """
                    {"reportingCurrency":"EUR","valuationDate":"2026-05-20","grouping":"per-lot","warnings":[
                      {"instrument":{"uuid":"u-9","name":"Gamma Ltd","currencyCode":null},"code":"new-code","message":"x"}],
                     "items":[
                      {"status":"closed","direction":"long","instrument":{"uuid":"u-1","name":"Alpha Fund","currencyCode":"USD"},
                       "start":"2024-03-04T00:00:00","end":"2025-11-18T00:00:00","shares":10,
                       "entryValue":{"value":1000,"currency":"EUR"},"exitValue":{"value":1300,"currency":"EUR"},
                       "profitLoss":{"value":300,"currency":"EUR"},"holdingPeriodDays":624,"irr":0.1,"return":0.3,
                       "extra":true},
                      {"status":"open","direction":"short","instrument":{"uuid":"u-2","name":"Beta Corp","currencyCode":null},
                       "start":"2026-01-05T09:30:00","end":null,"shares":3,
                       "entryValue":null,"exitValue":{"value":50,"currency":"EUR"},"profitLoss":null,
                       "holdingPeriodDays":10,"irr":null,"return":null},
                      {"status":"paused","direction":"sideways","instrument":{"uuid":"u-3","name":"Delta","currencyCode":null},
                       "start":"2026-01-05T09:30:00","end":null,"shares":1,
                       "entryValue":null,"exitValue":null,"profitLoss":null,
                       "holdingPeriodDays":1,"irr":null,"return":null}]}""";

    private static PpClient client(RecordingHttp http)
    {
        return new PpClient(URI.create("http://127.0.0.1:5712"), "synthetic-token", http);
    }

    private static RecordingHttp answering(String body)
    {
        return new RecordingHttp(uri -> RecordingHttp.json(200, body));
    }

    private static void assertReadOnly(RecordingHttp http)
    {
        assertEquals(1, http.requests().size());
        var request = http.requests().get(0);
        assertFalse(request.headers().keySet().stream().anyMatch(k -> k.equalsIgnoreCase("Origin")));
        assertEquals("Bearer synthetic-token", request.headers().get("Authorization"));
    }

    @Test
    public void testPerformanceRequestAndMapping() throws Exception
    {
        var http = answering(PERFORMANCE);
        var performance = client(http).performance("main file", LocalDate.of(2025, 12, 31),
                        LocalDate.of(2026, 5, 20), Optional.of("CHF"));

        assertReadOnly(http);
        var uri = http.requests().get(0).uri();
        assertEquals("/v1/files/main%20file/performance", uri.getRawPath());
        assertEquals("openingDate=2025-12-31&closingDate=2026-05-20&reportingCurrency=CHF&costMethod=fifo",
                        uri.getRawQuery());
        assertEquals(Optional.of(new BigDecimal("0.05")), performance.ttwror());
        assertEquals(Optional.empty(), performance.irr());
        assertEquals(new BigDecimal("1151"), performance.breakdown().closingValue());
        assertEquals(new BigDecimal("51"), performance.breakdown().performanceChange());
    }

    @Test
    public void testPerformanceWithoutReportingCurrency() throws Exception
    {
        var http = answering(PERFORMANCE);
        client(http).performance("main", LocalDate.of(2025, 12, 31), LocalDate.of(2026, 5, 20), Optional.empty());
        assertEquals("openingDate=2025-12-31&closingDate=2026-05-20&costMethod=fifo",
                        http.requests().get(0).uri().getRawQuery());
    }

    @Test
    public void testPerformanceMissingBreakdownFieldNamesEndpointAndField()
    {
        var body = PERFORMANCE.replace("\"closingValue\":{\"value\":1151,\"currency\":\"EUR\"}", "\"other\":1");
        var e = assertThrows(PpException.class, () -> client(answering(body)).performance("main",
                        LocalDate.of(2025, 12, 31), LocalDate.of(2026, 5, 20), Optional.empty()));
        assertEquals(Kind.MALFORMED, e.kind());
        assertTrue(e.getMessage().contains("performance"), e.getMessage());
        assertTrue(e.getMessage().contains("'closingValue'"), e.getMessage());
    }

    @Test
    public void testInstrumentPerformanceRequestAndMapping() throws Exception
    {
        var http = answering(INSTRUMENTS);
        var result = client(http).instrumentPerformance("main", LocalDate.of(2025, 12, 31),
                        LocalDate.of(2026, 5, 20), "EUR");

        assertReadOnly(http);
        var uri = http.requests().get(0).uri();
        assertEquals("/v1/files/main/performance/instruments", uri.getRawPath());
        assertEquals("openingDate=2025-12-31&closingDate=2026-05-20&reportingCurrency=EUR&costMethod=fifo"
                        + "&taxesAndFees=excluded"
                        + "&metrics=valuation,gains,income,expenses,moneyWeighted,timeWeighted,risk",
                        uri.getRawQuery());
        assertEquals(2, result.items().size());
        var full = result.items().get(0);
        assertEquals(new BigDecimal("2.5"), full.valuation().orElseThrow().shares());
        assertEquals(new BigDecimal("0.5"), full.gains().orElseThrow().realizedCurrencyComponent());
        assertEquals(2, full.income().orElseThrow().dividendCount());
        assertEquals(Optional.of(LocalDate.of(2026, 3, 1)), full.income().orElseThrow().lastDividend());
        assertEquals(new BigDecimal("2"), full.expenses().orElseThrow().taxes());
        assertEquals(Optional.empty(), full.moneyWeighted().orElseThrow().irr());
        assertEquals(Optional.of(new BigDecimal("0.2")), full.timeWeighted().orElseThrow().ttwror());
        assertEquals(Optional.empty(), full.timeWeighted().orElseThrow().ttwrorAnnualized());
        assertEquals(Optional.empty(), full.risk().orElseThrow().semiVolatility());
        assertEquals(12, full.risk().orElseThrow().longestDrawdownDays());
        var bare = result.items().get(1);
        assertTrue(bare.valuation().isEmpty() && bare.gains().isEmpty() && bare.income().isEmpty()
                        && bare.expenses().isEmpty() && bare.moneyWeighted().isEmpty()
                        && bare.timeWeighted().isEmpty() && bare.risk().isEmpty());
    }

    @Test
    public void testInstrumentGroupMissingRequiredFieldNamesEndpointAndField()
    {
        var body = INSTRUMENTS.replace("\"periodCostBasis\":{\"value\":90,\"currency\":\"EUR\"}", "\"x\":1");
        var e = assertThrows(PpException.class, () -> client(answering(body)).instrumentPerformance("main",
                        LocalDate.of(2025, 12, 31), LocalDate.of(2026, 5, 20), "EUR"));
        assertEquals(Kind.MALFORMED, e.kind());
        assertTrue(e.getMessage().contains("performance/instruments"), e.getMessage());
        assertTrue(e.getMessage().contains("'periodCostBasis'"), e.getMessage());
    }

    @Test
    public void testTradesRequestAndMapping() throws Exception
    {
        var http = answering(TRADES);
        var trades = client(http).trades("main", "EUR");

        assertReadOnly(http);
        var uri = http.requests().get(0).uri();
        assertEquals("/v1/files/main/trades", uri.getRawPath());
        assertEquals("grouping=per-lot&costMethod=fifo&taxesAndFees=excluded&reportingCurrency=EUR",
                        uri.getRawQuery());
        assertEquals(LocalDate.of(2026, 5, 20), trades.valuationDate());
        assertEquals(1, trades.warnings().size());
        assertEquals("u-9", trades.warnings().get(0).instrumentUuid());
        assertEquals("new-code", trades.warnings().get(0).code());

        var closed = trades.items().get(0);
        assertTrue(closed.isLong());
        assertEquals(LocalDateTime.of(2024, 3, 4, 0, 0), closed.start());
        assertEquals(Optional.of(LocalDateTime.of(2025, 11, 18, 0, 0)), closed.end());
        assertEquals(Optional.of(new BigDecimal("1000")), closed.entryValue());
        assertEquals(Optional.of(new BigDecimal("0.3")), closed.returnRate());
        assertEquals(624, closed.holdingPeriodDays());

        var shortTrade = trades.items().get(1);
        assertTrue(shortTrade.isShort());
        assertEquals(Optional.empty(), shortTrade.end());
        assertEquals(Optional.empty(), shortTrade.entryValue());
        assertEquals(Optional.empty(), shortTrade.profitLoss());
        assertEquals(Optional.empty(), shortTrade.returnRate());
        assertEquals(Optional.of(new BigDecimal("50")), shortTrade.exitValue());
    }

    @Test
    public void testUnknownTradeStatusAndDirectionAreKept() throws Exception
    {
        var trades = client(answering(TRADES)).trades("main", "EUR");
        var unknown = trades.items().get(2);
        assertEquals("paused", unknown.status());
        assertEquals("sideways", unknown.direction());
        assertFalse(unknown.isLong() || unknown.isShort());
    }

    @Test
    public void testTradesWithoutWarningsFieldAreRefused()
    {
        var body = TRADES.replaceFirst("(?s)\"warnings\":\\[.*?\\],\\s*\"items\"", "\"items\"");
        var e = assertThrows(PpException.class, () -> client(answering(body)).trades("main", "EUR"));
        assertEquals(Kind.MALFORMED, e.kind());
        assertTrue(e.getMessage().contains("trades") && e.getMessage().contains("'warnings'"), e.getMessage());
    }

    @Test
    public void testTradeMissingRequiredFieldNamesEndpointAndField()
    {
        var body = TRADES.replace("\"holdingPeriodDays\":624,", "");
        var e = assertThrows(PpException.class, () -> client(answering(body)).trades("main", "EUR"));
        assertEquals(Kind.MALFORMED, e.kind());
        assertTrue(e.getMessage().contains("trades") && e.getMessage().contains("'holdingPeriodDays'"),
                        e.getMessage());
    }
}
