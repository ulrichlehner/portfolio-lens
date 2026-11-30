package io.portfoliolens.provider;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.BenchmarkSource.BenchmarkFailure;
import io.portfoliolens.core.BenchmarkSource.FxRange;
import io.portfoliolens.core.BenchmarkSource.Reason;
import io.portfoliolens.core.CompositionRequestBudget;
import io.portfoliolens.core.ProviderAccount;
import io.portfoliolens.provider.EulerpoolFundCompositionProvider.Response;

/** Requests of the benchmark source on a fake transport; prices and keys are invented. */
public class EulerpoolBenchmarkSourceTest
{
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-05-20T12:00:00Z"), ZoneOffset.UTC);
    private static final ProviderAccount ACCOUNT = new ProviderAccount(EulerpoolFundCompositionProvider.ID, "local");
    private static final String ISIN = "IE00BK5BQT80";
    private static final String KEY = "synthetic-key";

    private final List<URI> uris = new ArrayList<>();
    private final List<String> authorizations = new ArrayList<>();
    private boolean confirmed = true;
    private Optional<String> key = Optional.of(KEY);
    private Function<URI, Response> answers = uri -> new Response(404, null, Optional.empty());
    private CompositionRequestBudget budget = budget(10);

    private static CompositionRequestBudget budget(long units)
    {
        return new CompositionRequestBudget(EulerpoolFundCompositionProvider.ID, CLOCK, units, Duration.ofHours(24),
                        Duration.ofMinutes(10));
    }

    private EulerpoolBenchmarkSource source()
    {
        return new EulerpoolBenchmarkSource(ACCOUNT, account -> key, (uri, authorization) -> {
            uris.add(uri);
            authorizations.add(authorization);
            return answers.apply(uri);
        }, CLOCK, () -> confirmed, budget);
    }

    private static Response ok(String body)
    {
        return new Response(200, body, Optional.empty());
    }

    @Test
    public void testProfileQuotesAndFxRequestsCarryOnlyIdentifiersAndDates() throws Exception
    {
        answers = uri -> {
            var path = uri.getPath();
            if (path.contains("/etf/profile/"))
                return ok("{\"currency\":\"GBP\",\"name\":\"Some Fund\",\"price\":123.4}");
            if (path.contains("/etf/quotes/"))
                return ok("[[1767600000000,100.5],[1767686400000,101.25]]");
            return ok("{\"from\":\"GBP\",\"to\":\"EUR\",\"range\":\"1m\",\"rates\":[[1767600000000,1.15]]}");
        };
        var source = source();
        assertEquals("GBP", source.priceCurrency(ISIN));
        var quotes = source.quotes(ISIN, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 1, 31));
        var rates = source.fx("GBP", "EUR", FxRange.ONE_MONTH);

