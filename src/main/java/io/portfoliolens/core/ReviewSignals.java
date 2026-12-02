package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.MathContext;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

import io.portfoliolens.core.BenchmarkComparison.PeriodBenchmark;
import io.portfoliolens.core.InstrumentEvidence.Identifier;
import io.portfoliolens.core.LookThroughContribution.Category;
import io.portfoliolens.core.PerformanceAnalysis.InstrumentResult;
import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;
import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.source.PpModel.InstrumentTimeWeighted;
import io.portfoliolens.source.PpModel.Trade;
import io.portfoliolens.source.PpModel.Trades;

/**
 * Evaluates the review signals: fixed rules over results the run already holds (performance, benchmark,
 * fund overlap, look-through, securities valuation, trades). Pure calculation, no I/O and no requests. A
 * signal states measurements and the rule; it recommends nothing. Returns and shares are fractions (0.05 is
 * 5 %); money is in the reporting currency. The kinds and thresholds are in {@link SignalKind}.
 */
public final class ReviewSignals
{
    private static final MathContext MC = MathContext.DECIMAL64;
    private static final List<Kind> COMPARED_PERIODS = List.of(Kind.ONE_YEAR, Kind.THREE_YEARS,
                    Kind.SINCE_FIRST_TRADE);
    private static final int TOP_FUNDS = 3;

    private ReviewSignals()
    {
    }

    /** Why a signal kind was not evaluated. */
    public enum NotEvaluated
    {
        NO_BENCHMARK, FEWER_THAN_TWO_DECOMPOSED_FUNDS, NO_LOOK_THROUGH, NO_TRADES,
        /** The periods the kind needs are not available (the history is too short). */
        NO_PERIOD,
        /** The securities value is incomplete or zero, so no share can be calculated. */
        NO_SECURITIES_VALUE
    }

    /** Why subjects were left out of the evaluation. Counts are distinct subjects. */
    public enum LeftOut
    {
        /** Instruments held fewer than 30 days in an evaluated period. */
        SHORT_HOLDING,
        /** Open lots held fewer than 30 days. */
        RECENT_LOT,
        /** Instruments first bought fewer than 30 days before the valuation date, for small-position. */
        RECENT_PURCHASE,
        /** Instruments with trade warnings from PP. */
        INCOMPLETE_LOT_DATA,
        /** Short positions, for lot-at-loss. */
        SHORT_POSITION
    }

    /** The measured quantity of a {@link Measure}. */
    public enum Metric
    {
        /** Instrument return less benchmark return over a window, per period. */
        EXCESS_RETURN,
        /** The instrument's time-weighted return over a period. */
        RETURN,
        /** The portfolio's time-weighted return over a period. */
        PORTFOLIO_RETURN,
        BENCHMARK_RETURN,
        /** Positive fraction. */
        MAX_DRAWDOWN, BENCHMARK_MAX_DRAWDOWN,
        /** Overlap of two funds, a fraction. */
        OVERLAP, SHARED_COMPANIES,
        /** Share of the look-through total held directly. */
        DIRECT_SHARE,
        /** Share of the look-through total held through funds. */
        FUND_SHARE,
        /** One contributing fund (label is its name), as a share of the look-through total. */
        FUND_CONTRIBUTION,
        /** Companies' share of the look-through total. */
        LOOK_THROUGH_COVERAGE,
        /** Share of the securities value. */
        VALUE_SHARE,
        /** Return of a lot since its purchase. */
        LOT_RETURN, ENTRY_VALUE, CURRENT_VALUE,
        /** Gross result before fees and taxes. */
        GROSS_RESULT, COSTS, COSTS_SHARE
    }

    /** A date range a measure refers to. */
    public record Window(LocalDate start, LocalDate end)
    {
    }

    /**
     * @param period
     *            the period the measure belongs to, when it has one
     * @param window
     *            the window it was measured over, when it has one
     * @param label
     *            a name, for the contributing funds
     */
    public record Measure(Metric metric, BigDecimal value, Optional<Kind> period, Optional<Window> window,
                    Optional<String> label)
    {
        static Measure of(Metric metric, BigDecimal value)
        {
            return new Measure(metric, value, Optional.empty(), Optional.empty(), Optional.empty());
        }

        static Measure of(Metric metric, BigDecimal value, Kind period, Window window)
        {
            return new Measure(metric, value, Optional.of(period), Optional.of(window), Optional.empty());
        }
    }

