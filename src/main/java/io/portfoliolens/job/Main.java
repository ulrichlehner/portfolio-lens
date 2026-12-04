package io.portfoliolens.job;

import java.io.PrintStream;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.Optional;
import java.util.logging.ConsoleHandler;
import java.util.logging.Formatter;
import java.util.logging.Level;
import java.util.logging.LogRecord;
import java.util.logging.Logger;

import io.portfoliolens.Version;
import io.portfoliolens.http.HttpGet;
import io.portfoliolens.http.JdkHttpGet;
import io.portfoliolens.source.PpClient;
import io.portfoliolens.source.PpException;

/** Command-line entry point: {@code lens run} and {@code lens check}. */
public final class Main
{
    private static final String USAGE = """
                    Usage: lens <command> [--config <file>]

                      run     read Portfolio Performance, update the breakdown and write index.html
                      check   validate the configuration and PP access; no provider requests, no page

                    Configuration comes from LENS_* environment variables, optionally from a properties
                    file given with --config (the environment wins). See the README for all settings.
                    """;

    /** Kept referenced so the configured level is not lost to garbage collection. */
    private static final Logger LENS_LOGGER = Logger.getLogger("io.portfoliolens");

    private Main()
    {
    }

    public static void main(String[] args)
    {
        configureLogging();
        System.exit(run(args, System.getenv(), Path.of(System.getProperty("user.home")), System.out,
                        new LensRun.Environment(new JdkHttpGet(Version.userAgent()), Clock.systemDefaultZone(),
                                        () -> sleep(1100))));
    }

    /** Runs a command and returns the exit status; separated from {@link #main} for tests. */
    public static int run(String[] args, Map<String, String> environment, Path home, PrintStream out,
                    LensRun.Environment dependencies)
    {
        var log = Logger.getLogger(Main.class.getName());
        if (args.length == 0 || args[0].equals("--help") || args[0].equals("-h") || args[0].equals("help"))
        {
            out.print(USAGE);
            return args.length == 0 ? ExitStatus.CONFIG : ExitStatus.OK;
        }
        var command = args[0];
        Optional<Path> configFile = Optional.empty();
        for (int i = 1; i < args.length; i++)
        {
            if (args[i].equals("--config") && i + 1 < args.length)
                configFile = Optional.of(Path.of(args[++i]));
            else
            {
                log.severe("unknown argument; secrets are never accepted as arguments. " + USAGE);
                return ExitStatus.CONFIG;
            }
        }
        if (!command.equals("run") && !command.equals("check"))
        {
            log.severe("unknown command " + command + "\n" + USAGE);
            return ExitStatus.CONFIG;
        }

        var loaded = LensConfig.load(environment, configFile, home, command.equals("run"));
        if (loaded.settings().isEmpty())
        {
            loaded.errors().forEach(error -> log.severe("configuration: " + error));
            return ExitStatus.CONFIG;
        }
        var settings = loaded.settings().get();
        try
        {
            return command.equals("run") ? run(settings, dependencies) : check(settings, dependencies.http(), out);
        }
        catch (RuntimeException e)
        {
            log.log(Level.SEVERE, "unexpected error: " + e.getClass().getName());
            return ExitStatus.SOFTWARE;
        }
    }

    private static int run(LensConfig.Settings settings, LensRun.Environment dependencies)
    {
        var log = Logger.getLogger(Main.class.getName());
        log.info("Portfolio Lens " + Version.get() + " run started");
        try
        {
            var result = new LensRun(settings, dependencies).run();
            log.info("run finished: " + result.name().toLowerCase());
            return ExitStatus.OK;
        }
        catch (LensRun.Failure e)
        {
            log.severe(e.getMessage());
            return e.exitStatus();
        }
    }

