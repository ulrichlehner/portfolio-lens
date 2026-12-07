package io.portfoliolens.core;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

import io.portfoliolens.source.PpModel.InstrumentPerformances;

/**
 * The instruments' returns per short interval, as PP reports them (change add-bet-scoreboard, design D4, D5): for each
 * interval and instrument the value at its opening and closing and PP's time-weighted return before taxes. A group of
 * instruments is linked from these. Pure calculation, no I/O.
 */
public final class InstrumentReturns
{
    /**
     * One instrument in one interval.
     *
     * @param ttwror
     *            PP's time-weighted return of the instrument over the interval
     */
    public record Held(BigDecimal openingValue, BigDecimal closingValue, Optional<BigDecimal> ttwror)
    {
        public Held
        {
            Objects.requireNonNull(openingValue);
            Objects.requireNonNull(closingValue);
            Objects.requireNonNull(ttwror);
        }

        /** Held from the opening to the closing: a value at both ends. */
        boolean throughout()
        {
            return openingValue.signum() > 0 && closingValue.signum() > 0;
        }
    }

    public record Interval(LocalDate opening, LocalDate closing, Map<String, Held> instruments)
    {
        public Interval
        {
            Objects.requireNonNull(opening);
            Objects.requireNonNull(closing);
            instruments = Map.copyOf(instruments);
        }

        /** The interval as PP reports it: the valuation and the time-weighted return of each instrument. */
        public static Interval of(InstrumentPerformances performances)
        {
            var out = new LinkedHashMap<String, Held>();
            for (var item : performances.items())
            {
                var valuation = item.valuation();
                if (valuation.isEmpty())
                    continue;
                out.put(item.uuid(), new Held(valuation.get().openingValue(), valuation.get().closingValue(),
                                item.timeWeighted().flatMap(t -> t.ttwror())));
            }
            return new Interval(performances.openingDate(), performances.closingDate(), out);
        }

        /**
         * The return of a group over the interval: the returns of its instruments held from the opening to the closing,
         * weighted by their value at the opening. Empty when none of them was held throughout or none has a return.
         */
        Optional<Double> groupReturn(Set<String> uuids)
        {
            double weights = 0;
            double sum = 0;
            for (var uuid : uuids)
            {
                var held = instruments.get(uuid);
                if (held == null || !held.throughout() || held.ttwror().isEmpty())
                    continue;
                var weight = held.openingValue().doubleValue();
                weights += weight;
                sum += weight * held.ttwror().get().doubleValue();
            }
            return weights > 0 ? Optional.of(sum / weights) : Optional.empty();
        }
    }

    private final Map<LocalDate, Interval> byOpening = new HashMap<>();

    public InstrumentReturns(List<Interval> intervals)
    {
        for (var interval : intervals)
            byOpening.put(interval.opening(), interval);
    }

    public int size()
    {
        return byOpening.size();
    }

    /**
     * The linked return of a group from one boundary to another over whole intervals; empty when an interval is
     * missing or the group was not held throughout one of them.
     */
    public Optional<Double> groupReturn(Set<String> uuids, LocalDate from, LocalDate to)
    {
        if (!from.isBefore(to))
            return Optional.empty();
        var growth = 1.0;
        var at = from;
        while (at.isBefore(to))
        {
            var interval = byOpening.get(at);
            if (interval == null || interval.closing().isAfter(to))
                return Optional.empty();
            var r = interval.groupReturn(uuids);
            if (r.isEmpty())
                return Optional.empty();
            growth *= 1 + r.get();
            at = interval.closing();
        }
        return Optional.of(growth - 1);
    }
}