        assertEquals(new BigDecimal("100.5"), quotes.get(LocalDate.of(2026, 1, 5)));
        assertEquals(2, quotes.size());
        assertEquals(new BigDecimal("1.15"), rates.get(LocalDate.of(2026, 1, 5)));
        assertEquals(List.of("https://api.eulerpool.com/api/1/etf/profile/" + ISIN,
                        "https://api.eulerpool.com/api/1/etf/quotes/" + ISIN + "?startdate=1767225600000&enddate=1769903999999",
                        "https://api.eulerpool.com/api/1/market/fx/GBP/EUR?range=1m"),
                        uris.stream().map(URI::toString).toList());
        assertEquals(List.of("Bearer " + KEY, "Bearer " + KEY, "Bearer " + KEY), authorizations);
        for (var uri : uris)
            assertFalse(uri.toString().contains(KEY));
        assertEquals(3, budget.usage().used());
    }

    @Test
    public void testNoRequestWithoutKey()
    {
        key = Optional.empty();
        var failure = assertThrows(BenchmarkFailure.class, () -> source().priceCurrency(ISIN));
        assertEquals(Reason.NO_KEY, failure.reason());
        assertEquals(List.of(), uris);
        assertEquals(0, budget.usage().used());
    }

    @Test
    public void testNoRequestWithoutConfirmation()
    {
        confirmed = false;
        var failure = assertThrows(BenchmarkFailure.class,
                        () -> source().quotes(ISIN, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 1, 31)));
        assertEquals(Reason.NOT_CONFIRMED, failure.reason());
        assertEquals(List.of(), uris);
    }

    @Test
    public void testBudgetRefusalMakesNoRequest()
    {
        budget = budget(0);
        var failure = assertThrows(BenchmarkFailure.class, () -> source().priceCurrency(ISIN));
        assertEquals(Reason.BUDGET, failure.reason());
        assertEquals(List.of(), uris);
    }

    @Test
    public void testUnknownOrMalformedCurrency()
    {
        for (var body : List.of("{\"name\":\"x\"}", "{\"currency\":\"gbp\"}", "{\"currency\":5}"))
        {
            answers = uri -> ok(body);
            assertEquals(Reason.UNKNOWN_CURRENCY,
                            assertThrows(BenchmarkFailure.class, () -> source().priceCurrency(ISIN)).reason(), body);
        }
        answers = uri -> ok("[1]");
        assertEquals(Reason.MALFORMED, assertThrows(BenchmarkFailure.class, () -> source().priceCurrency(ISIN)).reason());
    }

    @Test
    public void testMalformedSeries()
    {
        for (var body : List.of("{}", "[[1767600000000]]", "[[1767600000000,\"x\"]]", "[[1767600000000,-1]]",
                        "not json"))
        {
            answers = uri -> ok(body);
            assertEquals(Reason.MALFORMED, assertThrows(BenchmarkFailure.class,
                            () -> source().quotes(ISIN, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 1, 31))).reason(),
                            body);
        }
    }

    @Test
    public void testHttpFailuresAreReasonsNotExceptionsWithPayload()
    {
        answers = uri -> new Response(500, null, Optional.empty());
        assertEquals(Reason.HTTP, assertThrows(BenchmarkFailure.class, () -> source().priceCurrency(ISIN)).reason());
        answers = uri -> new Response(429, null, Optional.of("120"));
        assertEquals(Reason.RATE_LIMITED,
                        assertThrows(BenchmarkFailure.class, () -> source().priceCurrency(ISIN)).reason());
        // the rate limit pauses further requests
        assertEquals(Reason.BUDGET, assertThrows(BenchmarkFailure.class, () -> source().priceCurrency(ISIN)).reason());
    }

    @Test
    public void testAuthenticationFailureSuspendsTheAccount()
    {
        answers = uri -> new Response(401, null, Optional.empty());
        assertEquals(Reason.AUTHENTICATION,
                        assertThrows(BenchmarkFailure.class, () -> source().priceCurrency(ISIN)).reason());
        assertTrue(budget.isSuspended(ACCOUNT));
    }

    @Test
    public void testTransportFailureAndInvalidKey()
    {
        var failing = new EulerpoolBenchmarkSource(ACCOUNT, account -> key, (uri, authorization) -> {
            throw new IOException("secret detail " + KEY);
        }, CLOCK, () -> true, budget);
        var failure = assertThrows(BenchmarkFailure.class, () -> failing.priceCurrency(ISIN));
        assertEquals(Reason.NETWORK, failure.reason());
        assertFalse(String.valueOf(failure.getMessage()).contains(KEY));

        key = Optional.of("bad key with spaces");
        assertEquals(Reason.NO_KEY, assertThrows(BenchmarkFailure.class, () -> source().priceCurrency(ISIN)).reason());
    }

    @Test
    public void testIdentifiersAreRestricted()
    {
        assertThrows(IllegalArgumentException.class, () -> source().priceCurrency("IE00BK5BQT80/../x"));
        assertThrows(IllegalArgumentException.class, () -> source().fx("GB", "EUR", FxRange.MAX));
        assertEquals(List.of(), uris);
    }

    @Test
    public void testFxRangeCoversTheMissingDays()
    {
        assertEquals(FxRange.ONE_MONTH, FxRange.covering(1));
        assertEquals(FxRange.ONE_MONTH, FxRange.covering(31));
        assertEquals(FxRange.THREE_MONTHS, FxRange.covering(32));
        assertEquals(FxRange.ONE_YEAR, FxRange.covering(300));
        assertEquals(FxRange.MAX, FxRange.covering(5000));
    }
}