    private static int check(LensConfig.Settings settings, HttpGet http, PrintStream out)
    {
        var log = Logger.getLogger(Main.class.getName());
        int status = ExitStatus.OK;
        try
        {
            var client = new PpClient(settings.ppUrl(), settings.ppToken().orElseThrow(), http);
            var version = client.version();
            out.println("Portfolio Performance REST API: " + version.apiVersion()
                            + version.applicationVersion().map(v -> " (PP " + v + ")").orElse(""));
            if (version.major() != 1)
            {
                log.severe("this Lens version needs REST API 1.x");
                status = ExitStatus.UNAVAILABLE;
            }
            else
            {
                var dummy = new LensRun(settings, new LensRun.Environment(http, Clock.systemUTC(), () -> {
                }));
                var file = dummy.selectFile(client.files());
                out.println("File: " + file.id() + file.alias().map(a -> " (alias " + a + ")").orElse(""));
            }
        }
        catch (PpException e)
        {
            log.severe(e.getMessage());
            status = ExitStatus.UNAVAILABLE;
        }
        out.println("Eulerpool API key: " + (settings.eulerpoolKey().isPresent() ? "set" : "not set"));
        out.println(LensConfig.LOCAL_STORAGE_CONFIRMED + ": " + settings.localStorageConfirmed());
        out.println("Register lookups (GLEIF): " + (settings.registerLookup() ? "on" : "off"));
        reportBenchmark(settings, out);
        reportTaxRate(settings, out);
        reportLimits(settings, out);
        if (settings.unconfirmedKey())
        {
            log.severe(LensRun.unconfirmedWarning());
            if (status == ExitStatus.OK)
                status = ExitStatus.CONFIG;
        }
        if (status == ExitStatus.OK)
            out.println("check passed");
        return status;
    }

    /** Where the tax rate of the comparison after taxes comes from; never the portfolio's values. */
    private static void reportTaxRate(LensConfig.Settings settings, PrintStream out)
    {
        out.println(settings.taxRate().isPresent() ? "Tax rate: set with " + LensConfig.TAX_RATE
                        : "Tax rate: inferred from the bookings (set " + LensConfig.TAX_RATE + " to override)");
    }

    /** The limits of the risk budget that are set, with their values, and those that are not (change risk-budget). */
    private static void reportLimits(LensConfig.Settings settings, PrintStream out)
    {
        var limits = settings.limits();
        out.println("Risk limits: " + limit("drawdown", LensConfig.LIMIT_DRAWDOWN, limits.drawdown()) + ", "
                        + limit("tracking error", LensConfig.LIMIT_TRACKING_ERROR, limits.trackingError()) + ", "
                        + limit("company", LensConfig.LIMIT_COMPANY, limits.company()));
    }

    private static String limit(String name, String setting, java.util.Optional<java.math.BigDecimal> value)
    {
        return value.map(v -> name + " " + v.movePointRight(2).stripTrailingZeros().toPlainString() + "%")
                        .orElse(name + " not set (" + setting + ")");
    }

    /** Whether a benchmark is configured and usable; no provider request (the ISIN is validated on load). */
    private static void reportBenchmark(LensConfig.Settings settings, PrintStream out)
    {
        if (settings.benchmark().isEmpty())
        {
            out.println("Benchmark: turned off with " + LensConfig.BENCHMARK + "=" + LensConfig.NO_BENCHMARK);
            return;
        }
        out.println(settings.defaultBenchmark() ? "Benchmark: default " + LensConfig.DEFAULT_BENCHMARK
                        : "Benchmark: configured, ISIN well-formed");
        if (settings.eulerpoolKey().isEmpty() || !settings.localStorageConfirmed())
            out.println("The benchmark needs a provider key and " + LensConfig.LOCAL_STORAGE_CONFIRMED
                            + "=true; without both it is not used.");
    }

    private static void sleep(long millis) throws java.io.InterruptedIOException
    {
        try
        {
            Thread.sleep(millis);
        }
        catch (InterruptedException e)
        {
            Thread.currentThread().interrupt();
            throw new java.io.InterruptedIOException();
        }
    }

    /** One line per event on standard error, without stack traces of provider payloads. */
    static void configureLogging()
    {
        configureLogging(System.getenv("LENS_LOG_LEVEL"));
    }

    /** {@code levelName} is a JDK logging level such as FINE; null means INFO. */
    static void configureLogging(String levelName)
    {
        var root = Logger.getLogger("");
        for (var handler : root.getHandlers())
            root.removeHandler(handler);
        var handler = new ConsoleHandler();
        handler.setFormatter(new Formatter()
        {
            private final DateTimeFormatter time = DateTimeFormatter.ISO_OFFSET_DATE_TIME.withZone(ZoneId.systemDefault());

            @Override
            public String format(LogRecord record)
            {
                return time.format(Instant.ofEpochMilli(record.getMillis())) + " " + record.getLevel().getName() + " "
                                + formatMessage(record) + System.lineSeparator();
            }
        });
        // the level applies to Lens only: JDK loggers (TLS, HTTP client) stay at INFO
        var level = Optional.ofNullable(levelName).map(Level::parse).orElse(Level.INFO);
        handler.setLevel(level.intValue() < Level.INFO.intValue() ? level : Level.INFO);
        root.setLevel(Level.INFO);
        root.addHandler(handler);
        LENS_LOGGER.setLevel(level);
    }
}
