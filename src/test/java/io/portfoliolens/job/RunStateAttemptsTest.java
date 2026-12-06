package io.portfoliolens.job;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import io.portfoliolens.core.CompositionRefreshCoordinator.Attempt;

/** The composition attempts in the run state: written and read again, also from an earlier release. */
public class RunStateAttemptsTest
{
    private static final Instant AT = Instant.parse("2026-07-20T08:00:00Z");

    @TempDir
    Path temp;

    @Test
    public void testAttemptsAreReadAsWritten() throws Exception
    {
        var attempts = List.of(new Attempt(Map.of("ISIN", "XF0000000001"), AT, Instant.MIN, false, true),
                        new Attempt(Map.of("ISIN", "XS0000000002"), AT, Instant.MIN, true, false));
        var state = RunState.empty();
        state.setAttempts(attempts);
        state.write(temp, LensRun.ACCOUNT);
        assertEquals(attempts, RunState.read(temp, LensRun.ACCOUNT).orElseThrow().attempts());
    }

    @Test
    public void testAttemptOfAnEarlierReleaseHasNoComposition() throws Exception
    {
        var state = RunState.empty();
        state.setAttempts(List.of(new Attempt(Map.of("ISIN", "XF0000000001"), AT, Instant.MIN, false, true)));
        state.write(temp, LensRun.ACCOUNT);
        // an earlier release wrote no "composition" field
        var file = temp.resolve(RunState.FILE);
        Files.writeString(file, Files.readString(file).replaceAll(",\\s*\"composition\"\\s*:\\s*true", ""));
        assertEquals(List.of(new Attempt(Map.of("ISIN", "XF0000000001"), AT, Instant.MIN, false, false)),
                        RunState.read(temp, LensRun.ACCOUNT).orElseThrow().attempts());
    }
}
