package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.TreeMap;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;

import io.portfoliolens.core.CompanyEnrichmentCache;
import io.portfoliolens.core.CompanyProfile;
import io.portfoliolens.core.CompositionPersistencePolicy;
import io.portfoliolens.core.CompositionPersistencePolicy.Permission;
import io.portfoliolens.core.ProviderAccount;
import io.portfoliolens.core.RegisterRecord;
import io.portfoliolens.core.RevenueSplit;
import io.portfoliolens.core.RiskBudget;
import io.portfoliolens.testing.TemporaryFolder;

/**
 * The cache files of the job as the Java classes write them, recorded in {@code src/test/resources/recorded/job-cache/}
 * on synthetic data (change port-job-to-typescript, part 4c): the company enrichment cache, the benchmark cache, the
 * benchmark leader cache and the fund cost cache. The binary files of the enrichment cache are kept as lower case hex
 * text in {@code <name>.hex}, because the privacy test reads every test resource as text; the JSON files are kept as
 * they are. The TypeScript job reads these files and writes the same bytes ({@code job/test/job/cache_compat_test.ts});
 * the files are public interface. A difference fails this test and names the file. {@code -Dlens.golden.update=true}
 * rewrites the files.
 */
public class CacheFixtureTest
{
    @RegisterExtension
    public final TemporaryFolder temporary = new TemporaryFolder();

    private static final Path RECORDED = Path.of("src", "test", "resources", "recorded", "job-cache");
    private static final Instant START = Instant.parse("2026-01-01T12:00:00Z");
    private static final Instant NOW = START.plus(Duration.ofHours(1));
    private static final ProviderAccount ACCOUNT = new ProviderAccount("synthetic", "local-test");
    private static final ProviderAccount OTHER_ACCOUNT = new ProviderAccount("synthetic-two", "another");
    private static final String FIRST = "KY0000000001";
    private static final String SECOND = "XX0000000002";
    private static final String THIRD = "XX0000000003";
    private static final String BENCHMARK = "IE00BK5BQT80";

    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static Path folder(Path root, String name) throws IOException
    {
        return Files.createDirectories(root.resolve(name));
    }

    private static CompanyProfile profile(String isin, Optional<String> country, Optional<String> currency,
                    Optional<String> sector, Optional<String> industry, Optional<BigDecimal> capitalization,
                    Instant retrieved)
    {
        return new CompanyProfile(isin, country, currency, sector, industry, capitalization, retrieved);
    }

    private static RevenueSplit split(String isin, List<RevenueSplit.Entry> entries, Instant retrieved)
    {
        return RevenueSplit.of(isin, LocalDate.of(2025, 6, 30), entries, retrieved).orElseThrow();
    }

    private void enrichment(Path directory)
    {
        var cache = new CompanyEnrichmentCache(directory, Clock.fixed(NOW, ZoneOffset.UTC));
        cache.configure(new CompositionPersistencePolicy(ACCOUNT, Permission.PERMITTED, Optional.empty()),
                        Optional.empty());
        cache.putRegister(FIRST, Optional.of(new RegisterRecord(FIRST, "SYNTHETICLEI00000001", Optional.of("HK"),
                        Optional.of("KY"), START)));
        cache.putRegister(SECOND, Optional.of(new RegisterRecord(SECOND, "SYNTHETICLEI00000002", Optional.empty(),
                        Optional.empty(), START.plusMillis(500))));
        cache.putRegister(THIRD, Optional.empty());
        var generation = cache.generation(ACCOUNT);
        // text beyond ASCII, a NUL and a character beyond the basic plane: the modified UTF-8 of writeUTF
        cache.putProfile(ACCOUNT, FIRST, Optional.of(profile(FIRST, Optional.of("US"), Optional.of("USD"),
                        Optional.of("Synthetic Straße 😀 \u0000 sector"),
                        Optional.of("Invented industry"), Optional.of(d("12.25")), START)), generation);
        cache.putProfile(ACCOUNT, SECOND, Optional.of(profile(SECOND, Optional.empty(), Optional.empty(),
                        Optional.empty(), Optional.empty(), Optional.empty(), START.plusMillis(500))), generation);
        cache.putProfile(ACCOUNT, THIRD, Optional.empty(), generation);
        cache.putRevenue(ACCOUNT, FIRST,
                        Optional.of(split(FIRST,
                                        List.of(new RevenueSplit.Entry("United States", "country_US", d("54")),
                                                        new RevenueSplit.Entry("Europe", "srt_EuropeMember", d("36"))),
                                        START)),
                        generation);
        cache.putRevenue(ACCOUNT, SECOND,
                        Optional.of(split(SECOND,
                                        List.of(new RevenueSplit.Entry("Germany", "country_DE", d("1")),
                                                        new RevenueSplit.Entry("Asia", "srt_AsiaMember", d("2")),
                                                        new RevenueSplit.Entry("Elsewhere", "x_ElsewhereMember", d("4"))),
                                        START.plusMillis(500))),
                        generation);
        cache.putRevenue(ACCOUNT, THIRD, Optional.empty(), generation);
        // a second account has files of its own
        cache.configure(new CompositionPersistencePolicy(OTHER_ACCOUNT, Permission.PERMITTED,
                        Optional.of(Duration.ofDays(30))), Optional.empty());
        cache.putProfile(OTHER_ACCOUNT, FIRST, Optional.empty(), cache.generation(OTHER_ACCOUNT));
        cache.flush();
    }

