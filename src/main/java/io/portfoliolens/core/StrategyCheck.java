package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;
import io.portfoliolens.source.PpModel.Trade;

/**
 * The strategy check (change strategy-check): what the chosen way of investing costs per year against holding the
 * benchmark, whether its yearly excess can be told from luck, and the cost and break-even of a switch, a sale and the
 * running costs of a position. Measurements and conditions only; no part ranks or recommends.
 */
public final class StrategyCheck
{
    private static final MathContext MC = MathContext.DECIMAL64;
    /** Horizons of the break-even and the cost drag, in years. */
    public static final List<Integer> HORIZONS = List.of(5, 10);

    private StrategyCheck()
    {
    }

    /**
     * @param history
     *            the period since the first trade
     * @param funds
     *            the TER of each held fund by instrument, as a fraction; empty when the provider gave none
     * @param benchmarkTer
     *            the benchmark's TER as a fraction
     * @param monthly
     *            the portfolio's returns before taxes from short intervals (change benchmark-best-practice)
     * @param securitiesValue
     *            today's value of the securities
     * @param sinceFirst
     *            the comparison before taxes in money since the first trade, for the extra taxes; from the comparison
     *            start when there is one
     * @param comparisonStart
     *            the later opening of the comparison since the first trade (change comparison-start, D2)
     */
    public record Input(PeriodResult history, List<Trade> trades, Optional<TaxRate> rate,
                    Map<String, Optional<BigDecimal>> funds, Optional<BigDecimal> benchmarkTer,
                    Optional<MonthlyReturns> monthly, Optional<BenchmarkPrices> prices, BigDecimal securitiesValue,
                    Optional<BenchmarkComparison.BeforeTax> sinceFirst, Optional<LocalDate> comparisonStart)
    {
        public Input
        {
            Objects.requireNonNull(history);
            trades = List.copyOf(trades);
            funds = Map.copyOf(funds);
            Objects.requireNonNull(comparisonStart);
        }

        public Input(PeriodResult history, List<Trade> trades, Optional<TaxRate> rate,
                        Map<String, Optional<BigDecimal>> funds, Optional<BigDecimal> benchmarkTer,
                        Optional<MonthlyReturns> monthly, Optional<BenchmarkPrices> prices, BigDecimal securitiesValue,
                        Optional<BenchmarkComparison.BeforeTax> sinceFirst)
        {
            this(history, trades, rate, funds, benchmarkTer, monthly, prices, securitiesValue, sinceFirst, Optional.empty());
        }

        /**
         * The step from before to after taxes since the first trade, when a rate and the comparison are known. It needs
         * the taxes actually paid since the first trade, so it is empty with a comparison start (D4).
         */
        public Optional<BenchmarkComparison.TaxStep> taxStep()
        {
            if (comparisonStart.isPresent())
                return Optional.empty();
            return sinceFirst.flatMap(b -> rate.map(r -> b.taxStep(r.rate())));
        }

        /**
         * The portfolio's extra taxes against the benchmark per year, or zero without a rate or comparison. With a
         * comparison start they are estimated on the shorter-period basis over the compared window (D4): the rate
         * times each side's positive earnings in it.
         */
        BigDecimal extraTaxesPerYear(double yearsSinceFirstTrade)
        {
            if (comparisonStart.isEmpty())
                return taxStep().map(t -> t.extra().divide(BigDecimal.valueOf(yearsSinceFirstTrade), MC)).orElse(BigDecimal.ZERO);
            var start = comparisonStart.get();
            var years = Math.max(ChronoUnit.DAYS.between(start, history.period().closing()) / 365.25, 1.0 / 365.25);
            return sinceFirst.flatMap(b -> rate.map(r -> {
                var after = b.afterTax(r.rate(), false);
                var portfolioTax = b.beforeTax().subtract(after.portfolio());
                var benchmarkTax = b.earned().subtract(after.benchmark());
                return portfolioTax.subtract(benchmarkTax).divide(BigDecimal.valueOf(years), MC);
            })).orElse(BigDecimal.ZERO);
        }
    }

