package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.MathContext;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;

import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.source.PpModel.InstrumentPerformance;
import io.portfoliolens.source.PpModel.InstrumentPerformances;
import io.portfoliolens.source.PpModel.Performance;
import io.portfoliolens.source.PpModel.Trade;
import io.portfoliolens.source.PpModel.Trades;

/**
 * Derives, for one period, the money contribution of each instrument, the reconciliation to the portfolio
 * result, the holding windows from the lots, and the contribution per instrument kind. Pure calculation on
 * what PP reported, no I/O. Amounts are in the reporting currency. Nothing here applies a benchmark: the
 * {@link LotWindow}s carry the capital and dates a benchmark step needs.
 */
public final class PerformanceAnalysis
{
    /** An instrument held for fewer days than this within a period is a short holding. */
    public static final int SHORT_HOLDING_DAYS = 30;

    private PerformanceAnalysis()
    {
    }

    /** Why a lot has no window for the benchmark comparison. */
    public enum LotExclusion
    {
        /** A short trade has no entry value. */
        SHORT,
        /** The direction is not one Lens knows. */
        UNKNOWN_DIRECTION,
        /** The lot started inside the period and PP reports no entry value. */
        NO_ENTRY_VALUE,
        /** The lot was carried into the period and the opening value or the shares at the opening are unknown. */
        NO_OPENING_CAPITAL
    }

    /**
     * A lot within a period. The window runs from {@link #start} to {@link #end} (the closing date for a lot
     * that is still open). {@link #capital} is the amount a benchmark would have been invested with at the
     * start: the entry value for a lot that started inside the period, otherwise the lot's share of the
     * instrument's opening value. A lot without capital is excluded, with a reason.
     */
    public record LotWindow(String instrumentUuid, LocalDate start, LocalDate end, boolean startedInPeriod,
                    boolean open, BigDecimal shares, Optional<BigDecimal> capital, Optional<LotExclusion> exclusion)
    {
        public boolean included()
        {
            return capital.isPresent();
        }

        public long days()
        {
            return ChronoUnit.DAYS.between(start, end);
        }
    }

    /** The span from the earliest to the latest lot window of an instrument. */
    public record HoldingWindow(LocalDate start, LocalDate end)
    {
        public long days()
        {
            return ChronoUnit.DAYS.between(start, end);
        }

        public boolean shortHolding()
        {
            return days() < SHORT_HOLDING_DAYS;
        }

        /** Annualized returns are meaningful only from one year on. */
        public boolean atLeastOneYear()
        {
            return !end.isBefore(start.plusYears(1));
        }
    }

    /**
     * @param contribution
     *            realized and unrealized gains plus dividends less fees and taxes
     * @param currencyPart
     *            the realized and unrealized currency components, part of the gains
     * @param annualizedReturn
     *            PP's annualized time-weighted return, only for a holding window of a year or more
     * @param incomplete
     *            PP reported a trade warning for the instrument, so holding window and lots are unreliable
     * @param holdingWindow
     *            empty when the instrument has no included lot, or is incomplete
     * @param lots
     *            all lots open in the period, with exclusions marked
     * @param trades
     *            the instrument's per-lot trades as PP reported them, for the mirror of its cash flows (change
     *            trade-mirror); empty when PP reported a trade warning
     */
    public record InstrumentResult(InstrumentPerformance performance, InstrumentKind kind, BigDecimal contribution,
                    BigDecimal currencyPart, Optional<BigDecimal> annualizedReturn, Optional<HoldingWindow> holdingWindow,
                    boolean shortHolding, boolean incomplete, List<LotWindow> lots, List<Trade> trades)
    {
        public InstrumentResult
        {
            lots = List.copyOf(lots);
            trades = List.copyOf(trades);
        }

        public InstrumentResult(InstrumentPerformance performance, InstrumentKind kind, BigDecimal contribution,
                        BigDecimal currencyPart, Optional<BigDecimal> annualizedReturn,
                        Optional<HoldingWindow> holdingWindow, boolean shortHolding, boolean incomplete,
                        List<LotWindow> lots)
        {
            this(performance, kind, contribution, currencyPart, annualizedReturn, holdingWindow, shortHolding, incomplete,
                            lots, List.of());
        }

        public String uuid()
        {
            return performance.uuid();
        }
    }

