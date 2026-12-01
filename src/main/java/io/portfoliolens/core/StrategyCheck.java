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
    /** The z value of the usual 95 % level, for the years needed to tell an excess from zero. */
    static final double Z95 = 1.96;
    /** Horizons of the break-even and the cost drag, in years. */
    public static final List<Integer> HORIZONS = List.of(5, 10);

    private StrategyCheck()
    {
    }

    /** The portfolio's time-weighted return of one complete calendar year and the benchmark's price return in it. */
    public record YearReturn(int year, BigDecimal portfolio, Optional<BigDecimal> benchmark)
    {
    }

    /**
     * @param history
     *            the period since the first trade
     * @param funds
     *            the TER of each held fund by instrument, as a fraction; empty when the provider gave none
     * @param benchmarkTer
     *            the benchmark's TER as a fraction
     * @param securitiesValue
     *            today's value of the securities
     */
    public record Input(PeriodResult history, List<Trade> trades, Optional<TaxRate> rate,
                    Map<String, Optional<BigDecimal>> funds, Optional<BigDecimal> benchmarkTer, List<YearReturn> years,
                    Optional<BenchmarkPrices> prices, BigDecimal securitiesValue)
    {
        public Input
        {
            Objects.requireNonNull(history);
            trades = List.copyOf(trades);
            funds = Map.copyOf(funds);
            years = List.copyOf(years);
        }
    }

    /** Fees and taxes on realized gains per year since the first trade, and the yearly running-cost difference. */
    public record Cost(BigDecimal fees, BigDecimal taxes, BigDecimal running, BigDecimal total, BigDecimal share,
                    List<String> unknownTer, double years)
    {
    }

    /** The yearly excess returns, their mean, tracking error, information ratio and the years needed at 95 %. */
    public record Evidence(List<YearReturn> years, Optional<Double> mean, Optional<Double> trackingError,
                    Optional<Double> informationRatio, Optional<Double> yearsNeeded)
    {
        public boolean tooShort()
        {
            return mean.isEmpty();
        }

        /** Whether the measured years exceed the years needed to tell the mean from zero. */
        public boolean distinguishable()
        {
            return yearsNeeded.map(n -> n <= years.size()).orElse(false);
        }
    }

    /**
     * Keeping a fund against switching to the benchmark: the tax a sale today would cost, the yearly running-cost
     * difference, and per horizon the excess per year above which keeping does better.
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

    public record Result(Cost cost, Evidence evidence, Optional<Range> range, List<Switch> switches, List<Sale> sales,
                    List<Drag> drags)
    {
        /** The hurdle: the excess per year the strategy needs to cover its cost of activity, as a fraction. */
        public BigDecimal hurdle()
        {
            return cost.share();
        }
    }

    public static Result evaluate(Input in)
    {
        var lots = openLots(in.trades());
        var range = in.prices().flatMap(StrategyCheck::range);
        return new Result(cost(in), evidence(in.years()), range, switches(in), sales(in, lots), drags(in, range));
    }

    // ---- cost of activity (design D2)

    static Cost cost(Input in)
    {
        var period = in.history().period();
        var years = Math.max(ChronoUnit.DAYS.between(period.opening(), period.closing()) / 365.25, 1.0 / 365.25);
        var fees = BigDecimal.ZERO;
        var realized = BigDecimal.ZERO;
        for (var item : in.history().instruments())
        {
            var perf = item.performance();
            fees = fees.add(perf.expenses().map(e -> e.fees()).orElse(BigDecimal.ZERO));
            realized = realized.add(perf.gains().map(g -> g.realizedCapitalGains()).orElse(BigDecimal.ZERO)
                            .max(BigDecimal.ZERO));
        }
        var rate = in.rate().map(TaxRate::rate).orElse(BigDecimal.ZERO);
        var y = BigDecimal.valueOf(years);
        var feesPerYear = fees.divide(y, MC);
        var taxesPerYear = rate.multiply(realized).divide(y, MC);
        var running = BigDecimal.ZERO;
        var unknown = new ArrayList<String>();
        for (var item : in.history().instruments())
        {
            if (!in.funds().containsKey(item.uuid()))
                continue;
            var ter = in.funds().get(item.uuid());
            var value = value(item);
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
        return new Cost(feesPerYear, taxesPerYear, running, total, share, List.copyOf(unknown), years);
    }

    private static BigDecimal value(PerformanceAnalysis.InstrumentResult item)
    {
        return item.performance().valuation().map(v -> v.closingValue()).orElse(BigDecimal.ZERO);
    }

    // ---- evidence (design D3)

    static Evidence evidence(List<YearReturn> years)
    {
        var used = years.stream().filter(y -> y.benchmark().isPresent()).toList();
        if (used.size() < 3)
            return new Evidence(used, Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty());
        var excess = used.stream().mapToDouble(y -> y.portfolio().subtract(y.benchmark().get()).doubleValue()).toArray();
        double mean = 0;
        for (var x : excess)
            mean += x;
        mean /= excess.length;
        double sum = 0;
        for (var x : excess)
            sum += (x - mean) * (x - mean);
        var sd = Math.sqrt(sum / (excess.length - 1));
        if (sd == 0)
            return new Evidence(used, Optional.of(mean), Optional.of(sd), Optional.empty(), Optional.empty());
        var ir = mean / sd;
        var needed = ir == 0 ? Double.POSITIVE_INFINITY : Math.pow(Z95 / ir, 2);
        return new Evidence(used, Optional.of(mean), Optional.of(sd), Optional.of(ir), Optional.of(needed));
    }

    // ---- keep or switch (design D4)

    static List<Switch> switches(Input in)
    {
        var rate = in.rate().map(TaxRate::rate).orElse(BigDecimal.ZERO);
        var out = new ArrayList<Switch>();
        for (var item : in.history().instruments())
        {
            if (!in.funds().containsKey(item.uuid()))
                continue;
            var value = value(item);
            if (value.signum() <= 0)
                continue;
            var unrealized = item.performance().gains().map(g -> g.unrealizedCapitalGains()).orElse(BigDecimal.ZERO);
            var tax = rate.multiply(unrealized.max(BigDecimal.ZERO));
            var cost = in.funds().get(item.uuid()).flatMap(t -> in.benchmarkTer().map(t::subtract));
            var breakEven = new java.util.LinkedHashMap<Integer, BigDecimal>();
            for (var h : HORIZONS)
            {
                // keeping does better when the fund's yearly excess after its own costs exceeds this
                var b = tax.divide(value.multiply(BigDecimal.valueOf(h)), MC);
                breakEven.put(h, cost.map(b::subtract).orElse(b));
            }
            out.add(new Switch(item.uuid(), item.performance().name(), value, tax, cost, breakEven));
        }
        out.sort(Comparator.comparing(Switch::value).reversed());
        return out;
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