    /** What a signal is about, with the identifiers the page already uses. */
    public sealed interface Subject
    {
        /** A stable, readable key, unique within a kind. */
        String key();
    }

    public record InstrumentSubject(String uuid, String name) implements Subject
    {
        @Override
        public String key()
        {
            return uuid;
        }
    }

    /** The funds are ordered as in {@link FundOverlap#funds()}. */
    public record FundPairSubject(String firstUuid, String firstName, String secondUuid, String secondName)
                    implements Subject
    {
        public boolean involves(String uuid)
        {
            return firstUuid.equals(uuid) || secondUuid.equals(uuid);
        }

        @Override
        public String key()
        {
            return firstUuid + "+" + secondUuid;
        }
    }

    public record CompanySubject(Identifier identity, String label) implements Subject
    {
        @Override
        public String key()
        {
            return identity.namespace() + ":" + identity.value();
        }
    }

    /** An open lot of an instrument, identified by its purchase date and share count. */
    public record LotSubject(String instrumentUuid, String instrumentName, LocalDate start, BigDecimal shares)
                    implements Subject
    {
        @Override
        public String key()
        {
            return instrumentUuid + "@" + start + "@" + shares.stripTrailingZeros().toPlainString();
        }
    }

    /**
     * @param threshold
     *            the threshold of the kind, as in {@link SignalKind#threshold()}
     * @param ordering
     *            the subject's value on the valuation date (for a fund pair the larger of the two); signals
     *            of a kind are listed by it, descending
     */
    public record Signal(SignalKind kind, Subject subject, List<Measure> measures, BigDecimal threshold,
                    BigDecimal ordering)
    {
        public Signal
        {
            measures = List.copyOf(measures);
        }

        /** An id for the page: letters, digits and hyphens only, unique among the signals of a result. */
        public String anchor()
        {
            return (kind.id() + "-" + subject.key()).replaceAll("[^A-Za-z0-9_-]", "-");
        }
    }

    /**
     * The result of one kind: evaluated with its signals, or not evaluated with the reason.
     */
    public record KindResult(SignalKind kind, Optional<NotEvaluated> reason, List<Signal> signals)
    {
        public KindResult
        {
            signals = List.copyOf(signals);
        }

        public boolean evaluated()
        {
            return reason.isEmpty();
        }

        /** The number of signals that fired. */
        public int count()
        {
            return signals.size();
        }
    }

    /**
     * @param periods
     *            the available periods; the instrument and portfolio results of each
     * @param benchmark
     *            empty without a benchmark
     * @param securities
     *            empty without a valuation
     * @param lookThrough
     *            empty without a look-through
     * @param overlap
     *            empty without decomposed funds
     */
    public record Input(List<PeriodResult> periods, Optional<BenchmarkInput> benchmark, Trades trades,
                    Optional<SecuritiesValuation> securities, Optional<LookThroughResult> lookThrough,
                    Optional<FundOverlap> overlap)
    {
        public Input
        {
            periods = List.copyOf(periods);
            Objects.requireNonNull(benchmark);
            Objects.requireNonNull(trades);
            Objects.requireNonNull(securities);
            Objects.requireNonNull(lookThrough);
            Objects.requireNonNull(overlap);
        }
    }

    /** The benchmark prices and the comparison per period. */
    public record BenchmarkInput(BenchmarkPrices prices, List<PeriodBenchmark> periods)
    {
        public BenchmarkInput
        {
            periods = List.copyOf(periods);
        }
    }

    /**
     * @param kinds
     *            one result per kind, in the order of {@link SignalKind}
     * @param leftOut
     *            the number of subjects left out per reason; every reason is present
     */
    public record Result(List<KindResult> kinds, Map<LeftOut, Integer> leftOut)
    {
        public Result
        {
            kinds = List.copyOf(kinds);
            leftOut = Map.copyOf(leftOut);
        }

        public KindResult kind(SignalKind kind)
        {
            return kinds.get(kind.ordinal());
        }

        /** All signals, grouped by kind in the order of the kinds. */
        public List<Signal> signals()
        {
            return kinds.stream().flatMap(k -> k.signals().stream()).toList();
        }

        /** The signals about an instrument (not about its lots), for the instrument table. */
        public List<Signal> signalsOfInstrument(String uuid)
        {
            return signals().stream()
                            .filter(s -> s.subject() instanceof InstrumentSubject i && i.uuid().equals(uuid)).toList();
        }