    public record KindTotal(InstrumentKind kind, BigDecimal contribution, BigDecimal currencyPart, int instruments)
    {
    }

    /**
     * @param performanceChange
     *            closing value less opening value and net deposits
     * @param cashAndOther
     *            performanceChange less the sum of the instrument contributions
     * @param kinds
     *            one total per kind in the order fund, share, other; with {@code cashAndOther} they add up
     *            to {@code performanceChange}
     */
    public record PeriodResult(Period period, Performance performance, List<InstrumentResult> instruments,
                    BigDecimal performanceChange, BigDecimal cashAndOther, List<KindTotal> kinds)
    {
        public PeriodResult
        {
            instruments = List.copyOf(instruments);
            kinds = List.copyOf(kinds);
        }

        public BigDecimal instrumentContributions()
        {
            return instruments.stream().map(InstrumentResult::contribution).reduce(BigDecimal.ZERO, BigDecimal::add);
        }

        public List<LotWindow> includedLots()
        {
            return instruments.stream().flatMap(i -> i.lots().stream()).filter(LotWindow::included).toList();
        }
    }

    /** The date of the earliest trade start, empty without trades. */
    public static Optional<LocalDate> firstTradeDate(Trades trades)
    {
        return trades.items().stream().map(t -> t.start().toLocalDate()).min(LocalDate::compareTo);
    }

    /**
     * The money contribution of an instrument: realized and unrealized gains plus dividends less fees and
     * taxes. A metric group PP did not send counts as zero.
     */
    public static BigDecimal contribution(InstrumentPerformance item)
    {
        var gains = item.gains().map(g -> g.realizedCapitalGains().add(g.unrealizedCapitalGains()))
                        .orElse(BigDecimal.ZERO);
        var dividends = item.income().map(i -> i.dividends()).orElse(BigDecimal.ZERO);
        var costs = item.expenses().map(e -> e.fees().add(e.taxes())).orElse(BigDecimal.ZERO);
        return gains.add(dividends).subtract(costs);
    }

    /** The currency part of the contribution: the sum of the realized and unrealized currency components. */
    public static BigDecimal currencyPart(InstrumentPerformance item)
    {
        return item.gains().map(g -> g.realizedCurrencyComponent().add(g.unrealizedCurrencyComponent()))
                        .orElse(BigDecimal.ZERO);
    }

    /**
     * @param kindOf
     *            the kind of an instrument by uuid, from the provider classification
     */
    public static PeriodResult analyse(Period period, Performance performance, InstrumentPerformances instruments,
                    Trades trades, Function<String, InstrumentKind> kindOf)
    {
        Objects.requireNonNull(period);
        Objects.requireNonNull(kindOf);
        var warned = new HashSet<String>();
        trades.warnings().forEach(w -> warned.add(w.instrumentUuid()));
        var tradesByInstrument = new HashMap<String, List<Trade>>();
        for (var trade : trades.items())
            tradesByInstrument.computeIfAbsent(trade.instrumentUuid(), k -> new ArrayList<>()).add(trade);

        var results = new ArrayList<InstrumentResult>();
        for (var item : instruments.items())
            results.add(instrument(period, item, tradesByInstrument.getOrDefault(item.uuid(), List.of()),
                            warned.contains(item.uuid()), kindOf.apply(item.uuid())));

        var change = performance.breakdown().performanceChange();
        var sum = results.stream().map(InstrumentResult::contribution).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new PeriodResult(period, performance, results, change, change.subtract(sum), kinds(results));
    }

    private static List<KindTotal> kinds(List<InstrumentResult> results)
    {
        var contribution = new EnumMap<InstrumentKind, BigDecimal>(InstrumentKind.class);
        var currency = new EnumMap<InstrumentKind, BigDecimal>(InstrumentKind.class);
        var count = new EnumMap<InstrumentKind, Integer>(InstrumentKind.class);
        for (var kind : InstrumentKind.values())
        {
            contribution.put(kind, BigDecimal.ZERO);
            currency.put(kind, BigDecimal.ZERO);
            count.put(kind, 0);
        }
        for (var result : results)
        {
            contribution.merge(result.kind(), result.contribution(), BigDecimal::add);
            currency.merge(result.kind(), result.currencyPart(), BigDecimal::add);
            count.merge(result.kind(), 1, Integer::sum);
        }
        var totals = new ArrayList<KindTotal>();
        for (var kind : InstrumentKind.values())
            totals.add(new KindTotal(kind, contribution.get(kind), currency.get(kind), count.get(kind)));
        return totals;
    }

