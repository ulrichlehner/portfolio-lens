package io.portfoliolens.job;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Properties;

import io.portfoliolens.core.Isin;
import io.portfoliolens.provider.CompositionCredentials;
import io.portfoliolens.source.PpClient;

/**
 * The configuration of one run (design D5): environment variables, optionally a properties file
 * named on the command line (the environment wins), and secrets either directly or from a file
 * named by the {@code _FILE} variant. Error messages name settings, never values.
 */
public final class LensConfig
{
    public static final String PP_URL = "LENS_PP_URL";
    public static final String PP_TOKEN = "LENS_PP_TOKEN";
    public static final String PP_FILE = "LENS_PP_FILE";
    public static final String REPORTING_CURRENCY = "LENS_REPORTING_CURRENCY";
    public static final String EULERPOOL_API_KEY = "LENS_EULERPOOL_API_KEY";
    public static final String LOCAL_STORAGE_CONFIRMED = "LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED";
    public static final String BENCHMARK = "LENS_BENCHMARK";
    /** The benchmark without {@code LENS_BENCHMARK}: a broad world equity ETF that reinvests its dividends. */
    public static final String DEFAULT_BENCHMARK = "IE00BK5BQT80";
    /** The value of {@code LENS_BENCHMARK} that turns the benchmark off. */
    public static final String NO_BENCHMARK = "none";
    public static final String GOLD = "LENS_GOLD";
    /** Gold without {@code LENS_GOLD}: Xetra-Gold, physically backed, in EUR (change lead-chart-and-gold, D2). */
    public static final String DEFAULT_GOLD = "DE000A0S9GB0";
    public static final String REGISTER_LOOKUP = "LENS_REGISTER_LOOKUP";
    public static final String REQUEST_BUDGET = "LENS_REQUEST_BUDGET";
    public static final String RUN_TIMEOUT = "LENS_RUN_TIMEOUT";
    public static final String CACHE_DIR = "LENS_CACHE_DIR";
    public static final String OUTPUT_DIR = "LENS_OUTPUT_DIR";
    /** A percentage from 0 to 100; without it the rate is inferred from the bookings (change after-tax-comparison). */
    public static final String TAX_RATE = "LENS_TAX_RATE";
    /** Optional limits of the risk budget in percent, above 0 and at most 100, without defaults (change risk-budget). */
    public static final String LIMIT_DRAWDOWN = "LENS_LIMIT_DRAWDOWN";
    public static final String LIMIT_TRACKING_ERROR = "LENS_LIMIT_TRACKING_ERROR";
    public static final String LIMIT_COMPANY = "LENS_LIMIT_COMPANY";
    /** The ISINs of the core instruments, comma-separated (change add-bet-scoreboard). */
    public static final String CORE = "LENS_CORE";
    /** Named bets as {@code name=ISIN+ISIN} entries separated by semicolons (change add-bet-scoreboard). */
    public static final String BETS = "LENS_BETS";
    public static final String FILE_SUFFIX = "_FILE";

    /** The exact setting to add when a provider key is configured without the confirmation. */
    public static final String CONFIRMATION_HINT = LOCAL_STORAGE_CONFIRMED + "=true";

    private static final long MAX_SECRET_BYTES = 8192;

    public record Error(String setting, String message)
    {
        @Override
        public String toString()
        {
            return setting + ": " + message;
        }
    }

    public record Settings(URI ppUrl, Optional<String> ppToken, Optional<String> ppFile,
                    Optional<String> reportingCurrency, Optional<String> eulerpoolKey, boolean localStorageConfirmed,
                    boolean registerLookup, long requestBudget, Duration runTimeout, Path cacheDir,
                    Optional<Path> outputDir, Optional<String> benchmark, Optional<java.math.BigDecimal> taxRate,
                    Optional<String> gold, io.portfoliolens.core.RiskBudget.Limits limits,
                    io.portfoliolens.core.BetSettings bets)
    {
        /** A key is set but the confirmation is not: provider data is not used (design D6). */
        public boolean unconfirmedKey()
        {
            return eulerpoolKey.isPresent() && !localStorageConfirmed;
        }

        /** Provider requests are allowed: key and confirmation. */
        public boolean providerEnabled()
        {
            return eulerpoolKey.isPresent() && localStorageConfirmed;
        }

        /** The benchmark is the default one. */
        public boolean defaultBenchmark()
        {
            return benchmark.filter(DEFAULT_BENCHMARK::equals).isPresent();
        }

        /** Non-secret settings that change the result, for the input fingerprint. */
        public String fingerprintPart()
        {
            return String.join("|", ppUrl.toString(), ppFile.orElse(""), reportingCurrency.orElse(""),
                            String.valueOf(eulerpoolKey.isPresent()), String.valueOf(localStorageConfirmed),
                            String.valueOf(registerLookup), String.valueOf(requestBudget), benchmark.orElse(""), gold.orElse(""),
                            limits.toString(), bets.fingerprintPart());
        }

        @Override
        public String toString()
        {
            return "Settings[ppUrl=" + ppUrl + ", ppFile=" + ppFile.orElse("") + ", key="
                            + (eulerpoolKey.isPresent() ? "set" : "unset") + ", localStorageConfirmed="
                            + localStorageConfirmed + "]";
        }
    }

