package io.portfoliolens.core;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import io.portfoliolens.core.BenchmarkAccount.Flow;
import io.portfoliolens.core.PerformanceAnalysis.InstrumentResult;
import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.source.PpModel.InstrumentPerformances;
import io.portfoliolens.source.PpModel.Trade;

/**
 * The instruments' cash flows of a period mirrored into one benchmark account (change trade-mirror, design D1, D5):
 * positions held at the opening enter with their value then, each buy adds its amount, each sale and each dividend
 * takes its amount out. An instrument whose flows are not all known is left out of both sides, with a reason. Pure
 * calculation, no I/O.
 */
public final class TradeMirror
{
    private TradeMirror()
    {
    }

    /** Why an instrument is left out of the mirror. */
    public enum Exclusion
    {
        /** PP reported a trade warning, so its trades are incomplete. */
        INCOMPLETE_TRADES,
        /** A trade in the window is a short position. */
        SHORT,
        /** A trade in the window has a direction Lens does not know. */
        UNKNOWN_DIRECTION,
        /** A buy or sale in the window has no value. */
        NO_VALUE,
        /** Lots are carried into the window but PP reports no opening value. */
        NO_OPENING_VALUE,
        /** A day with a flow, or the closing date, has no yardstick price. */
        NO_PRICE
    }

    /** A dividend of an instrument on a day, in the reporting currency, gross as PP reports it. */
    public record Dividend(LocalDate date, BigDecimal amount)
    {
        public Dividend
        {
            Objects.requireNonNull(date);
            Objects.requireNonNull(amount);
        }
    }

    /** An instrument's flows in a window, or why they are not all known. */
    public record Flows(List<Flow> flows, Optional<Exclusion> exclusion)
    {
        public Flows
        {
            flows = List.copyOf(flows);
        }

        static Flows excluded(Exclusion reason)
        {
            return new Flows(List.of(), Optional.of(reason));
        }
    }

    /** A compared instrument with its account. */
    public record Compared(InstrumentResult instrument, BenchmarkAccount.Result account)
    {
    }

    /**
     * The mirror of a period.
     *
     * @param comparedWeight
     *            the weight of the compared instruments, each the larger of its opening and closing value
     * @param totalWeight
     *            the weight of every instrument of the period
     * @param leftOut
     *            the number of instruments left out per reason
     */
    public record Mirror(List<Compared> compared, BigDecimal comparedWeight, BigDecimal totalWeight,
                    Map<Exclusion, Integer> leftOut)
    {
        public Mirror
        {
            compared = List.copyOf(compared);
            leftOut = Map.copyOf(leftOut);
        }

        /** The account of all compared instruments together. */
        public BenchmarkAccount.Result account()
        {
            return compared.stream().map(Compared::account).reduce(BenchmarkAccount.Result.EMPTY,
                            BenchmarkAccount.Result::plus);
        }
    }

    /**
     * @param dividends
     *            the dated dividends per instrument uuid; an instrument without an entry has none
     */
    public static Mirror of(PeriodResult result, Map<String, List<Dividend>> dividends, BenchmarkPrices prices)
    {
        var period = result.period();
        var compared = new ArrayList<Compared>();
        var leftOut = new EnumMap<Exclusion, Integer>(Exclusion.class);
        var comparedWeight = BigDecimal.ZERO;
        var totalWeight = BigDecimal.ZERO;
        for (var instrument : result.instruments())
        {
            var weight = weight(instrument);
            totalWeight = totalWeight.add(weight);
            var flows = flows(period, instrument, dividends.getOrDefault(instrument.uuid(), List.of()));
            if (flows.exclusion().isPresent())
            {
                leftOut.merge(flows.exclusion().get(), 1, Integer::sum);
                continue;
            }
            var account = BenchmarkAccount.of(period.opening(), period.closing(), flows.flows(), prices);
            if (account.isEmpty())
            {
                leftOut.merge(Exclusion.NO_PRICE, 1, Integer::sum);
                continue;
            }
            compared.add(new Compared(instrument, account.get()));
            comparedWeight = comparedWeight.add(weight);
        }
        return new Mirror(compared, comparedWeight, totalWeight, leftOut);
    }