    private static void benchmark(Path directory) throws IOException
    {
        var prices = new TreeMap<LocalDate, BigDecimal>();
        prices.put(LocalDate.of(2026, 5, 18), d("100"));
        prices.put(LocalDate.of(2026, 5, 19), d("101.25"));
        prices.put(LocalDate.of(2026, 5, 20), d("99.5"));
        var rates = new TreeMap<LocalDate, BigDecimal>();
        rates.put(LocalDate.of(2026, 5, 18), d("0.9"));
        rates.put(LocalDate.of(2026, 5, 20), d("0.91"));
        new BenchmarkCache(directory).store(new BenchmarkCache.Data(BENCHMARK, "EUR", "USD", prices, rates,
                        LocalDate.of(2026, 5, 1), LocalDate.of(2026, 5, 20), Optional.of("Synthetic World ETF")));
        // no rates and a name that Gson escapes: quote, backslash, control characters and the line separator
        new BenchmarkCache(directory, "gold.json").store(new BenchmarkCache.Data(BENCHMARK, "EUR", "EUR", prices,
                        new TreeMap<>(), LocalDate.of(2026, 5, 1), LocalDate.of(2026, 5, 20),
                        Optional.of("Synthetic <Gold> & \"Bar\" \\ 'x' = é \t\n\u0001  ")));
        // a file of an earlier release has no name
        new BenchmarkCache(directory, "old.json").store(new BenchmarkCache.Data(BENCHMARK, "EUR", "EUR", prices,
                        new TreeMap<>(), LocalDate.of(2026, 5, 1), LocalDate.of(2026, 5, 20)));
    }

    private static void leaders(Path directory, Path empty) throws IOException
    {
        new BenchmarkLeaderCache(directory).store(new BenchmarkLeaderCache.Entry(BENCHMARK,
                        Optional.of(new RiskBudget.Company("Company A", d("0.048"))), LocalDate.of(2026, 7, 20)));
        new BenchmarkLeaderCache(empty)
                        .store(new BenchmarkLeaderCache.Entry(BENCHMARK, Optional.empty(), LocalDate.of(2026, 7, 21)));
    }

    /** The order of the entries is that of this HashMap, as in the job: the map it loaded, with entries put. */
    static HashMap<String, FundCostCache.Entry> costs()
    {
        var day = LocalDate.of(2026, 5, 20);
        var entries = new HashMap<String, FundCostCache.Entry>();
        for (int index = 10; index < 25; index++)
            entries.put("XX00000000" + index, new FundCostCache.Entry(
                            index % 4 == 0 ? Optional.empty()
                                            : Optional.of(index % 10 == 0 ? d("0.0005") : d("0.00" + index)),
                            day.minusDays(index)));
        entries.put(BENCHMARK, new FundCostCache.Entry(Optional.of(d("0.0022")), day));
        entries.put(FIRST, new FundCostCache.Entry(Optional.of(d("0.0000001")), day));
        return entries;
    }

    /** What the Java classes write for the synthetic data, by folder and file name. */
    private TreeMap<String, byte[]> written() throws IOException
    {
        var root = temporary.newFolder().toPath();
        enrichment(folder(root, "enrichment"));
        benchmark(folder(root, "benchmark"));
        leaders(folder(root, "leader"), folder(root, "leader-empty"));
        new FundCostCache(folder(root, "costs")).store(costs());
        var files = new TreeMap<String, byte[]>();
        try (var paths = Files.walk(root))
        {
            for (var path : paths.filter(Files::isRegularFile).toList())
                files.put(root.relativize(path).toString().replace('\\', '/'), Files.readAllBytes(path));
        }
        return files;
    }

    private static boolean binary(String name)
    {
        return name.startsWith("enrichment/");
    }

    @Test
    public void testRecordedCacheEqualsWhatTheClassesWrite() throws IOException
    {
        var actual = written();
        assertEquals(10, actual.size());
        if (Boolean.getBoolean("lens.golden.update"))
        {
            if (Files.isDirectory(RECORDED))
                try (var old = Files.walk(RECORDED))
                {
                    for (var path : old.sorted(java.util.Comparator.reverseOrder()).toList())
                        Files.delete(path);
                }
            for (var file : actual.entrySet())
            {
                var target = RECORDED.resolve(file.getKey() + (binary(file.getKey()) ? ".hex" : ""));
                Files.createDirectories(target.getParent());
                if (binary(file.getKey()))
                    Files.writeString(target, HexFormat.of().formatHex(file.getValue()) + "\n");
                else
                    Files.write(target, file.getValue());
            }
            return;
        }
        if (!Files.isDirectory(RECORDED))
            fail("the recorded cache " + RECORDED + " is missing; run with -Dlens.golden.update=true");
        var recorded = new TreeMap<String, byte[]>();
        try (var paths = Files.walk(RECORDED))
        {
            for (var path : paths.filter(Files::isRegularFile).toList())
            {
                var name = RECORDED.relativize(path).toString().replace('\\', '/');
                if (name.endsWith(".hex"))
                    recorded.put(name.substring(0, name.length() - ".hex".length()),
                                    HexFormat.of().parseHex(Files.readString(path).strip()));
                else
                    recorded.put(name, Files.readAllBytes(path));
            }
        }
        assertEquals(recorded.keySet(), actual.keySet(), "the files of the recorded cache");
        for (var name : actual.keySet())
            assertEquals(HexFormat.of().formatHex(recorded.get(name)), HexFormat.of().formatHex(actual.get(name)),
                            "the bytes of " + name + "; if the change is intended, run with -Dlens.golden.update=true");
    }
}