    /**
     * Fees and the portfolio's extra taxes against the benchmark per year since the first trade, and the yearly
     * running-cost difference (change benchmark-best-practice, D7). The extra taxes are zero without a tax rate.
     */
    public record Cost(BigDecimal fees, BigDecimal taxes, BigDecimal running, BigDecimal total, BigDecimal share,
                    List<String> unknownTer, double years, Optional<FundFees> funds, List<Ter> ters)
    {
        public Cost
        {
            ters = List.copyOf(ters);
        }

        public Cost(BigDecimal fees, BigDecimal taxes, BigDecimal running, BigDecimal total, BigDecimal share,
                        List<String> unknownTer, double years)
        {
            this(fees, taxes, running, total, share, unknownTer, years, Optional.empty(), List.of());
        }
    }

    /** The running cost of a held fund that Lens knows (change add-new-page-try-view, D4). */
    public record Ter(String uuid, String name, BigDecimal ter)
    {
    }

    /**
     * The fund fees a year at today's values (change add-new-page-approach-view, D4): the held funds with a known TER,
     * and the benchmark's TER on the same securities value. Directly held shares cost nothing.
     *
     * @param unknown
     *            the held funds whose TER is not known, left out of {@code portfolio}
     */
    public record FundFees(BigDecimal portfolio, BigDecimal benchmark, List<String> unknown)
    {
        public FundFees
        {
            unknown = List.copyOf(unknown);
        }
    }

    /**
     * The excess before taxes per complete calendar year and the risk-adjusted figures from the monthly returns
     * (change benchmark-best-practice, D5, D7); no figures below {@value MonthlyReturns#MIN_MONTHS} months.
     */
    public record Evidence(List<MonthlyReturns.Year> years, int months, Optional<MonthlyReturns.Risk> risk)
    {
        public Evidence
        {
            years = List.copyOf(years);
        }

        public boolean tooShort()
        {
            return risk.isEmpty();
        }
    }

    /**
     * The chain per year from the excess before costs to the excess after taxes, as fractions of the securities value
     * (design D7). It mixes time-weighted and money figures, so it is approximate.
     */
    public record Chain(double beforeCosts, double fees, double running, double beforeTax, double taxes, double afterTax)
    {
    }

    /**
     * Keeping a fund against switching to the benchmark: the tax a sale today would cost, the yearly running-cost
     * difference, and per horizon the excess per year after the fund's costs above which keeping does better, both
     * sides sold at the end (change switch-break-even).
     */
    public record Switch(String uuid, String name, BigDecimal value, BigDecimal taxNow, Optional<BigDecimal> costDifference,
                    Map<Integer, BigDecimal> breakEven)
    {
    }

    /** One open lot a sale would close: its start, shares, entry and current value. */
    public record Lot(String uuid, String name, LocalDate start, BigDecimal shares, BigDecimal entry, BigDecimal current)
    {
        public BigDecimal gain()
        {
            return current.subtract(entry);
        }
    }

    /** Selling a position: its open lots in FIFO order, the gain, the tax, and lots at a loss elsewhere. */
    public record Sale(String uuid, String name, List<Lot> lots, BigDecimal gain, BigDecimal tax, List<Lot> offsets)
    {
    }

    /** Low, middle and high annualized rolling return (5 years, or less in a shorter history) of the benchmark's history, with the years it covers. */
    public record Range(double low, double middle, double high, int historyYears, int window)
    {
    }

    /** A position's yearly running cost and what it adds up to per horizon at the range's returns. */
    public record Drag(String uuid, String name, BigDecimal yearly, Map<Integer, List<BigDecimal>> byHorizon)
    {
    }

