package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Configuration sources, secrets and validation (lens-job and composition-provider-settings specs). */
public class LensConfigTest
{
    private static final String TOKEN = "synthetic-pp-token";
    private static final String KEY = "synthetic-provider-key";

    @TempDir
    Path temp;

    private Map<String, String> minimal()
    {
        var env = new HashMap<String, String>();
        env.put(LensConfig.PP_TOKEN, TOKEN);
        env.put(LensConfig.OUTPUT_DIR, temp.resolve("out").toString());
        return env;
    }

    private LensConfig.Result load(Map<String, String> env)
    {
        return LensConfig.load(env, Optional.empty(), temp, true);
    }

    private static String errors(LensConfig.Result result)
    {
        return result.errors().toString();
    }

    @Test
    public void testDefaults()
    {
        var settings = load(minimal()).settings().orElseThrow();
        assertEquals("http://127.0.0.1:5712", settings.ppUrl().toString());
        assertEquals(Optional.of(TOKEN), settings.ppToken());
        assertFalse(settings.localStorageConfirmed());
        assertTrue(settings.registerLookup());
        assertEquals(20000, settings.requestBudget());
        assertEquals(Duration.ofMinutes(2), settings.runTimeout());
        assertEquals(temp.resolve(".cache/portfolio-lens"), settings.cacheDir());
    }

    @Test
    public void testMissingTokenAndOutputAreNamed()
    {
        var result = load(Map.of());
        assertTrue(result.settings().isEmpty());
        assertTrue(errors(result).contains(LensConfig.PP_TOKEN), errors(result));
        assertTrue(errors(result).contains(LensConfig.OUTPUT_DIR), errors(result));
        // check does not need the output directory
        var check = LensConfig.load(Map.of(LensConfig.PP_TOKEN, TOKEN), Optional.empty(), temp, false);
        assertTrue(check.settings().isPresent(), errors(check));
    }

    @Test
    public void testSecretFromFileWithoutTrailingLineBreak() throws IOException
    {
        var file = Files.writeString(temp.resolve("token"), TOKEN + "\n");
        var env = minimal();
        env.remove(LensConfig.PP_TOKEN);
        env.put(LensConfig.PP_TOKEN + LensConfig.FILE_SUFFIX, file.toString());
        assertEquals(Optional.of(TOKEN), load(env).settings().orElseThrow().ppToken());
    }

    @Test
    public void testSecretBothDirectAndFileIsAnError() throws IOException
    {
        var file = Files.writeString(temp.resolve("token"), TOKEN);
        var env = minimal();
        env.put(LensConfig.PP_TOKEN + LensConfig.FILE_SUFFIX, file.toString());
        var result = load(env);
        assertTrue(result.settings().isEmpty());
        assertTrue(errors(result).contains(LensConfig.PP_TOKEN + LensConfig.FILE_SUFFIX), errors(result));
        assertFalse(errors(result).contains(TOKEN));
    }

    @Test
    public void testUnreadableSecretFileIsNamed()
    {
        var env = minimal();
        env.put(LensConfig.EULERPOOL_API_KEY + LensConfig.FILE_SUFFIX, temp.resolve("missing").toString());
        var result = load(env);
        assertTrue(errors(result).contains(LensConfig.EULERPOOL_API_KEY + LensConfig.FILE_SUFFIX), errors(result));
    }

    @Test
    public void testInvalidKeyNamesSettingButNotTheKey()
    {
        var env = minimal();
        env.put(LensConfig.EULERPOOL_API_KEY, "synthetic key\nwith-break");
        var result = load(env);
        assertTrue(result.settings().isEmpty());
        assertTrue(errors(result).contains(LensConfig.EULERPOOL_API_KEY), errors(result));
        assertFalse(errors(result).contains("synthetic key"), errors(result));
    }

