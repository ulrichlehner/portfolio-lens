package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.BetSplit.Candidate;
import io.portfoliolens.core.BetSplit.Side;

/** The split of the instruments into core and bets (spec bet-scoreboard: Core and bets, Core setting, Bet groups). */
public class BetSplitTest
{
    private static final String BENCHMARK = "XX0000000002";
    private static final String WORLD = "XX0000000010";
    private static final String EMERGING = "XX0000000028";
    private static final String SMALL = "XX0000000036";
    private static final String SHARE = "XX0000000044";

    private static Candidate fund(String uuid, String isin)
    {
        return new Candidate(uuid, "Fund " + uuid, Optional.of(isin), true);
    }

    private static Candidate share(String uuid, String isin)
    {
        return new Candidate(uuid, "Share " + uuid, Optional.of(isin), false);
    }

    private static Optional<Map<String, BigDecimal>> overlaps(String... pairs)
    {
        var map = new java.util.HashMap<String, BigDecimal>();
        for (int i = 0; i < pairs.length; i += 2)
            map.put(pairs[i], new BigDecimal(pairs[i + 1]));
        return Optional.of(map);
    }

    @Test
    public void testBroadFundIsCore()
    {
        // spec "Broad fund": 85% shared with the benchmark's composition
        var split = BetSplit.of(List.of(fund("w", WORLD)), BetSettings.NONE, Optional.of(BENCHMARK), overlaps(WORLD, "0.85"));
        var assignment = split.byUuid().get("w");
        assertEquals(Side.CORE, assignment.side());
        assertEquals(BetSplit.CORE_KEY, assignment.key());
        assertEquals(Optional.of(new BigDecimal("0.85")), assignment.overlap());
        assertFalse(split.benchmarkMissing());
    }

    @Test
    public void testRegionFundIsABet()
    {
        // spec "Region fund": 11% shared
        var split = BetSplit.of(List.of(fund("e", EMERGING)), BetSettings.NONE, Optional.of(BENCHMARK),
                        overlaps(EMERGING, "0.11"));
        var assignment = split.byUuid().get("e");
        assertEquals(Side.BET, assignment.side());
        assertEquals("Fund e", assignment.label());
        assertFalse(assignment.uncompared());
    }

    @Test
    public void testHalfSharedIsCore()
    {
        // "at least 50%": the limit itself is core, just below it is a bet
        var split = BetSplit.of(List.of(fund("a", WORLD), fund("b", EMERGING)), BetSettings.NONE, Optional.of(BENCHMARK),
                        overlaps(WORLD, "0.5", EMERGING, "0.4999"));
        assertEquals(Side.CORE, split.byUuid().get("a").side());
        assertEquals(Side.BET, split.byUuid().get("b").side());
    }

    @Test
    public void testSingleShareIsABet()
    {
        // spec "Single share"
        var split = BetSplit.of(List.of(share("s", SHARE)), BetSettings.NONE, Optional.of(BENCHMARK), overlaps());
        assertEquals(Side.BET, split.byUuid().get("s").side());
        assertFalse(split.byUuid().get("s").uncompared());
        assertEquals(0, split.uncompared());
    }

    @Test
    public void testFundWithoutCompositionIsABetAndCounted()
    {
        // spec "No composition": the fund is a bet and one fund could not be compared
        var split = BetSplit.of(List.of(fund("w", WORLD), fund("x", SMALL)), BetSettings.NONE, Optional.of(BENCHMARK),
                        overlaps(WORLD, "0.9"));
        assertEquals(Side.BET, split.byUuid().get("x").side());
        assertTrue(split.byUuid().get("x").uncompared());
        assertEquals(1, split.uncompared());
        assertFalse(split.benchmarkMissing());
    }

    @Test
    public void testNoBenchmarkCompositionMakesEveryFundABet()
    {
        // spec "Composition request fails": every fund is a bet, the benchmark's holdings were not available
        var split = BetSplit.of(List.of(fund("w", WORLD), share("s", SHARE)), BetSettings.NONE, Optional.of(BENCHMARK),
                        Optional.empty());
        assertEquals(Side.BET, split.byUuid().get("w").side());
        assertTrue(split.byUuid().get("w").uncompared());
        assertTrue(split.benchmarkMissing());
    }

    @Test
    public void testBenchmarkFundItselfIsCore()
    {
        var split = BetSplit.of(List.of(fund("b", BENCHMARK)), BetSettings.NONE, Optional.of(BENCHMARK), Optional.empty());
        assertEquals(Side.CORE, split.byUuid().get("b").side());
    }

    @Test
    public void testNamedCoreReplacesTheMeasure()
    {
        // spec "Core named": only the named fund is core, the second broad fund is a bet, no composition is used
        var settings = new BetSettings(Optional.of(Set.of(WORLD)), Map.of());
        var split = BetSplit.of(List.of(fund("a", WORLD), fund("b", BENCHMARK)), settings, Optional.of("YY0000000000"),
                        Optional.empty());
        assertEquals(Side.CORE, split.byUuid().get("a").side());
        assertEquals(Side.BET, split.byUuid().get("b").side());
        assertFalse(split.byUuid().get("b").uncompared());
        assertFalse(split.benchmarkMissing());
    }

    @Test
    public void testNamedCoreIgnoresAnIsinNoInstrumentCarries()
    {
        var settings = new BetSettings(Optional.of(Set.of(WORLD, SMALL)), Map.of());
        var split = BetSplit.of(List.of(fund("a", WORLD)), settings, Optional.empty(), Optional.empty());
        assertEquals(1, split.byUuid().size());
        assertEquals(Side.CORE, split.byUuid().get("a").side());
    }

    @Test
    public void testTwoFundsInOneBet()
    {
        // spec "Two funds in one bet": one row for the group, even when a fund's composition would make it core
        var settings = new BetSettings(Optional.empty(), Map.of("Emerging markets", Set.of(EMERGING, WORLD)));
        var split = BetSplit.of(List.of(fund("e", EMERGING), fund("w", WORLD), fund("o", SMALL)), settings,
                        Optional.of(BENCHMARK), overlaps(EMERGING, "0.1", WORLD, "0.9", SMALL, "0.1"));
        assertEquals("g:Emerging markets", split.byUuid().get("e").key());
        assertEquals(split.byUuid().get("e").key(), split.byUuid().get("w").key());
        assertEquals(Side.BET, split.byUuid().get("w").side());
        assertEquals("Emerging markets", split.byUuid().get("w").label());
        assertEquals("i:o", split.byUuid().get("o").key());
    }

    @Test
    public void testInstrumentWithoutIsinIsABet()
    {
        var split = BetSplit.of(List.of(new Candidate("n", "No isin", Optional.empty(), false)), BetSettings.NONE,
                        Optional.of(BENCHMARK), overlaps());
        assertEquals(Side.BET, split.byUuid().get("n").side());
    }
}