    /**
     * @param bets
     *            the scoreboard of the core and the bets against the benchmark (change add-bet-scoreboard); empty without
     *            benchmark prices or without a compared instrument
     */
    public record Result(Cost cost, Evidence evidence, Optional<Chain> chain, Optional<BenchmarkComparison.TaxStep> taxStep,
                    Optional<Range> range, List<Switch> switches, List<Sale> sales, List<Drag> drags,
                    Optional<BetScoreboard.Result> bets)
    {
        public Result(Cost cost, Evidence evidence, Optional<Chain> chain, Optional<BenchmarkComparison.TaxStep> taxStep,
                        Optional<Range> range, List<Switch> switches, List<Sale> sales, List<Drag> drags)
        {
            this(cost, evidence, chain, taxStep, range, switches, sales, drags, Optional.empty());
        }

        public Result withBets(Optional<BetScoreboard.Result> scoreboard)
        {
            return new Result(cost, evidence, chain, taxStep, range, switches, sales, drags, scoreboard);
        }
    }

    public static Result evaluate(Input in)
    {
        var lots = openLots(in.trades());
        var range = in.prices().flatMap(StrategyCheck::range);
        var cost = cost(in);
        var evidence = evidence(in);
        return new Result(cost, evidence, chain(cost, evidence, in.securitiesValue()), in.taxStep(), range, switches(in, range),
                        sales(in, lots), drags(in, range));
    }

    // ---- cost of activity (design D2)

    static Cost cost(Input in)
    {
        var period = in.history().period();
        var years = Math.max(ChronoUnit.DAYS.between(period.opening(), period.closing()) / 365.25, 1.0 / 365.25);
        var fees = BigDecimal.ZERO;
        for (var item : in.history().instruments())
            fees = fees.add(item.performance().expenses().map(e -> e.fees()).orElse(BigDecimal.ZERO));
        var y = BigDecimal.valueOf(years);
        var feesPerYear = fees.divide(y, MC);
        var taxesPerYear = in.extraTaxesPerYear(years);
        var running = BigDecimal.ZERO;
        var held = BigDecimal.ZERO;
        var ters = new ArrayList<Ter>();
        var unknownTer = new ArrayList<String>();
        var unknown = new ArrayList<String>();
        for (var item : in.history().instruments())
        {
            if (!in.funds().containsKey(item.uuid()))
                continue;
            var ter = in.funds().get(item.uuid());
            var value = value(item);
            if (ter.isPresent())
            {
                held = held.add(ter.get().multiply(value));
                if (value.signum() > 0)
                    ters.add(new Ter(item.uuid(), item.performance().name(), ter.get()));
            }
            else if (value.signum() > 0)
                unknownTer.add(item.performance().name());
            if (ter.isEmpty() || in.benchmarkTer().isEmpty())
            {
                if (value.signum() > 0)
                    unknown.add(item.performance().name());
                continue;
            }
            running = running.add(ter.get().subtract(in.benchmarkTer().get()).multiply(value));
        }
        var total = feesPerYear.add(taxesPerYear).add(running);
        var share = in.securitiesValue().signum() > 0 ? total.divide(in.securitiesValue(), MC) : BigDecimal.ZERO;
        var feesHeld = held;
        var funds = in.benchmarkTer().map(b -> new FundFees(feesHeld, b.multiply(in.securitiesValue()), unknownTer));
        return new Cost(feesPerYear, taxesPerYear, running, total, share, List.copyOf(unknown), years, funds, ters);
    }

    private static BigDecimal value(PerformanceAnalysis.InstrumentResult item)
    {
        return item.performance().valuation().map(v -> v.closingValue()).orElse(BigDecimal.ZERO);
    }

    // ---- evidence (design D3)

    static Evidence evidence(Input in)
    {
        if (in.monthly().isEmpty() || in.prices().isEmpty())
            return new Evidence(List.of(), 0, Optional.empty());
        var monthly = in.monthly().get();
        var prices = in.prices().get();
        var months = monthly.months(prices);
        return new Evidence(monthly.years(prices), months.size(), MonthlyReturns.risk(months));
    }

