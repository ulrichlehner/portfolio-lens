package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.MathContext;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.core.TradeMirror.Compared;

/**
 * The scoreboard of the bets against the benchmark (change add-bet-scoreboard): one row for the core, one per bet and a
 * total, each with its share of today's securities value, its money excess before taxes, its excess per year and a
 * verdict on luck. It groups the result of the {@link TradeMirror}, so the total is the money excess of the lead card by
 * construction. Pure calculation, no I/O. Measurements only: nothing here rates an instrument.
 */
public final class BetScoreboard
{
    private static final MathContext MC = MathContext.DECIMAL64;

    private BetScoreboard()
    {
    }

    public enum VerdictKind
    {
        /** Fewer than {@value MonthlyReturns#MIN_MONTHS} monthly intervals: nothing to say yet. */
        TOO_SHORT,
        /** The mean excess cannot be told from zero at the 95% level. */
        LUCK,
        /** The mean excess can be told from zero at the 95% level. */
        DISTINGUISHABLE
    }

    /**
     * @param months
     *            the monthly intervals in which the row was held throughout
     * @param yearsNeeded
     *            the years needed to tell the mean excess from zero at 95%, from the risk-adjusted figures
     */
    public record Verdict(VerdictKind kind, int months, Optional<Double> yearsNeeded)
    {
    }

    /** An instrument of a row; {@code overlap} is its shared weight with the benchmark when it was measured. */
    public record Member(String name, Optional<BigDecimal> overlap)
    {
    }

    /**
     * One row.
     *
     * @param share
     *            the row's part of today's securities value of the compared instruments, as a fraction
     * @param firstHeld
     *            the day its first instrument was held in the period
     * @param moneyExcess
     *            what its instruments earned before taxes less what the same money earned in the benchmark
     * @param perYear
     *            the money excess divided by the row's average capital and by the years it was held, empty for a row held under a year, as a
     *            fraction. The average capital weighs each flow by the part of the period it stays in, so the product
     *            is the capital-years the row had at work: a bet held for part of the period is not understated
     * @param sold
     *            all its instruments are sold
     * @param verdict
     *            empty for the total row
     */
    public record Row(String key, String label, boolean core, List<Member> members, BigDecimal share,
                    Optional<LocalDate> firstHeld, BigDecimal moneyExcess, Optional<BigDecimal> perYear, boolean sold,
                    Optional<Verdict> verdict)
    {
        public Row
        {
            members = List.copyOf(members);
        }
    }

    /**
     * The card.
     *
     * @param rows
     *            the core first, then the bets with the largest loss first
     * @param betShare
     *            the share of the bets in today's securities value, as a fraction
     * @param betExcess
     *            the money excess of all bets together
     * @param coreExcess
     *            the money excess of the core
     * @param period
     *            the window of the comparison: from the comparison start to its closing
     * @param uncompared
     *            the names of the funds that could not be compared with the benchmark's holdings
     * @param benchmarkMissing
     *            the benchmark's holdings were needed and not available
     * @param coreNamed
     *            the core is the list of {@code LENS_CORE}, not the measure
     * @param coverage
     *            the compared share of the instruments' weight, from 0 to 1, and the instruments left out by reason
     */
    public record Result(Period period, List<Row> rows, Row total, BigDecimal betShare, BigDecimal betExcess,
                    BigDecimal coreExcess, List<String> uncompared, boolean benchmarkMissing, boolean coreNamed,
                    BigDecimal coverage, Map<TradeMirror.Exclusion, Integer> leftOut)
    {
        public Result
        {
            rows = List.copyOf(rows);
            uncompared = List.copyOf(uncompared);
            leftOut = Map.copyOf(leftOut);
        }

        public boolean hasBets()
        {
            return rows.stream().anyMatch(r -> !r.core());
        }

        public boolean hasCore()
        {
            return rows.stream().anyMatch(Row::core);
        }
    }

    /** One compared instrument with what the scoreboard needs of it. */
    private record Item(Compared compared, BetSplit.Assignment assignment, BigDecimal excess, BigDecimal closing)
    {
        String uuid()
        {
            return compared.instrument().uuid();
        }
    }