    @Test
    public void testEnvironmentWinsOverPropertiesFile() throws IOException
    {
        var file = Files.writeString(temp.resolve("lens.properties"),
                        LensConfig.PP_FILE + "=from-file\n" + LensConfig.REQUEST_BUDGET + "=500\n");
        var env = minimal();
        env.put(LensConfig.PP_FILE, "from-env");
        var settings = LensConfig.load(env, Optional.of(file), temp, true).settings().orElseThrow();
        assertEquals(Optional.of("from-env"), settings.ppFile());
        assertEquals(500, settings.requestBudget());
    }

    @Test
    public void testNonLoopbackUrlIsAConfigurationError()
    {
        var env = minimal();
        env.put(LensConfig.PP_URL, "http://pp.example.com:5712");
        assertTrue(errors(load(env)).contains(LensConfig.PP_URL));
    }

    @Test
    public void testConfirmationAcceptsOnlyTrueAndFalse()
    {
        for (var value : new String[] { "yes", "TRUE ", "1", "True" })
        {
            var env = minimal();
            env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, value);
            var result = load(env);
            assertTrue(result.settings().isEmpty(), value);
            assertTrue(errors(result).contains(LensConfig.LOCAL_STORAGE_CONFIRMED + ": must be true or false"),
                            errors(result));
        }
        var env = minimal();
        env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
        assertTrue(load(env).settings().orElseThrow().localStorageConfirmed());
    }

    @Test
    public void testUnconfirmedKeyState()
    {
        var env = minimal();
        env.put(LensConfig.EULERPOOL_API_KEY, KEY);
        var settings = load(env).settings().orElseThrow();
        assertTrue(settings.unconfirmedKey());
        assertFalse(settings.providerEnabled());
        assertFalse(settings.toString().contains(KEY));
        env.put(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
        settings = load(env).settings().orElseThrow();
        assertFalse(settings.unconfirmedKey());
        assertTrue(settings.providerEnabled());
    }

    @Test
    public void testInvalidNumbersAndDurations()
    {
        var env = minimal();
        env.put(LensConfig.REQUEST_BUDGET, "-5");
        env.put(LensConfig.RUN_TIMEOUT, "two minutes");
        env.put(LensConfig.REPORTING_CURRENCY, "euro");
        var text = errors(load(env));
        assertTrue(text.contains(LensConfig.REQUEST_BUDGET), text);
        assertTrue(text.contains(LensConfig.RUN_TIMEOUT), text);
        assertTrue(text.contains(LensConfig.REPORTING_CURRENCY), text);
    }

    @Test
    public void testBenchmarkUnsetValidAndMalformed()
    {
        // without the setting the default applies
        var unset = load(minimal()).settings().orElseThrow();
        assertEquals(Optional.of(LensConfig.DEFAULT_BENCHMARK), unset.benchmark());
        assertTrue(unset.defaultBenchmark());

        // "none" in any letter case turns the benchmark off
        for (var off : java.util.List.of("none", " NONE ", "None"))
        {
            var env = minimal();
            env.put(LensConfig.BENCHMARK, off);
            var settings = load(env).settings().orElseThrow();
            assertEquals(Optional.empty(), settings.benchmark(), off);
            assertFalse(settings.defaultBenchmark());
        }

        var env = minimal();
        env.put(LensConfig.BENCHMARK, " IE00BK5BQT80 ");
        var settings = load(env).settings().orElseThrow();
        assertEquals(Optional.of("IE00BK5BQT80"), settings.benchmark());
        env.put(LensConfig.BENCHMARK, "IE00B4L5Y983");
        assertFalse(load(env).settings().orElseThrow().defaultBenchmark());

        env.put(LensConfig.BENCHMARK, "ACWI");
        var malformed = load(env);
        assertTrue(malformed.settings().isEmpty());
        assertTrue(errors(malformed).contains(LensConfig.BENCHMARK), errors(malformed));

        env.put(LensConfig.BENCHMARK, "IE00BK5BQT8" + "1");
        assertTrue(errors(load(env)).contains(LensConfig.BENCHMARK));
    }

    @Test
    public void testBenchmarkChangesTheFingerprintPart()
    {
        var env = minimal();
        env.put(LensConfig.BENCHMARK, LensConfig.NO_BENCHMARK);
        var without = load(env).settings().orElseThrow().fingerprintPart();
        env.put(LensConfig.BENCHMARK, "IE00BK5BQT80");
        var with = load(env).settings().orElseThrow().fingerprintPart();
        env.put(LensConfig.BENCHMARK, "IE00B4L5Y983");
        var other = load(env).settings().orElseThrow().fingerprintPart();
        assertFalse(without.equals(with));
        assertFalse(with.equals(other));
    }

    @Test
    public void testTaxRateSetting()
    {
        // spec "Tax rate setting": a percentage with a decimal point; absent means inferred
        assertEquals(Optional.empty(), load(minimal()).settings().orElseThrow().taxRate());
        var env = new java.util.HashMap<>(minimal());
        env.put(LensConfig.TAX_RATE, "26.375");
        assertEquals(0, new java.math.BigDecimal("0.26375").compareTo(load(env).settings().orElseThrow().taxRate().orElseThrow()));
        for (var bad : List.of("26,4", "-1", "101", "abc"))
        {
            env.put(LensConfig.TAX_RATE, bad);
            var result = load(env);
            assertTrue(result.settings().isEmpty(), bad);
            assertTrue(errors(result).contains(LensConfig.TAX_RATE), errors(result));
        }
    }

    @Test
    public void testRiskLimits()
    {
        // change risk-budget: optional percentages above 0 and at most 100, no defaults
        assertEquals(io.portfoliolens.core.RiskBudget.Limits.NONE, load(minimal()).settings().orElseThrow().limits());
        var env = new java.util.HashMap<>(minimal());
        env.put(LensConfig.LIMIT_DRAWDOWN, "25");
        env.put(LensConfig.LIMIT_TRACKING_ERROR, " 5.5 ");
        env.put(LensConfig.LIMIT_COMPANY, "100");
        var limits = load(env).settings().orElseThrow().limits();
        assertEquals(0, new java.math.BigDecimal("0.25").compareTo(limits.drawdown().orElseThrow()));
        assertEquals(0, new java.math.BigDecimal("0.055").compareTo(limits.trackingError().orElseThrow()));
        assertEquals(0, java.math.BigDecimal.ONE.compareTo(limits.company().orElseThrow()));
        // spec "Invalid limit" and "Limit with a comma"
        for (var setting : List.of(LensConfig.LIMIT_DRAWDOWN, LensConfig.LIMIT_TRACKING_ERROR, LensConfig.LIMIT_COMPANY))
            for (var bad : List.of("0", "7,5", "-1", "100.1", "abc"))
            {
                var wrong = new java.util.HashMap<>(env);
                wrong.put(setting, bad);
                var result = load(wrong);
                assertTrue(result.settings().isEmpty(), setting + " " + bad);
                assertTrue(errors(result).contains(setting), errors(result));
            }
    }

    @Test
    public void testGoldUnsetValidAndMalformed()
    {
        // change lead-chart-and-gold, D2: Xetra-Gold by default, "none" turns it off, an ISIN replaces it
        assertEquals(Optional.of(LensConfig.DEFAULT_GOLD), load(minimal()).settings().orElseThrow().gold());
        var env = minimal();
        env.put(LensConfig.GOLD, " None ");
        assertEquals(Optional.empty(), load(env).settings().orElseThrow().gold());
        env.put(LensConfig.GOLD, "IE00B579F325");
        assertEquals(Optional.of("IE00B579F325"), load(env).settings().orElseThrow().gold());
        env.put(LensConfig.GOLD, "GOLD");
        var malformed = load(env);
        assertTrue(malformed.settings().isEmpty());
        assertTrue(errors(malformed).contains(LensConfig.GOLD), errors(malformed));
    }
}