        /** The fund-duplication signals that name the fund, for the Funds table. */
        public List<Signal> signalsOfFund(String uuid)
        {
            return signals().stream()
                            .filter(s -> s.subject() instanceof FundPairSubject p && p.involves(uuid)).toList();
        }

        /** The signals about one open lot, for the open lot table. */
        public List<Signal> signalsOfLot(String instrumentUuid, LocalDate start, BigDecimal shares)
        {
            return signals().stream().filter(s -> s.subject() instanceof LotSubject l
                            && l.instrumentUuid().equals(instrumentUuid) && l.start().equals(start)
                            && l.shares().compareTo(shares) == 0).toList();
        }

        /** The number of signals per kind, for the status file. */
        public int count(SignalKind kind)
        {
            return kind(kind).count();
        }
    }

    public static Result evaluate(Input input)
    {
        var ctx = new Context(input);
        var kinds = new ArrayList<KindResult>();
        for (var kind : SignalKind.values())
            kinds.add(ctx.run(kind));
        return new Result(kinds, ctx.leftOut());
    }

    // ------------------------------------------------------------------------------------------------

    private static final class Context
    {
        private final Input input;
        private final LocalDate valuationDate;
        private final Map<Kind, PeriodResult> periods = new EnumMap<>(Kind.class);
        private final Map<String, BigDecimal> values = new HashMap<>();
        private final Set<String> shortHoldings = new HashSet<>();
        private final Set<String> incomplete = new HashSet<>();
        private final Set<String> recentLots = new HashSet<>();
        private final Set<String> shortPositions = new HashSet<>();
        private final Set<String> recentPurchases = new HashSet<>();

        Context(Input input)
        {
            this.input = input;
            this.valuationDate = input.trades().valuationDate();
            for (var result : input.periods())
            {
                if (!result.period().available())
                    continue;
                periods.putIfAbsent(result.period().kind(), result);
                for (var instrument : result.instruments())
                {
                    instrument.performance().valuation()
                                    .ifPresent(v -> values.putIfAbsent(instrument.uuid(), v.closingValue()));
                    if (instrument.incomplete())
                        incomplete.add(instrument.uuid());
                }
            }
            input.trades().warnings().forEach(w -> incomplete.add(w.instrumentUuid()));
        }

        Map<LeftOut, Integer> leftOut()
        {
            var map = new EnumMap<LeftOut, Integer>(LeftOut.class);
            map.put(LeftOut.SHORT_HOLDING, shortHoldings.size());
            map.put(LeftOut.RECENT_LOT, recentLots.size());
            map.put(LeftOut.RECENT_PURCHASE, recentPurchases.size());
            map.put(LeftOut.INCOMPLETE_LOT_DATA, incomplete.size());
            map.put(LeftOut.SHORT_POSITION, shortPositions.size());
            return map;
        }

        KindResult run(SignalKind kind)
        {
            var missing = missingInput(kind);
            if (missing.isPresent())
                return new KindResult(kind, missing, List.of());
            var signals = switch (kind)
            {
                case BEHIND_BENCHMARK -> behindBenchmark();
                case BEHIND_PORTFOLIO -> behindPortfolio();
                case RETURN_FOR_RISK -> returnForRisk();
                case FUND_DUPLICATION -> fundDuplication();
                case HELD_VIA_FUNDS -> heldViaFunds();
                case SMALL_POSITION -> smallPosition();
                case LOT_AT_LOSS -> lotAtLoss();
                case COSTS_VS_RESULT -> costsVsResult();
            };
            var sorted = new ArrayList<>(signals);
            sorted.sort(Comparator.comparing(Signal::ordering).reversed());
            return new KindResult(kind, Optional.empty(), sorted);
        }