    public record Result(Optional<Settings> settings, List<Error> errors)
    {
        public Result
        {
            errors = List.copyOf(errors);
        }
    }

    private final Map<String, String> values;
    private final List<Error> errors = new ArrayList<>();

    private LensConfig(Map<String, String> values)
    {
        this.values = values;
    }

    /**
     * Reads the configuration. {@code home} is used for the default cache directory.
     *
     * @param requireOutput
     *            whether the output directory is required (the run command writes a page)
     */
    public static Result load(Map<String, String> environment, Optional<Path> configFile, Path home,
                    boolean requireOutput)
    {
        var merged = new HashMap<String, String>();
        var errors = new ArrayList<Error>();
        if (configFile.isPresent())
        {
            var properties = new Properties();
            try (InputStream in = Files.newInputStream(configFile.get()))
            {
                properties.load(new java.io.InputStreamReader(in, StandardCharsets.UTF_8));
                properties.stringPropertyNames().forEach(name -> merged.put(name, properties.getProperty(name)));
            }
            catch (IOException | IllegalArgumentException e)
            {
                errors.add(new Error("--config", "cannot read the configuration file"));
            }
        }
        environment.forEach((name, value) -> {
            if (name.startsWith("LENS_") || name.equals("XDG_CACHE_HOME"))
                merged.put(name, value);
        });
        var config = new LensConfig(merged);
        config.errors.addAll(errors);
        var settings = config.read(home, requireOutput);
        return new Result(config.errors.isEmpty() ? Optional.of(settings) : Optional.empty(), config.errors);
    }