    /**
     * @param window
     *            the period of the mirror: the comparison since the comparison start
     * @param returns
     *            the instruments' returns per interval, for the verdicts; without them every verdict is "too short"
     * @return empty when the mirror compares no instrument
     */
    public static Optional<Result> of(TradeMirror.Mirror mirror, Period window, BetSplit.Split split,
                    Optional<InstrumentReturns> returns, BenchmarkPrices prices)
    {
        if (mirror.compared().isEmpty())
            return Optional.empty();
        var items = new ArrayList<Item>();
        var value = BigDecimal.ZERO;
        for (var c : mirror.compared())
        {
            var i = c.instrument();
            var excess = i.contribution().add(BenchmarkComparison.taxes(i)).subtract(c.account().earnings());
            var closing = i.performance().valuation().map(v -> v.closingValue()).orElse(BigDecimal.ZERO)
                            .max(BigDecimal.ZERO);
            var assignment = split.byUuid().get(i.uuid());
            if (assignment == null)
                assignment = new BetSplit.Assignment(BetSplit.Side.BET, "i:" + i.uuid(), i.performance().name(),
                                Optional.empty(), false);
            items.add(new Item(c, assignment, excess, closing));
            value = value.add(closing);
        }
        var years = Math.max(ChronoUnit.DAYS.between(window.opening(), window.closing()) / 365.25, 1.0 / 365.25);
        var byKey = new LinkedHashMap<String, List<Item>>();
        for (var item : items)
            byKey.computeIfAbsent(item.assignment().key(), k -> new ArrayList<>()).add(item);
        var rows = new ArrayList<Row>();
        for (var entry : byKey.entrySet())
            rows.add(row(entry.getKey(), entry.getValue(), value, years, window, returns, prices));
        var core = rows.stream().filter(Row::core).toList();
        var bets = new ArrayList<>(rows.stream().filter(r -> !r.core()).toList());
        bets.sort(Comparator.comparing(Row::moneyExcess));
        var ordered = new ArrayList<Row>(core);
        ordered.addAll(bets);
        var total = total(items, value, years, window, ordered);
        var betShare = bets.stream().map(Row::share).reduce(BigDecimal.ZERO, BigDecimal::add);
        var betExcess = bets.stream().map(Row::moneyExcess).reduce(BigDecimal.ZERO, BigDecimal::add);
        var coreExcess = core.stream().map(Row::moneyExcess).reduce(BigDecimal.ZERO, BigDecimal::add);
        var coverage = mirror.totalWeight().signum() == 0 ? BigDecimal.ONE
                        : mirror.comparedWeight().min(mirror.totalWeight()).divide(mirror.totalWeight(), MC);
        var uncompared = items.stream().filter(i -> i.assignment().uncompared())
                        .map(i -> i.compared().instrument().performance().name()).toList();
        return Optional.of(new Result(window, ordered, total, betShare, betExcess, coreExcess, uncompared,
                        split.benchmarkMissing(), split.coreNamed(), coverage, mirror.leftOut()));
    }

    private static Row row(String key, List<Item> items, BigDecimal value, double years, Period window,
                    Optional<InstrumentReturns> returns, BenchmarkPrices prices)
    {
        var first = items.get(0).assignment();
        var core = first.side() == BetSplit.Side.CORE;
        var excess = items.stream().map(Item::excess).reduce(BigDecimal.ZERO, BigDecimal::add);
        var closing = items.stream().map(Item::closing).reduce(BigDecimal.ZERO, BigDecimal::add);
        var share = value.signum() > 0 ? closing.divide(value, MC) : BigDecimal.ZERO;
        var capital = items.stream().map(i -> i.compared().account().averageCapital()).reduce(BigDecimal.ZERO,
                        BigDecimal::add);
        var members = items.stream().map(i -> new Member(i.compared().instrument().performance().name(),
                        i.assignment().overlap())).toList();
        var uuids = new LinkedHashSet<String>();
        items.forEach(i -> uuids.add(i.uuid()));
        return new Row(key, first.label(), core, members, share, firstHeld(items, window.opening()), excess,
                        perYear(excess, capital, years, heldYears(items, window)), closing.signum() == 0,
                        Optional.of(verdict(
                                        months(uuids, window, returns, prices))));
    }

