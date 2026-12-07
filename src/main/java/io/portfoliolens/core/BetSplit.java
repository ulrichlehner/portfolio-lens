package io.portfoliolens.core;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/**
 * The split of the instruments of a period into the core and the bets (change add-bet-scoreboard, design D1, D2). A
 * fund is core when it shares at least half of its weight with the benchmark's composition; the benchmark fund itself
 * is core; every other instrument is a bet. {@code LENS_CORE} replaces the measure by a list, {@code LENS_BETS} only
 * groups bets. Pure calculation, no I/O.
 */
public final class BetSplit
{
    /** The share of its weight a fund must have in common with the benchmark to be core. */
    public static final BigDecimal CORE_OVERLAP = new BigDecimal("0.5");

    private BetSplit()
    {
    }

    /**
     * An instrument of the period.
     *
     * @param fund
     *            whether the provider classification says it is a fund, so that a missing composition means it could
     *            not be compared
     */
    public record Candidate(String uuid, String name, Optional<String> isin, boolean fund)
    {
        public Candidate
        {
            Objects.requireNonNull(uuid);
            Objects.requireNonNull(name);
            Objects.requireNonNull(isin);
        }
    }

    public enum Side
    {
        CORE, BET
    }

    /**
     * Where an instrument went.
     *
     * @param key
     *            the row it belongs to: the core, a named bet or the instrument itself
     * @param label
     *            the name of that row; empty for the core
     * @param overlap
     *            the share of its weight in common with the benchmark's composition, when measured
     * @param uncompared
     *            a fund that could not be compared with the benchmark's holdings, and so is a bet
     */
    public record Assignment(Side side, String key, String label, Optional<BigDecimal> overlap, boolean uncompared)
    {
    }

    /** The row key of the core. */
    public static final String CORE_KEY = "core";

    /**
     * @param byUuid
     *            the assignment of each instrument by uuid
     * @param benchmarkMissing
     *            the split needed the benchmark's composition and it was not available
     * @param coreNamed
     *            the core is the list of {@code LENS_CORE}, not the measure
     */
    public record Split(Map<String, Assignment> byUuid, boolean benchmarkMissing, boolean coreNamed)
    {
        public Split
        {
            byUuid = Map.copyOf(byUuid);
        }

        public Split(Map<String, Assignment> byUuid, boolean benchmarkMissing)
        {
            this(byUuid, benchmarkMissing, false);
        }

        /** The number of funds that could not be compared with the benchmark's holdings. */
        public long uncompared()
        {
            return byUuid.values().stream().filter(Assignment::uncompared).count();
        }
    }

    /**
     * @param overlaps
     *            the shared weight with the benchmark's composition per held fund by ISIN, as a fraction; empty when
     *            the benchmark's composition is not available. A fund without an entry has no composition. Not used
     *            when the settings name the core.
     */
    public static Split of(java.util.List<Candidate> candidates, BetSettings settings, Optional<String> benchmark,
                    Optional<Map<String, BigDecimal>> overlaps)
    {
        var out = new LinkedHashMap<String, Assignment>();
        for (var c : candidates)
        {
            var group = c.isin().flatMap(settings::groupOf);
            var own = new Assignment(Side.BET, "i:" + c.uuid(), c.name(), Optional.empty(), false);
            if (group.isPresent())
            {
                // a grouped instrument is a bet, whatever its composition says
                out.put(c.uuid(), new Assignment(Side.BET, "g:" + group.get(), group.get(), Optional.empty(), false));
            }
            else if (settings.core().isPresent())
            {
                out.put(c.uuid(), c.isin().filter(settings.core().get()::contains).isPresent()
                                ? new Assignment(Side.CORE, CORE_KEY, "", Optional.empty(), false)
                                : own);
            }
            else if (c.isin().isPresent() && benchmark.filter(c.isin().get()::equals).isPresent())
            {
                out.put(c.uuid(), new Assignment(Side.CORE, CORE_KEY, "", Optional.empty(), false));
            }
            else if (!c.fund())
            {
                out.put(c.uuid(), own);
            }
            else
            {
                var overlap = overlaps.flatMap(map -> c.isin().map(map::get));
                if (overlap.isEmpty())
                    out.put(c.uuid(), new Assignment(Side.BET, own.key(), own.label(), Optional.empty(), true));
                else
                    out.put(c.uuid(), overlap.get().compareTo(CORE_OVERLAP) >= 0
                                    ? new Assignment(Side.CORE, CORE_KEY, "", overlap, false)
                                    : new Assignment(Side.BET, own.key(), own.label(), overlap, false));
            }
        }
        return new Split(out, settings.core().isEmpty() && overlaps.isEmpty(), settings.core().isPresent());
    }

    /**
     * The shared weight of each decomposed fund with the benchmark fund, by ISIN. The benchmark fund is one of the
     * funds of the overlap, held by an extra position that carries {@code benchmarkUuid}; empty when it is not among
     * them, which means its composition was not usable.
     */
    public static Optional<Map<String, BigDecimal>> overlaps(FundOverlap overlap, String benchmarkUuid)
    {
        var funds = overlap.funds();
        int at = -1;
        for (int i = 0; i < funds.size(); i++)
            if (funds.get(i).security().uuid().equals(benchmarkUuid))
                at = i;
        if (at < 0)
            return Optional.empty();
        var out = new LinkedHashMap<String, BigDecimal>();
        for (int i = 0; i < funds.size(); i++)
        {
            // a fund whose companies could not be identified has no overlap to show: it counts as not compared
            if (i == at || overlap.withoutCompanies(funds.get(i).security()))
                continue;
            var isin = funds.get(i).security().identifiers().get(InstrumentEvidence.ISIN);
            if (isin != null)
                out.merge(isin, overlap.pair(at, i).overlap(), BigDecimal::max);
        }
        return Optional.of(out);
    }
}
