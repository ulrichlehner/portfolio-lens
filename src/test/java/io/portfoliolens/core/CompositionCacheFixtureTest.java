package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;

import io.portfoliolens.core.CompositionPersistencePolicy.Permission;
import io.portfoliolens.core.FundComposition.Completeness;
import io.portfoliolens.core.FundComposition.Constituent;
import io.portfoliolens.core.FundComposition.Denominator;
import io.portfoliolens.core.FundComposition.ExposureBasis;
import io.portfoliolens.core.InstrumentEvidence.Assertion;
import io.portfoliolens.core.InstrumentEvidence.AssetType;
import io.portfoliolens.core.InstrumentEvidence.Identifier;
import io.portfoliolens.core.InstrumentEvidence.Provenance;
import io.portfoliolens.testing.TemporaryFolder;

/**
 * The cache directory as the Java store writes it, recorded in {@code src/test/resources/recorded/cache/} on synthetic
 * data (change port-job-to-typescript). Each record is kept as lower case hex text in {@code <name>.hex}, because the
 * privacy test reads every test resource as text. The TypeScript job reads these files and writes the same bytes
 * ({@code job/test/core/composition_cache_compat_test.ts}); the files are public interface. A difference fails this test
 * and names the file. {@code -Dlens.golden.update=true} rewrites the files.
 */
public class CompositionCacheFixtureTest
{
    @RegisterExtension
    public final TemporaryFolder temporary = new TemporaryFolder();

    private static final Path RECORDED = Path.of("src", "test", "resources", "recorded", "cache");
    private static final Instant START = Instant.parse("2026-01-01T12:00:00Z");
    private static final ProviderAccount ACCOUNT = new ProviderAccount("synthetic", "local-test");
    private static final CompositionInstrument FUND = new CompositionInstrument("Synthetic fund",
                    Map.of("synthetic:id", "fund", "isin", "XS0000000001"));
    private static final CompositionInstrument EQUITY = new CompositionInstrument("Synthetic Straße equity",
                    Map.of("synthetic:id", "equity"));
    private static final CompositionInstrument OTHER = new CompositionInstrument("Synthetic other",
                    Map.of("synthetic:id", "other"));

    private static FundComposition composition()
    {
        return new FundComposition(new CompositionProvenance(ACCOUNT, FUND, START, Optional.of(START.minusSeconds(600)),
                        Optional.of(LocalDate.of(2025, 12, 20))), Denominator.TOTAL_FUND_NAV,
                        ExposureBasis.PHYSICAL_HOLDINGS, Completeness.PARTIAL,
                        List.of(new Constituent(EQUITY, Optional.of("0.6")),
                                        new Constituent(OTHER, Optional.of("0.250000000000000001"))));
    }

    private static InstrumentEvidence evidence()
    {
        var provenance = new Provenance(ACCOUNT, "synthetic-evidence", START.plusMillis(500));
        return new InstrumentEvidence(EQUITY.identifiers(),
                        new Assertion<>(new Identifier("synthetic:id", "equity"), provenance),
                        Optional.of(new Assertion<>(AssetType.EQUITY, provenance)),
                        Optional.of(new Assertion<>(new Identifier("company", "synthetic-company"), provenance)));
    }

    /** What the Java store writes for the synthetic data, by file name. */
    private TreeMap<String, byte[]> written() throws IOException
    {
        var directory = temporary.newFolder().toPath();
        var policy = new CompositionPersistencePolicy(ACCOUNT, Permission.PERMITTED, Optional.empty());
        try (var store = new VersionedCompositionStore(directory, Clock.fixed(START, ZoneOffset.UTC)))
        {
            store.configure(policy, Optional.empty());
            var source = composition();
            store.complete(store.beginRefresh(ACCOUNT, FUND),
                            new CompositionResult(CompositionResult.Status.RECEIVED, Optional.of(source),
                                            Optional.empty()));
            store.writeEvidence(ACCOUNT, EQUITY.identifiers(), List.of(evidence()), store.generation(ACCOUNT));
            store.writeEvidence(ACCOUNT, OTHER.identifiers(), List.of(), store.generation(ACCOUNT));
            store.writeNoComposition(ACCOUNT, Map.of("synthetic:id", "stock"), CompositionResult.Status.UNSUPPORTED,
                            store.generation(ACCOUNT));
        }
        var files = new TreeMap<String, byte[]>();
        try (var paths = Files.list(directory))
        {
            for (var path : paths.toList())
                files.put(path.getFileName().toString(), Files.readAllBytes(path));
        }
        return files;
    }

    @Test
    public void testRecordedCacheEqualsWhatTheStoreWrites() throws IOException
    {
        var actual = written();
        assertEquals(4, actual.size());
        if (Boolean.getBoolean("lens.golden.update"))
        {
            Files.createDirectories(RECORDED);
            try (var old = Files.list(RECORDED))
            {
                for (var path : old.toList())
                    Files.delete(path);
            }
            for (var file : actual.entrySet())
                Files.writeString(RECORDED.resolve(file.getKey() + ".hex"),
                                java.util.HexFormat.of().formatHex(file.getValue()) + "\n");
            return;
        }
        if (!Files.isDirectory(RECORDED))
            fail("the recorded cache " + RECORDED + " is missing; run with -Dlens.golden.update=true");
        var recorded = new TreeMap<String, byte[]>();
        try (var paths = Files.list(RECORDED))
        {
            for (var path : paths.toList())
            {
                var name = path.getFileName().toString();
                recorded.put(name.substring(0, name.length() - ".hex".length()),
                                java.util.HexFormat.of().parseHex(Files.readString(path).strip()));
            }
        }
        assertEquals(recorded.keySet(), actual.keySet(), "the files of the recorded cache");
        for (var name : actual.keySet())
            assertEquals(java.util.HexFormat.of().formatHex(recorded.get(name)),
                            java.util.HexFormat.of().formatHex(actual.get(name)), "the bytes of " + name
                                            + "; if the change is intended, run with -Dlens.golden.update=true");
    }
}