    private static Row total(List<Item> items, BigDecimal value, double years, Period window, List<Row> rows)
    {
        var excess = items.stream().map(Item::excess).reduce(BigDecimal.ZERO, BigDecimal::add);
        var capital = items.stream().map(i -> i.compared().account().averageCapital()).reduce(BigDecimal.ZERO,
                        BigDecimal::add);
        var closing = items.stream().map(Item::closing).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Row("total", "", false, List.of(), value.signum() > 0 ? BigDecimal.ONE : BigDecimal.ZERO,
                        firstHeld(items, window.opening()), excess,
                        perYear(excess, capital, years, heldYears(items, window)), closing.signum() == 0,
                        Optional.empty());
    }

    /** The earliest start of a lot of the items inside the period; the opening for a lot carried into it. */
    private static Optional<LocalDate> firstHeld(List<Item> items, LocalDate opening)
    {
        return items.stream().flatMap(i -> i.compared().instrument().trades().stream())
                        .map(t -> t.start().toLocalDate().isBefore(opening) ? opening : t.start().toLocalDate())
                        .min(Comparator.naturalOrder()).or(() -> Optional.of(opening));
    }

    /** The years from the first lot of the items in the period to the last sale, or to the closing while one is open. */
    private static double heldYears(List<Item> items, Period window)
    {
        var first = firstHeld(items, window.opening()).orElse(window.opening());
        var last = first;
        for (var item : items)
            for (var trade : item.compared().instrument().trades())
            {
                var end = trade.end().map(t -> t.toLocalDate()).orElse(window.closing());
                if (end.isAfter(window.closing()))
                    end = window.closing();
                if (end.isAfter(last))
                    last = end;
            }
        return ChronoUnit.DAYS.between(first, last) / 365.25;
    }

    /**
     * The excess over the average capital and the years the row was held; none for a row held for less than a year,
     * which a yearly figure would overstate, and none without capital. The capital is averaged over the period, so
     * dividing by the years of the period is the same as dividing the capital averaged over the time held by the
     * years held.
     */
    private static Optional<BigDecimal> perYear(BigDecimal excess, BigDecimal capital, double years, double held)
    {
        if (capital.signum() <= 0 || held < 1.0)
            return Optional.empty();
        return Optional.of(excess.divide(capital, MC).divide(BigDecimal.valueOf(years), MC));
    }

    /**
     * The monthly returns of a group before taxes and of the benchmark, for every month of the grid in which the group
     * was held throughout (spec "Luck verdict per row").
     */
    static List<MonthlyReturns.Month> months(Set<String> uuids, Period window, Optional<InstrumentReturns> returns,
                    BenchmarkPrices prices)
    {
        var out = new ArrayList<MonthlyReturns.Month>();
        if (returns.isEmpty())
            return out;
        var grid = MonthlyReturns.grid(window.opening(), window.closing());
        for (int i = 1; i < grid.size(); i++)
        {
            var from = grid.get(i - 1);
            var to = grid.get(i);
            var row = returns.get().groupReturn(uuids, from, to);
            var benchmark = prices.returnBetween(from, to);
            if (row.isPresent() && benchmark.isPresent())
                out.add(new MonthlyReturns.Month(from, to, row.get(), benchmark.get().doubleValue()));
        }
        return out;
    }

    /**
     * The verdict from the monthly returns of a row against the benchmark's: from {@value MonthlyReturns#MIN_MONTHS}
     * months, the risk-adjusted calculation of {@link MonthlyReturns#risk}; fewer months say so.
     */
    public static Verdict verdict(List<MonthlyReturns.Month> months)
    {
        var risk = MonthlyReturns.risk(months);
        if (risk.isEmpty())
            return new Verdict(VerdictKind.TOO_SHORT, months.size(), Optional.empty());
        return new Verdict(risk.get().distinguishable() ? VerdictKind.DISTINGUISHABLE : VerdictKind.LUCK, months.size(),
                        risk.get().yearsNeeded());
    }
}