    private Settings read(Path home, boolean requireOutput)
    {
        var url = text(PP_URL).orElse("http://127.0.0.1:5712");
        URI ppUrl = URI.create("http://127.0.0.1:5712");
        try
        {
            ppUrl = PpClient.validateBaseUrl(URI.create(url.trim()));
        }
        catch (IllegalArgumentException e)
        {
            errors.add(new Error(PP_URL, e.getMessage() == null ? "is not a valid URL" : e.getMessage()));
        }

        var token = secret(PP_TOKEN);
        if (token.isEmpty() && errors.stream().noneMatch(e -> e.setting().startsWith(PP_TOKEN)))
            errors.add(new Error(PP_TOKEN, "is required: create a token in Portfolio Performance (Preferences > MCP"
                            + " Server & REST API > Add client) and set " + PP_TOKEN + " or " + PP_TOKEN + FILE_SUFFIX));
        else if (token.isPresent() && !CompositionCredentials.isValid(token.get()))
            errors.add(new Error(PP_TOKEN, "contains characters that a token cannot contain (for example spaces)"));

        var key = secret(EULERPOOL_API_KEY);
        if (key.isPresent() && !CompositionCredentials.isValid(key.get()))
        {
            errors.add(new Error(EULERPOOL_API_KEY,
                            "is not a valid key: it contains whitespace, a line break or another character a key cannot contain"));
            key = Optional.empty();
        }

        var confirmed = bool(LOCAL_STORAGE_CONFIRMED, false);
        var register = bool(REGISTER_LOOKUP, true);

        long budget = 20000;
        var budgetText = text(REQUEST_BUDGET);
        if (budgetText.isPresent())
        {
            try
            {
                budget = Long.parseLong(budgetText.get().trim());
                if (budget < 0)
                    throw new NumberFormatException();
            }
            catch (NumberFormatException e)
            {
                errors.add(new Error(REQUEST_BUDGET, "must be a whole number of request units, 0 or more"));
            }
        }

        var timeout = Duration.ofMinutes(2);
        var timeoutText = text(RUN_TIMEOUT);
        if (timeoutText.isPresent())
        {
            try
            {
                timeout = Duration.parse(timeoutText.get().trim());
                if (timeout.isNegative() || timeout.isZero())
                    throw new DateTimeParseException("not positive", timeoutText.get(), 0);
            }
            catch (DateTimeParseException e)
            {
                errors.add(new Error(RUN_TIMEOUT, "must be a positive ISO-8601 duration such as PT2M"));
            }
        }

        var currency = text(REPORTING_CURRENCY).map(String::trim);
        if (currency.isPresent() && !currency.get().matches("[A-Z]{3}"))
            errors.add(new Error(REPORTING_CURRENCY, "must be a three-letter ISO 4217 code such as EUR"));

        var cacheDir = text(CACHE_DIR).map(Path::of).orElseGet(() -> text("XDG_CACHE_HOME").map(Path::of)
                        .orElse(home.resolve(".cache")).resolve("portfolio-lens"));
        // without the setting the default applies; "none" turns the benchmark off
        var benchmark = Optional.of(text(BENCHMARK).map(String::trim).orElse(DEFAULT_BENCHMARK))
                        .filter(value -> !value.equalsIgnoreCase(NO_BENCHMARK));
        if (benchmark.isPresent() && !Isin.isValid(benchmark.get()))
        {
            errors.add(new Error(BENCHMARK, "must be an ISIN: 12 characters with a valid check digit, or none"));
            benchmark = Optional.empty();
        }
        // gold the same way: a default, "none" turns it off (change lead-chart-and-gold)
        var gold = Optional.of(text(GOLD).map(String::trim).orElse(DEFAULT_GOLD))
                        .filter(value -> !value.equalsIgnoreCase(NO_BENCHMARK));
        if (gold.isPresent() && !Isin.isValid(gold.get()))
        {
            errors.add(new Error(GOLD, "must be an ISIN: 12 characters with a valid check digit, or none"));
            gold = Optional.empty();
        }
        Optional<java.math.BigDecimal> taxRate = Optional.empty();
        var taxText = text(TAX_RATE).map(String::trim).filter(t -> !t.isEmpty());
        if (taxText.isPresent())
        {
            try
            {
                var percent = new java.math.BigDecimal(taxText.get());
                if (percent.signum() < 0 || percent.compareTo(java.math.BigDecimal.valueOf(100)) > 0)
                    throw new NumberFormatException("out of range");
                taxRate = Optional.of(percent.movePointLeft(2));
            }
            catch (NumberFormatException e)
            {
                errors.add(new Error(TAX_RATE, "must be a percentage from 0 to 100 with a decimal point, such as 26.375"));
            }
        }
        var outputDir = text(OUTPUT_DIR).map(Path::of);
        if (requireOutput && outputDir.isEmpty())
            errors.add(new Error(OUTPUT_DIR, "is required: the directory where index.html is written"));

        return new Settings(ppUrl, token, text(PP_FILE).map(String::trim), currency, key, confirmed, register, budget,
                        timeout, cacheDir, outputDir, benchmark, taxRate, gold,
                        new io.portfoliolens.core.RiskBudget.Limits(limit(LIMIT_DRAWDOWN, errors),
                                        limit(LIMIT_TRACKING_ERROR, errors), limit(LIMIT_COMPANY, errors)),
                        bets());
    }

    private static final String ISIN_HINT = "an ISIN is 12 characters with a valid check digit";

