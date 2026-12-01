package io.portfoliolens.provider;

import java.io.IOException;
import java.io.InterruptedIOException;
import java.io.StringReader;
import java.math.BigDecimal;
import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.TreeMap;
import java.util.function.BooleanSupplier;

import com.google.gson.JsonElement;
import com.google.gson.JsonParser;
import com.google.gson.Strictness;
import com.google.gson.stream.JsonReader;
import com.google.gson.stream.JsonToken;

import io.portfoliolens.core.BenchmarkSource;
import io.portfoliolens.core.CompositionRequestBudget;
import io.portfoliolens.core.CompositionResult;
import io.portfoliolens.core.CompositionResult.Status;
import io.portfoliolens.core.ProviderAccount;
import io.portfoliolens.provider.EulerpoolFundCompositionProvider.CredentialAccess;
import io.portfoliolens.provider.EulerpoolFundCompositionProvider.Transport;

/**
 * Benchmark prices and exchange rates from the Eulerpool API: the profile of the ISIN (for the currency of
 * its price series), its quotes, and the daily rate between two currencies. It shares the transport, the
 * key handling and the request budget of {@link EulerpoolFundCompositionProvider}. Requests carry only an
 * ISIN or currency codes and dates, never amounts. Nothing is requested without a key and the local
 * storage confirmation, and each request is one unit of the budget. No response body, key or exception
 * message escapes.
 */
public final class EulerpoolBenchmarkSource implements BenchmarkSource
{
    private static final String BASE = "https://api.eulerpool.com/api/1/";

    private final ProviderAccount account;
    private final CredentialAccess credentials;
    private final Transport transport;
    private final Clock clock;
    private final BooleanSupplier localStorageConfirmed;
    private final CompositionRequestBudget budget;

    public EulerpoolBenchmarkSource(ProviderAccount account, CredentialAccess credentials, Transport transport,
                    Clock clock, BooleanSupplier localStorageConfirmed, CompositionRequestBudget budget)
    {
        this.account = Objects.requireNonNull(account);
        this.credentials = Objects.requireNonNull(credentials);
        this.transport = Objects.requireNonNull(transport);
        this.clock = Objects.requireNonNull(clock);
        this.localStorageConfirmed = Objects.requireNonNull(localStorageConfirmed);
        this.budget = Objects.requireNonNull(budget);
    }

    @Override
    public String priceCurrency(String isin) throws BenchmarkFailure
    {
        return profile(isin).currency();
    }

    @Override
    public Profile profile(String isin) throws BenchmarkFailure
    {
        checkIsin(isin);
        var body = get(BASE + "etf/profile/" + isin);
        try
        {
            var json = parseDocument(body);
            if (!json.isJsonObject())
                throw new BenchmarkFailure(Reason.MALFORMED);
            var currency = json.getAsJsonObject().get("currency");
            if (currency == null || !currency.isJsonPrimitive() || !currency.getAsJsonPrimitive().isString()
                            || !currency.getAsString().trim().matches("[A-Z]{3}"))
                throw new BenchmarkFailure(Reason.UNKNOWN_CURRENCY);
            var name = json.getAsJsonObject().get("name");
            var text = name != null && name.isJsonPrimitive() && name.getAsJsonPrimitive().isString()
                            ? java.util.Optional.of(name.getAsString().strip()).filter(t -> !t.isEmpty())
                                            .map(t -> t.length() > 120 ? t.substring(0, 120) : t)
                            : java.util.Optional.<String>empty();
            // the provider states the running cost in percent: 0.14 is 0.14 % (change strategy-check, design D2)
            var expense = json.getAsJsonObject().get("expenseRatio");
            var ter = expense != null && expense.isJsonPrimitive() && expense.getAsJsonPrimitive().isNumber()
                            ? java.util.Optional.of(expense.getAsBigDecimal()).filter(v -> v.signum() >= 0 && v.compareTo(java.math.BigDecimal.TEN) <= 0)
                                            .map(v -> v.movePointLeft(2))
                            : java.util.Optional.<java.math.BigDecimal>empty();
            return new Profile(currency.getAsString().trim(), text, ter);
        }
        catch (IOException | RuntimeException e)
        {
            throw new BenchmarkFailure(Reason.MALFORMED);
        }
    }

    @Override
    public Map<LocalDate, BigDecimal> quotes(String isin, LocalDate from, LocalDate to) throws BenchmarkFailure
    {
        checkIsin(isin);
        var start = from.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli();
        var end = to.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli() - 1;
        return series(get(BASE + "etf/quotes/" + isin + "?startdate=" + start + "&enddate=" + end), false);
    }

    @Override
    public Map<LocalDate, BigDecimal> fx(String from, String to, FxRange range) throws BenchmarkFailure
    {
        if (!from.matches("[A-Z]{3}") || !to.matches("[A-Z]{3}"))
            throw new IllegalArgumentException();
        return series(get(BASE + "market/fx/" + from + "/" + to + "?range=" + range.code()), true);
    }