        private Optional<NotEvaluated> missingInput(SignalKind kind)
        {
            boolean noTrades = input.trades().items().isEmpty();
            switch (kind)
            {
                case BEHIND_BENCHMARK, RETURN_FOR_RISK:
                    if (noTrades)
                        return Optional.of(NotEvaluated.NO_TRADES);
                    if (input.benchmark().isEmpty())
                        return Optional.of(NotEvaluated.NO_BENCHMARK);
                    if (kind == SignalKind.RETURN_FOR_RISK && longPeriods().isEmpty())
                        return Optional.of(NotEvaluated.NO_PERIOD);
                    return periods.isEmpty() ? Optional.of(NotEvaluated.NO_PERIOD) : Optional.empty();
                case BEHIND_PORTFOLIO:
                    if (noTrades)
                        return Optional.of(NotEvaluated.NO_TRADES);
                    return periods.isEmpty() ? Optional.of(NotEvaluated.NO_PERIOD) : Optional.empty();
                case COSTS_VS_RESULT:
                    if (noTrades)
                        return Optional.of(NotEvaluated.NO_TRADES);
                    return periods.containsKey(Kind.ONE_YEAR) ? Optional.empty()
                                    : Optional.of(NotEvaluated.NO_PERIOD);
                case LOT_AT_LOSS:
                    return noTrades ? Optional.of(NotEvaluated.NO_TRADES) : Optional.empty();
                case FUND_DUPLICATION:
                    return input.overlap().filter(o -> o.funds().size() >= 2).isPresent() ? Optional.empty()
                                    : Optional.of(NotEvaluated.FEWER_THAN_TWO_DECOMPOSED_FUNDS);
                case HELD_VIA_FUNDS:
                    return input.lookThrough().filter(l -> l.total().signum() > 0).isPresent() ? Optional.empty()
                                    : Optional.of(NotEvaluated.NO_LOOK_THROUGH);
                case SMALL_POSITION:
                    return input.securities().flatMap(SecuritiesValuation::denominator).isPresent()
                                    ? Optional.empty()
                                    : Optional.of(NotEvaluated.NO_SECURITIES_VALUE);
                default:
                    return Optional.empty();
            }
        }

        private BigDecimal valueOf(String uuid)
        {
            return values.getOrDefault(uuid, BigDecimal.ZERO);
        }

        /** The compared periods that are available, in the order 1 year, 3 years, since the first trade. */
        private List<PeriodResult> comparedPeriods()
        {
            return COMPARED_PERIODS.stream().map(periods::get).filter(Objects::nonNull).toList();
        }

        /** Periods of at least one year, the longest first. */
        private List<PeriodResult> longPeriods()
        {
            return comparedPeriods().stream()
                            .filter(p -> !p.period().closing().isBefore(p.period().opening().plusYears(1)))
                            .sorted(Comparator.comparing((PeriodResult p) -> p.period().opening())).toList();
        }

        /** Whether the instrument counts for a performance kind in a period; records the exclusion otherwise. */
        private boolean eligible(InstrumentResult instrument)
        {
            if (instrument.incomplete())
                return false;
            if (instrument.shortHolding())
            {
                shortHoldings.add(instrument.uuid());
                return false;
            }
            return true;
        }

        private static boolean fullPeriod(InstrumentResult instrument, PeriodResult period)
        {
            return instrument.holdingWindow().filter(w -> !w.start().isAfter(
                            period.period().opening().plusDays(SignalKind.FULL_PERIOD_TOLERANCE_DAYS))
                            && !w.end().isBefore(period.period().closing())).isPresent();
        }

        private static Optional<BigDecimal> ttwror(InstrumentResult instrument)
        {
            return instrument.performance().timeWeighted().flatMap(InstrumentTimeWeighted::ttwror);
        }

        private InstrumentSubject subject(InstrumentResult instrument)
        {
            return new InstrumentSubject(instrument.uuid(), instrument.performance().name());
        }

        private List<String> instrumentOrder()
        {
            var order = new LinkedHashMap<String, Boolean>();
            for (var result : periods.values())
                for (var instrument : result.instruments())
                    order.put(instrument.uuid(), true);
            return List.copyOf(order.keySet());
        }

        private static Optional<InstrumentResult> find(PeriodResult period, String uuid)
        {
            return period.instruments().stream().filter(i -> i.uuid().equals(uuid)).findFirst();
        }

        // --- behind-benchmark ---