    /**
     * The dividends of one interval per instrument uuid (design D4): a single dividend on the date PP reports for it,
     * several together on the interval's closing date, since PP reports only their sum.
     */
    public static Map<String, Dividend> dividends(InstrumentPerformances income, LocalDate closing)
    {
        var out = new java.util.LinkedHashMap<String, Dividend>();
        for (var item : income.items())
            item.income().filter(i -> i.dividends().signum() != 0).ifPresent(i -> {
                var date = i.dividendCount() == 1 ? i.lastDividend().orElse(closing) : closing;
                out.put(item.uuid(), new Dividend(date, i.dividends()));
            });
        return out;
    }

    /** The larger of the instrument's opening and closing value, which PP reports for every instrument (design D5). */
    static BigDecimal weight(InstrumentResult instrument)
    {
        return instrument.performance().valuation().map(v -> v.openingValue().max(v.closingValue()))
                        .orElse(BigDecimal.ZERO).max(BigDecimal.ZERO);
    }

    /**
     * The instrument's flows in the period (design D1): its opening value on the opening date, each long lot that starts
     * after the opening with its entry value on its start, each lot that ends within the period with its exit value
     * taken out on its end, and its dividends taken out on their dates. PP books an activity on the opening date into
     * the opening balance, so only days after the opening are flows of their own.
     */
    static Flows flows(Period period, InstrumentResult instrument, List<Dividend> dividends)
    {
        if (instrument.incomplete())
            return Flows.excluded(Exclusion.INCOMPLETE_TRADES);
        var opening = period.opening();
        var closing = period.closing();
        var trades = instrument.trades().stream().filter(t -> overlaps(t, opening, closing)).toList();
        var openingValue = instrument.performance().valuation().map(v -> v.openingValue());
        var carried = trades.stream().anyMatch(t -> !t.start().toLocalDate().isAfter(opening));
        if (carried && openingValue.isEmpty())
            return Flows.excluded(Exclusion.NO_OPENING_VALUE);
        var flows = new ArrayList<Flow>();
        openingValue.filter(v -> v.signum() != 0).ifPresent(v -> flows.add(new Flow(opening, v)));
        for (var trade : trades)
        {
            if (trade.isShort())
                return Flows.excluded(Exclusion.SHORT);
            if (!trade.isLong())
                return Flows.excluded(Exclusion.UNKNOWN_DIRECTION);
            var start = trade.start().toLocalDate();
            if (start.isAfter(opening))
            {
                if (trade.entryValue().isEmpty())
                    return Flows.excluded(Exclusion.NO_VALUE);
                flows.add(new Flow(start, trade.entryValue().get()));
            }
            var end = trade.end().map(e -> e.toLocalDate());
            if (end.isPresent() && end.get().isAfter(opening) && !end.get().isAfter(closing))
            {
                if (trade.exitValue().isEmpty())
                    return Flows.excluded(Exclusion.NO_VALUE);
                flows.add(new Flow(end.get(), trade.exitValue().get().negate()));
            }
        }
        for (var dividend : dividends)
            if (dividend.date().isAfter(opening) && !dividend.date().isAfter(closing))
                flows.add(new Flow(dividend.date(), dividend.amount().negate()));
        return new Flows(flows, Optional.empty());
    }

    /** A lot is in the period when it started on or before the closing and did not end on or before the opening. */
    private static boolean overlaps(Trade trade, LocalDate opening, LocalDate closing)
    {
        if (trade.start().toLocalDate().isAfter(closing))
            return false;
        return trade.end().map(e -> e.toLocalDate().isAfter(opening)).orElse(true);
    }
}