    private static void checkIsin(String isin)
    {
        if (isin == null || !isin.matches("[A-Z]{2}[A-Z0-9]{9}[0-9]"))
            throw new IllegalArgumentException();
    }

    /** Gates, charges and sends one request; returns the body of a 200 answer. */
    private String get(String url) throws BenchmarkFailure
    {
        Optional<String> token;
        try
        {
            token = credentials.getBearerToken(account);
        }
        catch (IOException | RuntimeException e)
        {
            token = Optional.empty();
        }
        if (token.isEmpty() || !CompositionCredentials.isValid(token.get()))
            throw new BenchmarkFailure(Reason.NO_KEY);
        if (!localStorageConfirmed.getAsBoolean())
            throw new BenchmarkFailure(Reason.NOT_CONFIRMED);
        if (!budget.acquirePermit(account, 1))
            throw new BenchmarkFailure(Reason.BUDGET);
        if (Thread.currentThread().isInterrupted())
            throw new BenchmarkFailure(Reason.NETWORK);
        EulerpoolFundCompositionProvider.Response response;
        try
        {
            response = transport.get(URI.create(url), "Bearer " + token.get());
        }
        catch (InterruptedIOException e)
        {
            throw new BenchmarkFailure(Reason.NETWORK);
        }
        catch (IOException | RuntimeException e)
        {
            record(Status.FAILED, Optional.empty());
            throw new BenchmarkFailure(Reason.NETWORK);
        }
        switch (response.status())
        {
            case 200:
                // a status the budget counts as an answer, not as a failure
                record(Status.UNAVAILABLE, Optional.empty());
                if (response.body() == null || response.body().isBlank())
                    throw new BenchmarkFailure(Reason.MALFORMED);
                return response.body();
            case 401:
                record(Status.AUTHENTICATION_FAILED, Optional.empty());
                throw new BenchmarkFailure(Reason.AUTHENTICATION);
            case 402:
            case 403:
                record(Status.ENTITLEMENT_FAILED, Optional.empty());
                throw new BenchmarkFailure(Reason.AUTHENTICATION);
            case 429:
                record(Status.RATE_LIMITED, EulerpoolFundCompositionProvider.retryAfter(response.retryAfter(), clock));
                throw new BenchmarkFailure(Reason.RATE_LIMITED);
            case 204:
            case 404:
                record(Status.UNAVAILABLE, Optional.empty());
                throw new BenchmarkFailure(Reason.HTTP);
            default:
                record(Status.FAILED, Optional.empty());
                throw new BenchmarkFailure(Reason.HTTP);
        }
    }

    private void record(Status status, Optional<Instant> retryAfter)
    {
        budget.record(account, new CompositionResult(status, Optional.empty(), retryAfter));
    }

    private static JsonElement parseDocument(String body) throws IOException
    {
        try (var reader = new JsonReader(new StringReader(body)))
        {
            reader.setStrictness(Strictness.STRICT);
            var json = JsonParser.parseReader(reader);
            if (reader.peek() != JsonToken.END_DOCUMENT)
                throw new IOException();
            return json;
        }
    }

    /** An array of {@code [timestamp_ms, value]}, or an object whose {@code rates} holds such an array. */
    private static Map<LocalDate, BigDecimal> series(String body, boolean fx) throws BenchmarkFailure
    {
        try
        {
            var json = parseDocument(body);
            var rows = fx ? (json.isJsonObject() ? json.getAsJsonObject().get("rates") : null) : json;
            if (rows == null || !rows.isJsonArray())
                throw new BenchmarkFailure(Reason.MALFORMED);
            var result = new TreeMap<LocalDate, BigDecimal>();
            for (var row : rows.getAsJsonArray())
            {
                if (!row.isJsonArray() || row.getAsJsonArray().size() < 2)
                    throw new BenchmarkFailure(Reason.MALFORMED);
                var millis = row.getAsJsonArray().get(0);
                var value = row.getAsJsonArray().get(1);
                if (!millis.isJsonPrimitive() || !value.isJsonPrimitive() || !millis.getAsJsonPrimitive().isNumber()
                                || !value.getAsJsonPrimitive().isNumber())
                    throw new BenchmarkFailure(Reason.MALFORMED);
                var price = new BigDecimal(value.getAsString());
                if (price.signum() <= 0)
                    throw new BenchmarkFailure(Reason.MALFORMED);
                // the price date is the UTC date of the timestamp; a later row of the same day wins
                result.put(Instant.ofEpochMilli(millis.getAsBigDecimal().longValueExact()).atZone(ZoneOffset.UTC)
                                .toLocalDate(), price);
            }
            return result;
        }
        catch (BenchmarkFailure e)
        {
            throw e;
        }
        catch (IOException | RuntimeException e)
        {
            throw new BenchmarkFailure(Reason.MALFORMED);
        }
    }
}