        private List<Signal> behindBenchmark()
        {
            var comparison = new EnumMap<Kind, PeriodBenchmark>(Kind.class);
            input.benchmark().orElseThrow().periods().forEach(p -> comparison.put(p.period().kind(), p));
            var signals = new ArrayList<Signal>();
            for (var uuid : instrumentOrder())
            {
                var seen = new HashSet<Window>();
                var behind = new ArrayList<Measure>();
                InstrumentResult any = null;
                for (var period : comparedPeriods())
                {
                    var instrument = find(period, uuid);
                    if (instrument.isEmpty() || !eligible(instrument.get()))
                        continue;
                    any = instrument.get();
                    var window = instrument.get().holdingWindow().map(w -> new Window(w.start(), w.end()));
                    var excess = Optional.ofNullable(comparison.get(period.period().kind()))
                                    .flatMap(p -> p.instruments().stream().filter(i -> i.uuid().equals(uuid))
                                                    .findFirst())
                                    .flatMap(i -> i.excessReturn());
                    if (window.isEmpty() || excess.isEmpty() || !seen.add(window.get()))
                        continue;
                    if (excess.get().signum() < 0)
                        behind.add(Measure.of(Metric.EXCESS_RETURN, excess.get(), period.period().kind(),
                                        window.get()));
                }
                if (any != null && behind.size() >= SignalKind.BEHIND_BENCHMARK.threshold().intValue())
                    signals.add(new Signal(SignalKind.BEHIND_BENCHMARK, subject(any), behind,
                                    SignalKind.BEHIND_BENCHMARK.threshold(), valueOf(uuid)));
            }
            return signals;
        }

        // --- behind-portfolio ---

        private List<Signal> behindPortfolio()
        {
            // both sides before taxes (change instrument-return-basis): PP's instrument return is without taxes, the
            // portfolio's return gets its taxes added back, from the monthly intervals when there is a benchmark
            var comparison = new EnumMap<Kind, PeriodBenchmark>(Kind.class);
            input.benchmark().ifPresent(b -> b.periods().forEach(p -> comparison.put(p.period().kind(), p)));
            var signals = new ArrayList<Signal>();
            for (var uuid : instrumentOrder())
            {
                var measures = new ArrayList<Measure>();
                InstrumentResult any = null;
                for (var period : comparedPeriods())
                {
                    var instrument = find(period, uuid);
                    if (instrument.isEmpty() || !eligible(instrument.get()))
                        continue;
                    if (!fullPeriod(instrument.get(), period))
                        continue;
                    any = instrument.get();
                    var own = ttwror(instrument.get());
                    var portfolio = Optional.ofNullable(comparison.get(period.period().kind()))
                                    .flatMap(PeriodBenchmark::portfolioBeforeTax)
                                    .or(() -> BenchmarkComparison.periodBeforeTax(period.performance()));
                    if (own.isEmpty() || portfolio.isEmpty() || own.get().compareTo(portfolio.get()) >= 0)
                        continue;
                    var window = new Window(period.period().opening(), period.period().closing());
                    var kind = period.period().kind();
                    measures.add(Measure.of(Metric.RETURN, own.get(), kind, window));
                    measures.add(Measure.of(Metric.PORTFOLIO_RETURN, portfolio.get(), kind, window));
                }
                if (any != null && measures.size() / 2 >= SignalKind.BEHIND_PORTFOLIO.threshold().intValue())
                    signals.add(new Signal(SignalKind.BEHIND_PORTFOLIO, subject(any), measures,
                                    SignalKind.BEHIND_PORTFOLIO.threshold(), valueOf(uuid)));
            }
            return signals;
        }

        // --- return-for-risk ---

        private List<Signal> returnForRisk()
        {
            var prices = input.benchmark().orElseThrow().prices();
            var signals = new ArrayList<Signal>();
            for (var uuid : instrumentOrder())
            {
                for (var period : longPeriods())
                {
                    var instrument = find(period, uuid);
                    if (instrument.isEmpty() || !eligible(instrument.get()) || !fullPeriod(instrument.get(), period))
                        continue;
                    // the longest period with a full holding decides
                    var open = period.period().opening();
                    var close = period.period().closing();
                    var own = ttwror(instrument.get());
                    var drawdown = instrument.get().performance().risk().flatMap(r -> r.maxDrawdown());
                    var benchReturn = prices.returnBetween(open, close);
                    var benchDrawdown = prices.maxDrawdown(open, close);
                    if (own.isPresent() && drawdown.isPresent() && benchReturn.isPresent()
                                    && benchDrawdown.isPresent() && own.get().compareTo(benchReturn.get()) < 0
                                    && drawdown.get().compareTo(benchDrawdown.get()) > 0)
                    {
                        var kind = period.period().kind();
                        var window = new Window(open, close);
                        signals.add(new Signal(SignalKind.RETURN_FOR_RISK, subject(instrument.get()),
                                        List.of(Measure.of(Metric.RETURN, own.get(), kind, window),
                                                        Measure.of(Metric.MAX_DRAWDOWN, drawdown.get(), kind, window),
                                                        Measure.of(Metric.BENCHMARK_RETURN, benchReturn.get(), kind,
                                                                        window),
                                                        Measure.of(Metric.BENCHMARK_MAX_DRAWDOWN, benchDrawdown.get(),
                                                                        kind, window)),
                                        SignalKind.RETURN_FOR_RISK.threshold(), valueOf(uuid)));
                    }
                    break;
                }
            }
            return signals;
        }

