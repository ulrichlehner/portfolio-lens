package io.portfoliolens.job;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.Optional;

import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import io.portfoliolens.core.BenchmarkState;
import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.core.ReviewSignals;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.page.PageInput.ProviderState;
import io.portfoliolens.page.PerformanceInput;

/**
 * {@code status.json} beside the page, for monitoring: when the page was generated, when the job
 * last checked, the last failure and whether provider data is used. It holds no amounts, names,
 * paths or secrets.
 */
public final class StatusFile
{
    public static final String FILE = "status.json";

    private final JsonObject json;

    private StatusFile(JsonObject json)
    {
        this.json = json;
    }

    /** The current status, or an empty one when the file is missing or unreadable. */
    public static StatusFile read(Path outputDir)
    {
        try
        {
            var file = outputDir.resolve(FILE);
            if (Files.exists(file))
                return new StatusFile(JsonParser.parseString(Files.readString(file)).getAsJsonObject());
        }
        catch (IOException | RuntimeException e)
        {
            // a broken status file is replaced
        }
        return new StatusFile(new JsonObject());
    }

    private void common(Instant checkedAt, ProviderState provider)
    {
        json.addProperty("lastCheckedAt", checkedAt.toString());
        json.addProperty("providerData", provider.name().toLowerCase(Locale.ROOT).replace('_', '-'));
        if (provider == ProviderState.UNCONFIRMED)
            json.addProperty("warning", LensRun.unconfirmedWarning());
        else
            json.remove("warning");
    }

    public void checked(Instant at, ProviderState provider)
    {
        common(at, provider);
        json.addProperty("result", "skipped");
        json.remove("error");
    }

    public void written(Instant startedAt, Instant generatedAt, ProviderState provider, int pendingLookups,
                    Optional<Instant> nextAttempt)
    {
        common(startedAt, provider);
        json.addProperty("result", "written");
        json.addProperty("generatedAt", generatedAt.toString());
        json.addProperty("lastSuccessAt", generatedAt.toString());
        json.addProperty("pendingLookups", pendingLookups);
        if (nextAttempt.isPresent())
            json.addProperty("nextAttemptAt", nextAttempt.get().toString());
        else
            json.remove("nextAttemptAt");
        json.remove("error");
    }

    public void budget(io.portfoliolens.core.CompositionRequestBudget.Usage usage)
    {
        var budget = new JsonObject();
        budget.addProperty("usedUnits", usage.used());
        budget.addProperty("capacityUnits", usage.capacity());
        budget.addProperty("window", usage.window().toString());
        budget.addProperty("exhausted", usage.exhausted());
        usage.oldestExpiresAt().ifPresent(at -> budget.addProperty("nextUnitsFreeAt", at.toString()));
        json.add("budget", budget);
    }

    /** The state and the available periods of the performance part; no figures, names or identifiers. */
    public void performance(PerformanceInput input)
    {
        var performance = new JsonObject();
        performance.addProperty("state", input.state().name().toLowerCase(Locale.ROOT).replace('_', '-'));
        input.failure().ifPresent(reason -> performance.addProperty("reason", reason));
        var periods = new JsonArray();
        input.periods().stream().filter(Period::available).map(period -> periodId(period.kind()))
                        .forEach(periods::add);
        performance.add("periods", periods);
        performance.addProperty("tradeWarnings", input.tradeWarnings());
        json.add("performance", performance);
    }

    /**
     * The benchmark state, the reason when it is not usable and the oldest and newest price day (change
     * comparison-start, D6); never the ISIN.
     */
    public void benchmark(BenchmarkState state, Optional<LocalDate> firstPriceDate, Optional<LocalDate> lastPriceDate)
    {
        json.add("benchmark", prices(state, firstPriceDate, lastPriceDate));
    }

    /** Gold like the benchmark: state, reason, oldest and newest price day, never the ISIN (change lead-chart-and-gold). */
    public void gold(BenchmarkState state, Optional<LocalDate> firstPriceDate, Optional<LocalDate> lastPriceDate)
    {
        json.add("gold", prices(state, firstPriceDate, lastPriceDate));
    }

    private static JsonObject prices(BenchmarkState state, Optional<LocalDate> firstPriceDate,
                    Optional<LocalDate> lastPriceDate)
    {
        var out = new JsonObject();
        out.addProperty("state", state.name().toLowerCase(Locale.ROOT).replace('_', '-'));
        if (state != BenchmarkState.OK && state != BenchmarkState.NOT_CONFIGURED)
            out.addProperty("reason", reason(state));
        firstPriceDate.ifPresent(date -> out.addProperty("firstPriceDate", date.toString()));
        lastPriceDate.ifPresent(date -> out.addProperty("lastPriceDate", date.toString()));
        return out;
    }

    /**
     * The state and, per signal kind, whether it was evaluated, the reason when not and the number of signals
     * that fired; no names, identifiers, amounts or returns. A skipped run does not call this, so the last
     * values stay.
     */
    public void signals(ReviewSignals.Result result)
    {
        var kinds = new JsonObject();
        for (var kind : result.kinds())
        {
            var entry = new JsonObject();
            entry.addProperty("evaluated", kind.evaluated());
            kind.reason().ifPresent(reason -> entry.addProperty("reason", reasonId(reason)));
            entry.addProperty("count", kind.count());
            kinds.add(kind.kind().id(), entry);
        }
        var signals = new JsonObject();
        signals.addProperty("state", "ok");
        signals.add("kinds", kinds);
        json.add("signals", signals);
    }

    /** One log line: the count per kind and the number of kinds not evaluated. */
    static String signalsSummary(ReviewSignals.Result result)
    {
        var line = new StringBuilder("signals:");
        long notEvaluated = 0;
        for (var kind : result.kinds())
        {
            line.append(' ').append(kind.kind().id()).append(' ').append(kind.count());
            if (!kind.evaluated())
                notEvaluated++;
        }
        return line.append(", ").append(notEvaluated).append(" kinds not evaluated").toString();
    }

    private static String reasonId(ReviewSignals.NotEvaluated reason)
    {
        return reason.name().toLowerCase(Locale.ROOT).replace('_', '-');
    }

    static String periodId(Kind kind)
    {
        return switch (kind)
        {
            case YEAR_TO_DATE -> "ytd";
            case ONE_YEAR -> "1y";
            case TWO_YEARS -> "2y";
            case THREE_YEARS -> "3y";
            case FIVE_YEARS -> "5y";
            case TEN_YEARS -> "10y";
            case SINCE_FIRST_TRADE -> "max";
        };
    }

    private static String reason(BenchmarkState state)
    {
        return switch (state)
        {
            case NO_KEY -> "no provider key";
            case NOT_CONFIRMED -> "local storage not confirmed";
            case UNKNOWN_CURRENCY -> "unknown currency";
            case UNAVAILABLE -> "prices unavailable";
            case STALE -> "prices not current, cached prices used";
            case OK, NOT_CONFIGURED -> "";
        };
    }

    public void failed(Instant at, String message, ProviderState provider)
    {
        common(at, provider);
        json.addProperty("result", "failed");
        json.addProperty("error", message);
        json.addProperty("lastFailureAt", at.toString());
    }

    public Optional<String> get(String name)
    {
        return json.has(name) ? Optional.of(json.get(name).getAsString()) : Optional.empty();
    }

    public void write(Path outputDir) throws IOException
    {
        AtomicFiles.write(outputDir.resolve(FILE),
                        new GsonBuilder().setPrettyPrinting().create().toJson(json).getBytes(StandardCharsets.UTF_8));
    }
}