    private static InstrumentResult instrument(Period period, InstrumentPerformance item, List<Trade> trades,
                    boolean warned, InstrumentKind kind)
    {
        var lots = warned ? List.<LotWindow>of() : lots(period, item, trades);
        var included = lots.stream().filter(LotWindow::included).toList();
        var window = warned || included.isEmpty() ? Optional.<HoldingWindow>empty()
                        : Optional.of(new HoldingWindow(
                                        included.stream().map(LotWindow::start).min(LocalDate::compareTo).orElseThrow(),
                                        included.stream().map(LotWindow::end).max(LocalDate::compareTo).orElseThrow()));
        var annualized = item.timeWeighted().flatMap(t -> t.ttwrorAnnualized())
                        .filter(v -> window.map(HoldingWindow::atLeastOneYear).orElse(false));
        return new InstrumentResult(item, kind, contribution(item), currencyPart(item), annualized, window,
                        window.map(HoldingWindow::shortHolding).orElse(false), warned, lots, warned ? List.of() : trades);
    }

    private static List<LotWindow> lots(Period period, InstrumentPerformance item, List<Trade> trades)
    {
        var opening = period.opening();
        var closing = period.closing();
        var open = trades.stream().filter(t -> overlaps(t, opening, closing)).toList();

        // shares held at the opening date: the long lots that were already open then
        var sharesAtOpening = open.stream().filter(t -> t.isLong() && !t.start().toLocalDate().isAfter(opening))
                        .map(Trade::shares).reduce(BigDecimal.ZERO, BigDecimal::add);
        var openingValue = item.valuation().map(v -> v.openingValue());

        var result = new ArrayList<LotWindow>();
        for (var trade : open)
        {
            var start = trade.start().toLocalDate();
            var inside = start.isAfter(opening);
            var end = trade.end().map(e -> e.toLocalDate()).filter(e -> e.isBefore(closing)).orElse(closing);
            var windowStart = inside ? start : opening;
            Optional<BigDecimal> capital = Optional.empty();
            Optional<LotExclusion> exclusion = Optional.empty();
            if (trade.isShort())
                exclusion = Optional.of(LotExclusion.SHORT);
            else if (!trade.isLong())
                exclusion = Optional.of(LotExclusion.UNKNOWN_DIRECTION);
            else if (inside)
            {
                capital = trade.entryValue();
                if (capital.isEmpty())
                    exclusion = Optional.of(LotExclusion.NO_ENTRY_VALUE);
            }
            else if (openingValue.isPresent() && sharesAtOpening.signum() > 0)
            {
                capital = Optional.of(openingValue.orElseThrow().multiply(trade.shares())
                                .divide(sharesAtOpening, MathContext.DECIMAL64));
            }
            else
                exclusion = Optional.of(LotExclusion.NO_OPENING_CAPITAL);
            result.add(new LotWindow(item.uuid(), windowStart, end, inside, trade.end().isEmpty(), trade.shares(),
                            capital, exclusion));
        }
        return result;
    }

    /**
     * A lot is open during the period when it started on or before the closing date and ended after the
     * opening date. A lot that ended on the opening date belongs to the opening balance.
     */
    private static boolean overlaps(Trade trade, LocalDate opening, LocalDate closing)
    {
        if (trade.start().toLocalDate().isAfter(closing))
            return false;
        return trade.end().map(e -> e.toLocalDate().isAfter(opening)).orElse(true);
    }

    /** Lots of the instruments keyed by uuid, for a later benchmark step. */
    public static Map<String, List<LotWindow>> lotsByInstrument(PeriodResult result)
    {
        var map = new HashMap<String, List<LotWindow>>();
        for (var instrument : result.instruments())
            map.put(instrument.uuid(), instrument.lots());
        return map;
    }
}