    /**
     * The core and the bet groups (change add-bet-scoreboard). A malformed value, an instrument in two groups, a group
     * without a name and an instrument in the core and in a group are errors that name the setting, never the value.
     */
    private io.portfoliolens.core.BetSettings bets()
    {
        Optional<java.util.Set<String>> core = Optional.empty();
        var coreText = text(CORE).map(String::trim);
        if (coreText.isPresent())
        {
            var isins = new java.util.LinkedHashSet<String>();
            var valid = true;
            for (var part : coreText.get().split(",", -1))
            {
                var isin = part.trim();
                if (isin.isEmpty())
                    continue;
                if (Isin.isValid(isin))
                    isins.add(isin);
                else
                    valid = false;
            }
            if (!valid || isins.isEmpty())
                errors.add(new Error(CORE, "must be a comma-separated list of ISINs: " + ISIN_HINT));
            else
                core = Optional.of(isins);
        }
        var groups = new java.util.LinkedHashMap<String, java.util.Set<String>>();
        var seen = new java.util.HashSet<String>();
        var betsText = text(BETS);
        var ok = true;
        if (betsText.isPresent())
            for (var entry : betsText.get().split(";", -1))
            {
                if (entry.isBlank())
                    continue;
                var at = entry.indexOf('=');
                var name = at < 0 ? "" : entry.substring(0, at).trim();
                var members = new java.util.LinkedHashSet<String>();
                if (at < 0 || name.isEmpty())
                    ok = false;
                else
                    for (var part : entry.substring(at + 1).split("\\+", -1))
                    {
                        var isin = part.trim();
                        if (!Isin.isValid(isin))
                            ok = false;
                        else if (!seen.add(isin) && !members.contains(isin))
                            ok = false;
                        else
                            members.add(isin);
                    }
                if (members.isEmpty())
                    ok = false;
                else
                    groups.computeIfAbsent(name, k -> new java.util.LinkedHashSet<>()).addAll(members);
            }
        if (!ok)
        {
            errors.add(new Error(BETS, "must be name=ISIN+ISIN entries separated by semicolons, with a name, valid ISINs ("
                            + ISIN_HINT + ") and every ISIN in one group only"));
            groups.clear();
        }
        else if (core.isPresent() && core.get().stream().anyMatch(isin -> groups.values().stream().anyMatch(g -> g.contains(isin))))
        {
            errors.add(new Error(BETS, "names an instrument that " + CORE + " names as core: an instrument is in one or the other"));
            groups.clear();
        }
        return new io.portfoliolens.core.BetSettings(core, groups);
    }

    /** A limit as a fraction: a percentage above 0 and at most 100 with a decimal point, or empty when not set. */
    private Optional<java.math.BigDecimal> limit(String name, List<Error> errors)
    {
        var value = text(name).map(String::trim).filter(t -> !t.isEmpty());
        if (value.isEmpty())
            return Optional.empty();
        try
        {
            var percent = new java.math.BigDecimal(value.get());
            if (percent.signum() <= 0 || percent.compareTo(java.math.BigDecimal.valueOf(100)) > 0)
                throw new NumberFormatException("out of range");
            return Optional.of(percent.movePointLeft(2));
        }
        catch (NumberFormatException e)
        {
            errors.add(new Error(name, "must be a percentage above 0 and at most 100 with a decimal point, such as 12.5"));
            return Optional.empty();
        }
    }

    private Optional<String> text(String name)
    {
        return Optional.ofNullable(values.get(name)).filter(value -> !value.isBlank());
    }

    private boolean bool(String name, boolean fallback)
    {
        var value = Optional.ofNullable(values.get(name));
        if (value.isEmpty() || value.get().isEmpty())
            return fallback;
        return switch (value.get())
        {
            case "true" -> true;
            case "false" -> false;
            default -> {
                errors.add(new Error(name, "must be true or false"));
                yield fallback;
            }
        };
    }

    /** A secret from {@code NAME} or the file named by {@code NAME_FILE}, never both. */
    private Optional<String> secret(String name)
    {
        var direct = text(name);
        var file = text(name + FILE_SUFFIX);
        if (direct.isPresent() && file.isPresent())
        {
            errors.add(new Error(name, "is set both directly and through " + name + FILE_SUFFIX + "; set only one"));
            return Optional.empty();
        }
        if (direct.isPresent())
            return direct;
        if (file.isEmpty())
            return Optional.empty();
        var path = Path.of(file.get());
        try
        {
            if (!Files.isRegularFile(path) || Files.size(path) > MAX_SECRET_BYTES)
                throw new IOException("not a small regular file");
            var content = Files.readString(path, StandardCharsets.UTF_8);
            // one trailing line break, as editors and secret mounts add it
            if (content.endsWith("\r\n"))
                content = content.substring(0, content.length() - 2);
            else if (content.endsWith("\n"))
                content = content.substring(0, content.length() - 1);
            return content.isEmpty() ? Optional.empty() : Optional.of(content);
        }
        catch (IOException | RuntimeException e)
        {
            errors.add(new Error(name + FILE_SUFFIX, "names a file that cannot be read"));
            return Optional.empty();
        }
    }
}
