package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;

import io.portfoliolens.core.BenchmarkState;
import io.portfoliolens.core.CompositionRefreshCoordinator.Attempt;
import io.portfoliolens.core.CompositionRequestBudget;
import io.portfoliolens.core.CompositionRequestBudget.AccountSnapshot;
import io.portfoliolens.core.CompositionRequestBudget.Charge;
import io.portfoliolens.core.CompanyEnrichmentService.FailedLookup;
import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.core.ReviewSignals;
import io.portfoliolens.core.SignalKind;
import io.portfoliolens.page.PageInput.ProviderState;
import io.portfoliolens.page.PerformanceInput;
import io.portfoliolens.testing.TemporaryFolder;

/**
 * The status file and the run state of the job as the Java classes write them, recorded in
 * {@code src/test/resources/recorded/job-status/} on synthetic data (change port-job-to-typescript, part 5a):
 * {@code status.json} after a written run, a skipped run on top of it, a failed run and a second written run, and
 * {@code state.json} with every member and without any. The TypeScript job reads these files and writes the same bytes
 * ({@code job/test/job/status_compat_test.ts}); the files are public interface. A difference fails this test and names
 * the file. {@code -Dlens.golden.update=true} rewrites the files.
 */
public class StatusFixtureTest
{
    @RegisterExtension
    public final TemporaryFolder temporary = new TemporaryFolder();

    private static final Path RECORDED = Path.of("src", "test", "resources", "recorded", "job-status");
    private static final Instant START = Instant.parse("2026-07-20T08:00:00Z");
    private static final Instant GENERATED = Instant.parse("2026-07-20T08:00:41.250Z");
    private static final Instant NEXT = Instant.parse("2026-07-21T08:00:00Z");
    private static final Instant LATER = Instant.parse("2026-07-20T09:00:00Z");
    private static final Instant LATEST = Instant.parse("2026-07-21T09:30:15.123456789Z");
    private static final String KEY = "synthetic-provider-key";
    private static final io.portfoliolens.core.ProviderAccount ACCOUNT = LensRun.ACCOUNT;
    private static final String SALT = "000102030405060708090a0b0c0d0e0f";

    private static PerformanceInput performance(PerformanceInput.State state, Optional<String> failure, int warnings)
    {
        var periods = List.of(new Period(Kind.YEAR_TO_DATE, LocalDate.of(2025, 12, 31), LocalDate.of(2026, 7, 17), true),
                        new Period(Kind.ONE_YEAR, LocalDate.of(2025, 7, 17), LocalDate.of(2026, 7, 17), true),
                        new Period(Kind.TWO_YEARS, LocalDate.of(2024, 7, 17), LocalDate.of(2026, 7, 17), false),
                        new Period(Kind.SINCE_FIRST_TRADE, LocalDate.of(2025, 3, 3), LocalDate.of(2026, 7, 17), true));
        return new PerformanceInput(state, failure, "EUR", periods, List.of(), BenchmarkState.OK,
                        Optional.of(LocalDate.of(2026, 7, 17)), List.of(), List.of(), warnings, Optional.empty(),
                        Optional.empty(), Optional.empty(), Optional.empty(), List.of(), Optional.empty(),
                        Optional.empty(), Optional.empty());
    }

    private static ReviewSignals.Result signals()
    {
        var kinds = new java.util.ArrayList<ReviewSignals.KindResult>();
        var reasons = List.of(ReviewSignals.NotEvaluated.values());
        int reason = 0;
        for (var kind : SignalKind.values())
        {
            if (kind == SignalKind.BEHIND_BENCHMARK)
                kinds.add(new ReviewSignals.KindResult(kind, Optional.empty(),
                                List.of(signal(kind, "one"), signal(kind, "two"))));
            else if (kind == SignalKind.BEHIND_PORTFOLIO)
                kinds.add(new ReviewSignals.KindResult(kind, Optional.empty(), List.of()));
            else
                kinds.add(new ReviewSignals.KindResult(kind, Optional.of(reasons.get(reason++ % reasons.size())),
                                List.of()));
        }
        return new ReviewSignals.Result(kinds, Map.of());
    }

    private static ReviewSignals.Signal signal(SignalKind kind, String uuid)
    {
        return new ReviewSignals.Signal(kind, new ReviewSignals.InstrumentSubject(uuid, "Synthetic " + uuid), List.of(),
                        BigDecimal.ONE, BigDecimal.TEN);
    }