        // --- fund-duplication ---

        private List<Signal> fundDuplication()
        {
            var overlap = input.overlap().orElseThrow();
            var signals = new ArrayList<Signal>();
            var funds = overlap.funds();
            for (int ii = 0; ii < funds.size(); ii++)
            {
                for (int jj = ii + 1; jj < funds.size(); jj++)
                {
                    var pair = overlap.pair(ii, jj);
                    if (pair.overlap().compareTo(SignalKind.FUND_DUPLICATION.threshold()) < 0)
                        continue;
                    var first = pair.first();
                    var second = pair.second();
                    signals.add(new Signal(SignalKind.FUND_DUPLICATION,
                                    new FundPairSubject(first.security().uuid(), first.name(),
                                                    second.security().uuid(), second.name()),
                                    List.of(Measure.of(Metric.OVERLAP, pair.overlap()),
                                                    Measure.of(Metric.SHARED_COMPANIES,
                                                                    BigDecimal.valueOf(pair.sharedCount()))),
                                    SignalKind.FUND_DUPLICATION.threshold(),
                                    major(first.value(), second.value()).divide(BigDecimal.valueOf(Money.FACTOR), MC)));
                }
            }
            return signals;
        }

        private static BigDecimal major(BigDecimal a, BigDecimal b)
        {
            return a.max(b);
        }

        // --- held-via-funds ---

        private List<Signal> heldViaFunds()
        {
            var result = input.lookThrough().orElseThrow();
            var total = result.total();
            var coverage = result.value(Category.COMPANY).divide(total, MC);
            var signals = new ArrayList<Signal>();
            for (var company : result.companies())
            {
                if (company.direct().signum() <= 0)
                    continue;
                var viaFunds = company.indirect().divide(total, MC);
                if (viaFunds.compareTo(SignalKind.HELD_VIA_FUNDS.threshold()) < 0)
                    continue;
                var byFund = new LinkedHashMap<String, BigDecimal>();
                var label = company.contributions().stream().map(r -> r.instrument().label())
                                .filter(l -> !l.isBlank()).findFirst().orElse(company.identity().value());
                for (var row : company.contributions())
                {
                    if (!row.isDirect())
                        byFund.merge(row.origin().security().name(), row.value(), BigDecimal::add);
                }
                var measures = new ArrayList<Measure>();
                measures.add(Measure.of(Metric.DIRECT_SHARE, company.direct().divide(total, MC)));
                measures.add(Measure.of(Metric.FUND_SHARE, viaFunds));
                byFund.entrySet().stream().sorted(Map.Entry.<String, BigDecimal>comparingByValue().reversed())
                                .limit(TOP_FUNDS).forEach(e -> measures.add(new Measure(Metric.FUND_CONTRIBUTION,
                                                e.getValue().divide(total, MC), Optional.empty(), Optional.empty(),
                                                Optional.of(e.getKey()))));
                measures.add(Measure.of(Metric.LOOK_THROUGH_COVERAGE, coverage));
                signals.add(new Signal(SignalKind.HELD_VIA_FUNDS, new CompanySubject(company.identity(), label),
                                measures, SignalKind.HELD_VIA_FUNDS.threshold(),
                                company.total().divide(BigDecimal.valueOf(Money.FACTOR), MC)));
            }
            return signals;
        }

        // --- small-position ---