    /** The chain from the mean excess before taxes and the cost parts; empty without the risk figures. */
    static Optional<Chain> chain(Cost cost, Evidence evidence, BigDecimal securities)
    {
        if (evidence.risk().isEmpty() || securities.signum() <= 0)
            return Optional.empty();
        var m = evidence.risk().get().meanExcess();
        var v = securities.doubleValue();
        var f = cost.fees().doubleValue() / v;
        var c = cost.running().doubleValue() / v;
        var x = cost.taxes().doubleValue() / v;
        return Optional.of(new Chain(m + f + c, f, c, m, x, m - x));
    }

    // ---- keep or switch (design D4; change switch-break-even)

    /** The benchmark return a break-even assumes: the middle of the range, 0 without one (change switch-break-even, D3). */
    public static double assumedReturn(Optional<Range> range)
    {
        return range.map(Range::middle).orElse(0.0);
    }

    static List<Switch> switches(Input in, Optional<Range> range)
    {
        var rate = in.rate().map(TaxRate::rate).orElse(BigDecimal.ZERO);
        var r = assumedReturn(range);
        var out = new ArrayList<Switch>();
        for (var item : in.history().instruments())
        {
            if (!in.funds().containsKey(item.uuid()))
                continue;
            var value = value(item);
            if (value.signum() <= 0)
                continue;
            var performance = item.performance();
            var unrealized = performance.gains().map(g -> g.unrealizedCapitalGains()).orElse(BigDecimal.ZERO);
            var taxes = performance.expenses().map(e -> e.taxes()).orElse(BigDecimal.ZERO);
            var base = performance.gains().map(g -> g.realizedCapitalGains()).orElse(BigDecimal.ZERO)
                            .add(performance.income().map(i -> i.dividends()).orElse(BigDecimal.ZERO));
            // the same basis as the liquidation tax of the benchmark comparison (D4)
            var tax = BenchmarkComparison.saleTax(rate, taxes, base, unrealized);
            var cost = in.funds().get(item.uuid()).flatMap(t -> in.benchmarkTer().map(t::subtract));
            var breakEven = new java.util.LinkedHashMap<Integer, BigDecimal>();
            for (var h : HORIZONS)
                breakEven.put(h, BigDecimal.valueOf(breakEven(value.doubleValue(), tax.doubleValue(), r, h)));
            out.add(new Switch(item.uuid(), performance.name(), value, tax, cost, breakEven));
        }
        out.sort(Comparator.comparing(Switch::value).reversed());
        return out;
    }

    /**
     * The yearly excess after the fund's costs at which keeping a fund and switching to the benchmark end equal after
     * taxes, both sides selling at the end of the horizon (D1). Keeping grows {@code value} by {@code K}, switching grows
     * {@code value - tax} by the benchmark's {@code G = (1 + r)^h}; the growth of each side is taxed at the end and the
     * keeper still owes {@code tax}. Equal ends give {@code K = G - (tax / value) (G - 1)}, independent of the rate.
     * Zero in a flat market, negative in a rising one, because keeping earns on the postponed tax.
     */
    static double breakEven(double value, double tax, double r, int h)
    {
        var g = Math.pow(1 + r, h);
        var k = g - tax / value * (g - 1);
        if (k <= 0)
            return -(1 + r);
        return Math.pow(k, 1.0 / h) - (1 + r);
    }

    // ---- sell a position (design D5)

    static List<Lot> openLots(List<Trade> trades)
    {
        var out = new ArrayList<Lot>();
        for (var t : trades)
            if ("open".equals(t.status()) && "long".equals(t.direction()) && t.entryValue().isPresent()
                            && t.exitValue().isPresent())
                out.add(new Lot(t.instrumentUuid(), t.instrumentName(), t.start().toLocalDate(), t.shares(),
                                t.entryValue().get(), t.exitValue().get()));
        out.sort(Comparator.comparing(Lot::start));
        return out;
    }