    private Map<String, byte[]> status() throws IOException
    {
        var directory = temporary.newFolder().toPath();
        var out = new TreeMap<String, byte[]>();

        var written = StatusFile.read(directory);
        written.written(START, GENERATED, ProviderState.UNCONFIRMED, 3, Optional.of(NEXT));
        written.budget(new CompositionRequestBudget.Usage(120, 20000, Duration.ofHours(24), Optional.of(NEXT)));
        written.performance(performance(PerformanceInput.State.OK, Optional.empty(), 2));
        written.benchmark(BenchmarkState.OK, Optional.of(LocalDate.of(2020, 1, 2)), Optional.of(LocalDate.of(2026, 7, 17)));
        written.gold(BenchmarkState.UNAVAILABLE, Optional.empty(), Optional.empty());
        written.signals(signals());
        written.write(directory);
        out.put("status-written.json", Files.readAllBytes(directory.resolve(StatusFile.FILE)));

        var skipped = StatusFile.read(directory);
        skipped.checked(LATER, ProviderState.ENABLED);
        skipped.write(directory);
        out.put("status-skipped.json", Files.readAllBytes(directory.resolve(StatusFile.FILE)));

        var failed = StatusFile.read(directory);
        failed.failed(LATEST, "synthetic failure: a=b <c> & 'd' \"quoted\" \\ é \t", ProviderState.NO_KEY);
        failed.write(directory);
        out.put("status-failed.json", Files.readAllBytes(directory.resolve(StatusFile.FILE)));

        var again = StatusFile.read(directory);
        again.written(LATEST, LATEST, ProviderState.UNCONFIRMED, 0, Optional.empty());
        again.budget(new CompositionRequestBudget.Usage(0, 1, Duration.ofMinutes(90), Optional.empty()));
        again.performance(performance(PerformanceInput.State.FAILED, Optional.of("synthetic reason"), 0));
        again.benchmark(BenchmarkState.STALE, Optional.of(LocalDate.of(2020, 1, 2)), Optional.of(LocalDate.of(2026, 7, 10)));
        again.gold(BenchmarkState.NOT_CONFIGURED, Optional.empty(), Optional.empty());
        again.write(directory);
        out.put("status-rewritten.json", Files.readAllBytes(directory.resolve(StatusFile.FILE)));
        return out;
    }

    private static String seed()
    {
        return "{\"version\":1,\"salt\":\"" + SALT + "\",\"budget\":{\"charges\":[],\"providerRetryAt\":\"MIN\"},"
                        + "\"attempts\":[]}";
    }