        private List<Signal> smallPosition()
        {
            var securities = input.securities().orElseThrow();
            var denominator = securities.denominator().orElseThrow().toDecimal();
            var firstBought = new HashMap<String, LocalDate>();
            for (var trade : input.trades().items())
                firstBought.merge(trade.instrumentUuid(), trade.start().toLocalDate(),
                                (a, b) -> a.isBefore(b) ? a : b);
            var held = new LinkedHashMap<String, BigDecimal>();
            var names = new HashMap<String, String>();
            for (var position : securities.positions())
            {
                held.merge(position.security().uuid(), position.value().toDecimal(), BigDecimal::add);
                names.putIfAbsent(position.security().uuid(), position.security().name());
            }
            var signals = new ArrayList<Signal>();
            held.forEach((uuid, value) -> {
                var share = value.divide(denominator, MC);
                if (value.signum() <= 0 || share.compareTo(SignalKind.SMALL_POSITION.threshold()) >= 0)
                    return;
                var first = firstBought.get(uuid);
                if (first != null && ChronoUnit.DAYS.between(first, valuationDate) < SignalKind.MIN_HOLDING_DAYS)
                {
                    recentPurchases.add(uuid);
                    return;
                }
                signals.add(new Signal(SignalKind.SMALL_POSITION, new InstrumentSubject(uuid, names.get(uuid)),
                                List.of(Measure.of(Metric.VALUE_SHARE, share)),
                                SignalKind.SMALL_POSITION.threshold(), value));
            });
            return signals;
        }

        // --- lot-at-loss ---

        private List<Signal> lotAtLoss()
        {
            var prices = input.benchmark().map(BenchmarkInput::prices);
            var signals = new ArrayList<Signal>();
            for (var trade : input.trades().items())
            {
                if (trade.end().isPresent())
                    continue;
                if (incomplete.contains(trade.instrumentUuid()))
                    continue;
                if (trade.isShort())
                {
                    shortPositions.add(lotKey(trade));
                    continue;
                }
                if (!trade.isLong() || trade.entryValue().isEmpty() || trade.exitValue().isEmpty()
                                || trade.entryValue().get().signum() <= 0)
                    continue;
                var start = trade.start().toLocalDate();
                if (ChronoUnit.DAYS.between(start, valuationDate) < SignalKind.MIN_HOLDING_DAYS)
                {
                    recentLots.add(lotKey(trade));
                    continue;
                }
                var entry = trade.entryValue().get();
                var current = trade.exitValue().get();
                var lotReturn = current.divide(entry, MC).subtract(BigDecimal.ONE);
                if (lotReturn.compareTo(SignalKind.LOT_AT_LOSS.threshold().negate()) > 0)
                    continue;
                var measures = new ArrayList<Measure>();
                var window = new Window(start, valuationDate);
                measures.add(new Measure(Metric.LOT_RETURN, lotReturn, Optional.empty(), Optional.of(window),
                                Optional.empty()));
                measures.add(Measure.of(Metric.ENTRY_VALUE, entry));
                measures.add(Measure.of(Metric.CURRENT_VALUE, current));
                prices.flatMap(p -> p.returnBetween(BenchmarkComparison.opening(start, true), valuationDate))
                                .ifPresent(b -> measures.add(new Measure(Metric.BENCHMARK_RETURN, b,
                                                Optional.empty(), Optional.of(window), Optional.empty())));
                signals.add(new Signal(SignalKind.LOT_AT_LOSS,
                                new LotSubject(trade.instrumentUuid(), trade.instrumentName(), start, trade.shares()),
                                measures, SignalKind.LOT_AT_LOSS.threshold(), current));
            }
            return signals;
        }

        private static String lotKey(Trade trade)
        {
            return trade.instrumentUuid() + "@" + trade.start() + "@" + trade.shares();
        }

        // --- costs-vs-result ---

        private List<Signal> costsVsResult()
        {
            var period = periods.get(Kind.ONE_YEAR);
            var signals = new ArrayList<Signal>();
            for (var instrument : period.instruments())
            {
                if (!eligible(instrument))
                    continue;
                var expenses = instrument.performance().expenses();
                if (expenses.isEmpty())
                    continue;
                var costs = expenses.get().fees().add(expenses.get().taxes());
                var gross = instrument.contribution().add(costs);
                if (gross.signum() <= 0 || costs.signum() <= 0)
                    continue;
                var share = costs.divide(gross, MC);
                if (share.compareTo(SignalKind.COSTS_VS_RESULT.threshold()) < 0)
                    continue;
                var kind = period.period().kind();
                var window = new Window(period.period().opening(), period.period().closing());
                signals.add(new Signal(SignalKind.COSTS_VS_RESULT, subject(instrument),
                                List.of(Measure.of(Metric.GROSS_RESULT, gross, kind, window),
                                                Measure.of(Metric.COSTS, costs, kind, window),
                                                Measure.of(Metric.COSTS_SHARE, share, kind, window)),
                                SignalKind.COSTS_VS_RESULT.threshold(), valueOf(instrument.uuid())));
            }
            return signals;
        }
    }
}