    static List<Sale> sales(Input in, List<Lot> lots)
    {
        var rate = in.rate().map(TaxRate::rate).orElse(BigDecimal.ZERO);
        var byInstrument = new java.util.LinkedHashMap<String, List<Lot>>();
        for (var lot : lots)
            byInstrument.computeIfAbsent(lot.uuid(), k -> new ArrayList<>()).add(lot);
        var out = new ArrayList<Sale>();
        for (var entry : byInstrument.entrySet())
        {
            var own = entry.getValue();
            var gain = own.stream().map(Lot::gain).reduce(BigDecimal.ZERO, BigDecimal::add);
            var tax = rate.multiply(gain.max(BigDecimal.ZERO));
            var offsets = lots.stream().filter(l -> !l.uuid().equals(entry.getKey()) && l.gain().signum() < 0)
                            .sorted(Comparator.comparing(Lot::gain)).limit(5).toList();
            out.add(new Sale(entry.getKey(), own.get(0).name(), own, gain, tax, gain.signum() > 0 ? offsets : List.of()));
        }
        return out;
    }

    // ---- cost drag (design D6)

    /** Rolling annualized 5-year returns of the benchmark, one per month start, and their 10th, 50th and 90th percentile. */
    static Optional<Range> range(BenchmarkPrices prices)
    {
        var first = prices.firstPriceDate();
        var last = prices.lastPriceDate();
        if (first.isEmpty() || last.isEmpty())
            return Optional.empty();
        var historyYears = (int) ChronoUnit.YEARS.between(first.get(), last.get());
        var window = Math.min(5, historyYears - 1);
        if (window < 1)
            return Optional.empty();
        var values = new ArrayList<Double>();
        for (var start = first.get().withDayOfMonth(1).plusMonths(1); !start.plusYears(window).isAfter(last.get());
                        start = start.plusMonths(1))
        {
            var r = prices.returnBetween(start, start.plusYears(window));
            if (r.isPresent())
                values.add(Math.pow(1 + r.get().doubleValue(), 1.0 / window) - 1);
        }
        if (values.size() < 3)
            return Optional.empty();
        values.sort(null);
        return Optional.of(new Range(percentile(values, 0.1), percentile(values, 0.5), percentile(values, 0.9),
                        historyYears, window));
    }

    private static double percentile(List<Double> sorted, double p)
    {
        var at = p * (sorted.size() - 1);
        var lo = (int) Math.floor(at);
        var hi = (int) Math.ceil(at);
        return sorted.get(lo) + (sorted.get(hi) - sorted.get(lo)) * (at - lo);
    }

    static List<Drag> drags(Input in, Optional<Range> range)
    {
        var out = new ArrayList<Drag>();
        if (range.isEmpty())
            return out;
        var r = range.get();
        for (var item : in.history().instruments())
        {
            var ter = Optional.ofNullable(in.funds().get(item.uuid())).flatMap(t -> t);
            var value = value(item);
            if (ter.isEmpty() || value.signum() <= 0)
                continue;
            var yearly = ter.get().multiply(value);
            var byHorizon = new java.util.LinkedHashMap<Integer, List<BigDecimal>>();
            for (var h : HORIZONS)
            {
                var list = new ArrayList<BigDecimal>();
                for (var g : List.of(r.low(), r.middle(), r.high()))
                {
                    // what the running cost takes over h years at a yearly return g: the value grown without the cost
                    // less the value grown with it
                    var v = value.doubleValue();
                    var t = ter.get().doubleValue();
                    list.add(BigDecimal.valueOf(v * Math.pow(1 + g, h) - v * Math.pow(1 + g - t, h))
                                    .setScale(2, RoundingMode.HALF_UP));
                }
                byHorizon.put(h, list);
            }
            out.add(new Drag(item.uuid(), item.performance().name(), yearly, byHorizon));
        }
        out.sort(Comparator.comparing(Drag::yearly).reversed());
        return out;
    }
}