    private Map<String, byte[]> state() throws IOException
    {
        var out = new TreeMap<String, byte[]>();
        var directory = temporary.newFolder().toPath();
        Files.writeString(directory.resolve(RunState.FILE), seed());
        var minimal = RunState.read(directory, ACCOUNT).orElseThrow();
        minimal.write(directory, ACCOUNT);
        out.put("state-minimal.json", Files.readAllBytes(directory.resolve(RunState.FILE)));

        var state = RunState.read(directory, ACCOUNT).orElseThrow();
        state.setBudget(new CompositionRequestBudget.Snapshot(
                        List.of(new Charge(START, 40), new Charge(LATER, 80), new Charge(LATEST, 1)), NEXT,
                        Map.of(ACCOUNT, new AccountSnapshot(state.keyRevision(Optional.of(KEY)), true, LATER))));
        state.setAttempts(List.of(new Attempt(Map.of("ISIN", "XF0000000001", "WKN", "SYN001"), START, Instant.MIN, false, true),
                        new Attempt(Map.of("ISIN", "XS0000000002"), LATER, NEXT, true, false)));
        state.setFingerprint(Optional.of("0123456789abcdef"));
        state.setNextDueAt(Optional.of(NEXT));
        for (int index = 1; index <= 14; index++)
            state.lookupBackoff().put(Map.of("ISIN", String.format("XX00000000%02d", index), "kind", "profile" + index),
                            new LookThroughSession.LookupBackoff(index % 4 + 1, START.plusSeconds(index * 3600L)));
        state.setFailedLookups(List.of(new FailedLookup("PROFILE", "XX0000000010", 2, NEXT),
                        new FailedLookup("REGISTER", "XX0000000028", 1, LATER)));
        state.setValidationRules(2);
        state.write(directory, ACCOUNT);
        out.put("state-full.json", Files.readAllBytes(directory.resolve(RunState.FILE)));
        // the key revision as the file holds it, to check the 64 bits
        out.put("key-revision.txt", (state.keyRevision(Optional.of(KEY)) + "\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));
        out.put("key-revision-none.txt", (state.keyRevision(Optional.empty()) + "\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));
        return out;
    }

    private static final String FUND_A = "XX0000000002";
    private static final String FUND_B = "XX0000000010";

    /** The settings of some runs as text: the part that goes into the input fingerprint and the summary. */
    private Map<String, byte[]> settings() throws IOException
    {
        var scenarios = new java.util.ArrayList<Map<String, String>>();
        scenarios.add(Map.of());
        scenarios.add(Map.of(LensConfig.LIMIT_DRAWDOWN, "25", LensConfig.LIMIT_TRACKING_ERROR, " 5.5 ",
                        LensConfig.LIMIT_COMPANY, "100"));
        scenarios.add(Map.of(LensConfig.LIMIT_DRAWDOWN, "1E+2", LensConfig.LIMIT_TRACKING_ERROR, "0.0000001",
                        LensConfig.LIMIT_COMPANY, "12.500"));
        scenarios.add(Map.of(LensConfig.LIMIT_DRAWDOWN, "1E+2", LensConfig.LIMIT_TRACKING_ERROR,
                        "0.5E-3", LensConfig.LIMIT_COMPANY, "00100.00"));
        scenarios.add(Map.of(LensConfig.PP_URL, " http://localhost:5712 ", LensConfig.PP_FILE, " synthetic.portfolio ",
                        LensConfig.REPORTING_CURRENCY, "EUR", LensConfig.EULERPOOL_API_KEY, KEY,
                        LensConfig.LOCAL_STORAGE_CONFIRMED, "true", LensConfig.REGISTER_LOOKUP, "false",
                        LensConfig.REQUEST_BUDGET, "500", LensConfig.BENCHMARK, "none", LensConfig.GOLD,
                        "IE00B579F325"));
        scenarios.add(Map.of(LensConfig.CORE, FUND_A + ", " + FUND_B + ",", LensConfig.BETS,
                        "Emerging markets=XX0000000028+XX0000000036; Energy = XX0000000044;"));
        scenarios.add(Map.of(LensConfig.EULERPOOL_API_KEY, KEY, LensConfig.CACHE_DIR, "/var//cache/lens/"));
        var text = new StringBuilder();
        for (var scenario : scenarios)
        {
            var env = new java.util.HashMap<>(scenario);
            env.put(LensConfig.PP_TOKEN, "synthetic-pp-token");
            var settings = LensConfig.load(env, Optional.empty(), Path.of("/home/synthetic"), false).settings()
                            .orElseThrow();
            text.append(settings.fingerprintPart()).append('\n').append(settings).append('\n')
                            .append(settings.cacheDir()).append(' ').append(settings.runTimeout()).append(' ')
                            .append(settings.taxRate()).append('\n');
        }
        var out = new TreeMap<String, byte[]>();
        out.put("settings.txt", text.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
        return out;
    }

    @Test
    public void testRecordedStatusAndStateEqualWhatTheClassesWrite() throws IOException
    {
        var actual = new TreeMap<String, byte[]>();
        actual.putAll(status());
        actual.putAll(state());
        actual.putAll(settings());
        if (Boolean.getBoolean("lens.golden.update"))
        {
            if (Files.isDirectory(RECORDED))
                try (var old = Files.walk(RECORDED))
                {
                    for (var path : old.sorted(java.util.Comparator.reverseOrder()).toList())
                        Files.delete(path);
                }
            Files.createDirectories(RECORDED);
            for (var file : actual.entrySet())
                Files.write(RECORDED.resolve(file.getKey()), file.getValue());
            return;
        }
        if (!Files.isDirectory(RECORDED))
            fail("the recorded files " + RECORDED + " are missing; run with -Dlens.golden.update=true");
        var recorded = new TreeMap<String, byte[]>();
        try (var paths = Files.walk(RECORDED))
        {
            for (var path : paths.filter(Files::isRegularFile).toList())
                recorded.put(RECORDED.relativize(path).toString().replace('\\', '/'), Files.readAllBytes(path));
        }
        assertEquals(recorded.keySet(), actual.keySet(), "the files of the recorded status");
        for (var name : actual.keySet())
            assertEquals(new String(recorded.get(name), java.nio.charset.StandardCharsets.UTF_8),
                            new String(actual.get(name), java.nio.charset.StandardCharsets.UTF_8),
                            "the bytes of " + name + "; if the change is intended, run with -Dlens.golden.update=true");
    }
}
