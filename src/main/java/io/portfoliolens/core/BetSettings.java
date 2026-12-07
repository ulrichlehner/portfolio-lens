package io.portfoliolens.core;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/**
 * The two optional settings of the bet scoreboard (change add-bet-scoreboard): the instruments the user names as the
 * core, and the groups that put instruments into one named bet. Both are given by ISIN and checked when read.
 *
 * @param core
 *            when present, exactly these instruments are core and no composition is requested for the split
 * @param groups
 *            the ISINs of each named bet, in the order of the setting
 */
public record BetSettings(Optional<Set<String>> core, Map<String, Set<String>> groups)
{
    public static final BetSettings NONE = new BetSettings(Optional.empty(), Map.of());

    public BetSettings
    {
        Objects.requireNonNull(core);
        core = core.map(Set::copyOf);
        var copy = new LinkedHashMap<String, Set<String>>();
        groups.forEach((name, isins) -> copy.put(name, Set.copyOf(new LinkedHashSet<>(isins))));
        groups = java.util.Collections.unmodifiableMap(copy);
    }

    /** The name of the bet that groups the ISIN, empty when it stands alone. */
    public Optional<String> groupOf(String isin)
    {
        for (var group : groups.entrySet())
            if (group.getValue().contains(isin))
                return Optional.of(group.getKey());
        return Optional.empty();
    }

    /** The settings as text for the input fingerprint: a changed setting recalculates the page. */
    public String fingerprintPart()
    {
        var out = new StringBuilder("core=");
        core.ifPresent(set -> set.stream().sorted().forEach(isin -> out.append(isin).append(',')));
        out.append(";bets=");
        groups.forEach((name, isins) -> {
            out.append(name).append('=');
            isins.stream().sorted().forEach(isin -> out.append(isin).append('+'));
            out.append(';');
        });
        return out.toString();
    }
}
