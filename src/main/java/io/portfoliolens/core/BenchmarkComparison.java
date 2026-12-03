package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.MathContext;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import io.portfoliolens.core.PerformanceAnalysis.InstrumentResult;
import io.portfoliolens.core.PerformanceAnalysis.LotWindow;
import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.source.PpModel.Trade;
import io.portfoliolens.source.PpModel.Trades;

/**
 * Compares the portfolio, its instruments and its open lots with the benchmark. Returns and excess returns
 * are fractions (0.015 is 1.5 percentage points); money is in the reporting currency. Anything the benchmark
 * cannot define for a window is empty, never zero. Pure calculation, no I/O.
 *
 * A window that starts with a purchase opens at the end of the day before the purchase, like a period that
 * opens at the end of the day before it starts. A window carried in from the period opens on the period's
 * opening date.
 */
public final class BenchmarkComparison
{
    private BenchmarkComparison()
    {
    }

    /**
     * @param benchmarkReturn
     *            the benchmark return over the instrument's holding window
     * @param excessReturn
     *            the instrument's time-weighted return, which PP calculates before taxes, less the benchmark return
     * @param moneyExcess
     *            the money excess before taxes: the contribution with the instrument's taxes added back, less
     *            what the benchmark would have earned on the capital of each lot over its window; empty when no lot
     *            has a defined benchmark return or the instrument is incomplete (change fair-benchmark, D1)
     * @param partial
     *            some lot of the instrument could not be compared, so {@code moneyExcess} covers only
     *            part of the contribution
     * @param beforeTax
     *            the contribution with the instrument's taxes added back
     * @param earned
     *            what the benchmark would have earned on the compared lots
     * @param capital
     *            the capital of the compared lots
     * @param taxes
     *            the taxes the instrument paid in the period
     * @param unrealized
     *            the instrument's unrealized gains of the period, which a sale today would realize
     * @param taxBase
     *            its realized gains and dividends of the period, the income its taxes stand against
     */
    public record InstrumentBenchmark(String uuid, Optional<BigDecimal> benchmarkReturn,
                    Optional<BigDecimal> excessReturn, Optional<BigDecimal> moneyExcess, boolean partial,
                    BigDecimal beforeTax, BigDecimal earned, BigDecimal capital, BigDecimal taxes, BigDecimal unrealized,
                    BigDecimal taxBase)
    {
        public InstrumentBenchmark(String uuid, Optional<BigDecimal> benchmarkReturn, Optional<BigDecimal> excessReturn,
                        Optional<BigDecimal> moneyExcess, boolean partial, BigDecimal beforeTax, BigDecimal earned,
                        BigDecimal capital, BigDecimal taxes, BigDecimal unrealized)
        {
            this(uuid, benchmarkReturn, excessReturn, moneyExcess, partial, beforeTax, earned, capital, taxes, unrealized,
                            BigDecimal.ZERO);
        }

        public InstrumentBenchmark(String uuid, Optional<BigDecimal> benchmarkReturn, Optional<BigDecimal> excessReturn,
                        Optional<BigDecimal> moneyExcess, boolean partial)
        {
            this(uuid, benchmarkReturn, excessReturn, moneyExcess, partial, BigDecimal.ZERO, BigDecimal.ZERO,
                            BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO);
        }

        /** Whether every lot of the instrument was compared, so it counts for the portfolio comparison. */
        public boolean comparedInFull()
        {
            return moneyExcess.isPresent() && !partial;
        }
    }

    /**
     * The portfolio against the benchmark before taxes and after fees, in money, over the instruments compared in
     * full (change fair-benchmark, D1, D2).
     *
     * @param beforeTax
     *            what those instruments earned, with their taxes added back
     * @param earned
     *            what the same capital would have earned in the benchmark over the same lot windows
     * @param capital
     *            the average capital of the account that mirrors their cash flows (change trade-mirror, design D3)
     * @param comparedWeight
     *            the weight of the compared instruments, each the larger of its opening and closing value (design D5)
     * @param totalWeight
     *            the weight of every instrument of the period, for the coverage
     * @param taxesPaid
     *            the taxes those instruments paid in the period
     * @param unrealized
     *            their unrealized gains of the period
     * @param leftOut
     *            the number of instruments left out per reason
     */
    public record BeforeTax(BigDecimal beforeTax, BigDecimal earned, BigDecimal capital, BigDecimal comparedWeight,
                    BigDecimal totalWeight, BigDecimal taxesPaid, BigDecimal unrealized, List<TaxItem> items,
                    Map<TradeMirror.Exclusion, Integer> leftOut)
    {
        public BeforeTax
        {
            items = List.copyOf(items);
            leftOut = Map.copyOf(leftOut);
        }

        /** Weighed by the capital itself, with nothing left out by reason. */
        public BeforeTax(BigDecimal beforeTax, BigDecimal earned, BigDecimal capital, BigDecimal totalWeight,
                        BigDecimal taxesPaid, BigDecimal unrealized, List<TaxItem> items)
        {
            this(beforeTax, earned, capital, capital, totalWeight, taxesPaid, unrealized, items, Map.of());
        }

        public BeforeTax(BigDecimal beforeTax, BigDecimal earned, BigDecimal capital, BigDecimal totalWeight)
        {
            this(beforeTax, earned, capital, totalWeight, BigDecimal.ZERO, BigDecimal.ZERO, List.of());
        }


        /**
         * The tax a sale today would cost: per instrument, the rate times its unrealized gains, less the taxes it
         * already paid beyond what its realized gains and dividends explain, which were prepaid on that unrealized
         * income (for example on deemed income of an accumulating fund). Never below zero per instrument.
         */
        BigDecimal liquidationTax(BigDecimal rate)
        {
            var total = BigDecimal.ZERO;
            for (var i : items)
                total = total.add(saleTax(rate, i.taxes(), i.base(), i.unrealized()));
            return total;
        }

        /**
         * Both sides as if sold on the valuation date (change after-tax-comparison, design D1): the portfolio's
         * earnings before taxes less the taxes paid and the tax on its unrealized gains, against the benchmark's
         * earnings less the tax on them. Losses offset gains within the period on each side.
         */
        public AfterTax afterTax(BigDecimal rate)
        {
            return afterTax(rate, true);
        }

        /**
         * As above. Over the whole history the portfolio's actual taxes count. In a shorter period, taxes paid in it
         * partly belong to gains of earlier years, so the portfolio is taxed like the benchmark: the rate times its
         * positive earnings of the period (realized gains, dividends and unrealized gains), losses offsetting gains.
         */
        public AfterTax afterTax(BigDecimal rate, boolean wholeHistory)
        {
            if (!wholeHistory)
            {
                var earnings = BigDecimal.ZERO;
                for (var i : items)
                    earnings = earnings.add(i.base()).add(i.unrealized());
                var tax = rate.multiply(earnings.max(BigDecimal.ZERO));
                var benchmarkNet = earned.subtract(rate.multiply(earned.max(BigDecimal.ZERO)));
                return new AfterTax(beforeTax.subtract(tax), benchmarkNet, capital);
            }
            var portfolio = beforeTax.subtract(taxesPaid).subtract(liquidationTax(rate));
            var benchmark = earned.subtract(rate.multiply(earned.max(BigDecimal.ZERO)));
            return new AfterTax(portfolio, benchmark, capital);
        }

        public BigDecimal difference()
        {
            return beforeTax.subtract(earned);
        }

        /** The step from before to after taxes on the liquidation basis, over the whole history (design D6). */
        public TaxStep taxStep(BigDecimal rate)
        {
            return new TaxStep(difference(), taxesPaid, liquidationTax(rate), rate.multiply(earned.max(BigDecimal.ZERO)));
        }

        /** The portfolio's earnings as a return on the compared capital. */
        public BigDecimal portfolioReturn()
        {
            return beforeTax.divide(capital, MathContext.DECIMAL64);
        }

        /** The benchmark's earnings as a return on the same capital. */
        public BigDecimal benchmarkReturn()
        {
            return earned.divide(capital, MathContext.DECIMAL64);
        }

        /** The compared share of the instruments' weight, from 0 to 1. */
        public BigDecimal coverage()
        {
            return totalWeight.signum() == 0 ? BigDecimal.ONE
                            : comparedWeight.min(totalWeight).divide(totalWeight, MathContext.DECIMAL64);
        }
    }

    /**
     * @param portfolioReturn
     *            PP's time-weighted return of the portfolio for the period, after taxes and fees
     * @param excess
     *            the portfolio's return before taxes less the benchmark return, as a fraction (change
     *            benchmark-best-practice, D1)
     * @param portfolioBeforeTax
     *            the portfolio's time-weighted return before taxes and after fees (design D3)
     */
    public record PeriodBenchmark(Period period, Optional<BigDecimal> portfolioReturn,
                    Optional<BigDecimal> benchmarkReturn, Optional<BigDecimal> excess,
                    List<InstrumentBenchmark> instruments, Optional<BeforeTax> beforeTax,
                    Optional<BigDecimal> portfolioBeforeTax)
    {
        public PeriodBenchmark
        {
            instruments = List.copyOf(instruments);
        }

        public PeriodBenchmark(Period period, Optional<BigDecimal> portfolioReturn, Optional<BigDecimal> benchmarkReturn,
                        Optional<BigDecimal> excess, List<InstrumentBenchmark> instruments, Optional<BeforeTax> beforeTax)
        {
            this(period, portfolioReturn, benchmarkReturn, excess, instruments, beforeTax, portfolioReturn);
        }

        public PeriodBenchmark(Period period, Optional<BigDecimal> portfolioReturn, Optional<BigDecimal> benchmarkReturn,
                        Optional<BigDecimal> excess, List<InstrumentBenchmark> instruments)
        {
            this(period, portfolioReturn, benchmarkReturn, excess, instruments, Optional.empty());
        }
    }

    /**
     * The step from the money excess before taxes to the one after taxes since the first trade (design D6).
     *
     * @param paid
     *            the taxes the portfolio paid
     * @param sale
     *            the tax a sale today would add for the portfolio
     * @param benchmark
     *            the tax the benchmark would owe at a sale today
     */
    public record TaxStep(BigDecimal before, BigDecimal paid, BigDecimal sale, BigDecimal benchmark)
    {
        /** The portfolio's extra taxes against the benchmark; negative when it owes less. */
        public BigDecimal extra()
        {
            return paid.add(sale).subtract(benchmark);
        }

        public BigDecimal after()
        {
            return before.subtract(extra());
        }
    }

    /**
     * @param currentValue
     *            the exit value PP reports for an open lot
     * @param lotReturn
     *            current value over entry value less one
     * @param benchmarkReturn
     *            the benchmark from the purchase to the valuation date
     * @param moneyDifference
     *            current value less the entry amount grown by the benchmark return
     */
    public record OpenLotBenchmark(String instrumentUuid, String instrumentName, LocalDate start, BigDecimal shares,
                    BigDecimal entryValue, BigDecimal currentValue, BigDecimal lotReturn,
                    Optional<BigDecimal> benchmarkReturn, Optional<BigDecimal> excessReturn,
                    Optional<BigDecimal> moneyDifference, boolean shortHolding)
    {
    }

    /**
     * The tax a sale today would cost for one instrument: the rate times its unrealized gains, less the taxes it paid
     * beyond what its realized gains and dividends explain, which were prepaid on that unrealized income (for example
     * on deemed income of an accumulating fund). Never below zero.
     *
     * @param taxes
     *            the taxes the instrument paid
     * @param base
     *            its realized gains and dividends, the income those taxes stand against
     * @param unrealized
     *            its unrealized gains
     */
    public static BigDecimal saleTax(BigDecimal rate, BigDecimal taxes, BigDecimal base, BigDecimal unrealized)
    {
        var prepaid = taxes.subtract(rate.multiply(base.max(BigDecimal.ZERO))).max(BigDecimal.ZERO);
        return rate.multiply(unrealized.max(BigDecimal.ZERO)).subtract(prepaid).max(BigDecimal.ZERO);
    }

    /** The date at which the benchmark window of a lot opens. */
    static LocalDate opening(LocalDate start, boolean startedInPeriod)
    {
        return startedInPeriod ? start.minusDays(1) : start;
    }

    public static PeriodBenchmark compare(PeriodResult result, BenchmarkPrices prices)
    {
        return compare(result, prices, Optional.empty());
    }

    /**
     * The period against the benchmark before taxes on both sides (change benchmark-best-practice, D1): the
     * portfolio's return linked from the monthly intervals when they cover the period, else the period's own return
     * with its taxes added back over its average capital.
     */
    public static PeriodBenchmark compare(PeriodResult result, BenchmarkPrices prices, Optional<MonthlyReturns> monthly)
    {
        return compare(result, prices, monthly, Map.of());
    }

    /**
     * As above, with the instruments' dated dividends per uuid, which leave the benchmark account on their dates (change
     * trade-mirror, design D4). The portfolio in money comes from the account that mirrors the instruments' cash flows.
     */
    public static PeriodBenchmark compare(PeriodResult result, BenchmarkPrices prices, Optional<MonthlyReturns> monthly,
                    Map<String, List<TradeMirror.Dividend>> dividends)
    {
        var period = result.period();
        var benchmark = prices.returnBetween(period.opening(), period.closing());
        var portfolio = result.performance().ttwror();
        var beforeTax = monthly.flatMap(m -> m.beforeTax(period.opening(), period.closing()))
                        .or(() -> periodBeforeTax(result.performance()));
        var excess = benchmark.flatMap(b -> beforeTax.map(p -> p.subtract(b)));
        var instruments = new ArrayList<InstrumentBenchmark>();
        for (var instrument : result.instruments())
            instruments.add(instrument(instrument, prices));
        return new PeriodBenchmark(period, portfolio, benchmark, excess, instruments,
                        beforeTax(TradeMirror.of(result, dividends, prices)),
                        beforeTax);
    }

    /**
     * The comparison since the first trade when it opens on a later comparison start (change comparison-start, design
     * D1, D3): the period and its returns stay those of the whole history, where the yardstick has no return, so the
     * period's own figures and tiles are unchanged; the money comparison and the instruments come from the compared
     * window, in which every lot held on the comparison start counts with its value on that day.
     */
    public static PeriodBenchmark since(PeriodBenchmark whole, PeriodBenchmark compared)
    {
        return new PeriodBenchmark(whole.period(), whole.portfolioReturn(), whole.benchmarkReturn(), whole.excess(),
                        compared.instruments(), compared.beforeTax(), whole.portfolioBeforeTax());
    }

    /** A period's return with its taxes added back over its average capital (design D3). */
    static Optional<BigDecimal> periodBeforeTax(io.portfoliolens.source.PpModel.Performance performance)
    {
        var b = performance.breakdown();
        return new MonthlyReturns.Interval(performance.openingDate(), performance.closingDate(), performance.ttwror(),
                        b.openingValue(), b.netDeposits(), b.taxes()).beforeTax();
    }

    /**
     * One instrument's part of the tax: the taxes it paid in the period, its realized gains and dividends, and its
     * unrealized gains of the period.
     */
    public record TaxItem(BigDecimal taxes, BigDecimal base, BigDecimal unrealized)
    {
    }

    /** The portfolio and the benchmark after taxes on the liquidation basis, in money and on the same capital. */
    public record AfterTax(BigDecimal portfolio, BigDecimal benchmark, BigDecimal capital)
    {
        public BigDecimal difference()
        {
            return portfolio.subtract(benchmark);
        }

        public BigDecimal portfolioReturn()
        {
            return portfolio.divide(capital, MathContext.DECIMAL64);
        }

        public BigDecimal benchmarkReturn()
        {
            return benchmark.divide(capital, MathContext.DECIMAL64);
        }
    }

    /**
     * The compared instruments against the account that mirrors their cash flows (change trade-mirror, design D6): their
     * earnings with their taxes added back against the account's earnings, both on the account's average capital. Fees
     * stay in. Empty when no instrument is compared or the average capital is not positive.
     */
    static Optional<BeforeTax> beforeTax(TradeMirror.Mirror mirror)
    {
        var account = mirror.account();
        if (mirror.compared().isEmpty() || account.averageCapital().signum() <= 0)
            return Optional.empty();
        var beforeTax = BigDecimal.ZERO;
        var taxes = BigDecimal.ZERO;
        var unrealized = BigDecimal.ZERO;
        var items = new ArrayList<TaxItem>();
        for (var compared : mirror.compared())
        {
            var i = compared.instrument();
            items.add(new TaxItem(taxes(i), taxBase(i), unrealized(i)));
            beforeTax = beforeTax.add(i.contribution()).add(taxes(i));
            taxes = taxes.add(taxes(i));
            unrealized = unrealized.add(unrealized(i));
        }
        return Optional.of(new BeforeTax(beforeTax, account.earnings(), account.averageCapital(), mirror.comparedWeight(),
                        mirror.totalWeight(), taxes, unrealized, items, mirror.leftOut()));
    }

    private static BigDecimal taxes(InstrumentResult instrument)
    {
        return instrument.performance().expenses().map(e -> e.taxes()).orElse(BigDecimal.ZERO);
    }

    private static BigDecimal unrealized(InstrumentResult instrument)
    {
        return instrument.performance().gains().map(g -> g.unrealizedCapitalGains()).orElse(BigDecimal.ZERO);
    }

    /** The instrument's realized gains and dividends, the income its taxes stand against. */
    private static BigDecimal taxBase(InstrumentResult instrument)
    {
        return instrument.performance().gains().map(g -> g.realizedCapitalGains()).orElse(BigDecimal.ZERO)
                        .add(instrument.performance().income().map(i -> i.dividends()).orElse(BigDecimal.ZERO));
    }

    static InstrumentBenchmark instrument(InstrumentResult instrument, BenchmarkPrices prices)
    {
        var included = instrument.lots().stream().filter(LotWindow::included).toList();
        if (instrument.incomplete() || instrument.holdingWindow().isEmpty())
            return new InstrumentBenchmark(instrument.uuid(), Optional.empty(), Optional.empty(), Optional.empty(),
                            false);

        var windowOpening = included.stream().map(l -> opening(l.start(), l.startedInPeriod()))
                        .min(LocalDate::compareTo).orElseThrow();
        var windowClosing = instrument.holdingWindow().orElseThrow().end();
        var benchmark = prices.returnBetween(windowOpening, windowClosing);
        var own = instrument.performance().timeWeighted().flatMap(t -> t.ttwror());

        var earned = BigDecimal.ZERO;
        var capital = BigDecimal.ZERO;
        boolean any = false;
        boolean partial = instrument.lots().stream().anyMatch(l -> !l.included());
        for (var lot : included)
        {
            var lotReturn = prices.returnBetween(opening(lot.start(), lot.startedInPeriod()), lot.end());
            if (lotReturn.isEmpty())
            {
                partial = true;
                continue;
            }
            any = true;
            earned = earned.add(lot.capital().orElseThrow().multiply(lotReturn.get()));
            capital = capital.add(lot.capital().orElseThrow());
        }
        // before taxes: the instrument's taxes are added back, fees stay in (change fair-benchmark, D1)
        var taxes = taxes(instrument);
        var beforeTax = instrument.contribution().add(taxes);
        // PP calculates an instrument's time-weighted return without its taxes, so it is already before taxes and
        // after fees, the basis of the comparison (change instrument-return-basis)
        var excessReturn = benchmark.flatMap(b -> own.map(o -> o.subtract(b)));
        var money = any ? Optional.of(beforeTax.subtract(earned)) : Optional.<BigDecimal>empty();
        var unrealized = unrealized(instrument);
        var taxBase = taxBase(instrument);
        return new InstrumentBenchmark(instrument.uuid(), benchmark, excessReturn, money, any && partial, beforeTax,
                        earned, capital, taxes, unrealized, taxBase);
    }

    /**
     * The open lots that have an entry and a current value, compared with the same entry amount in the
     * benchmark from the purchase to the valuation date. Short and closed trades are left out.
     */
    public static List<OpenLotBenchmark> openLots(Trades trades, BenchmarkPrices prices, LocalDate valuationDate)
    {
        var result = new ArrayList<OpenLotBenchmark>();
        for (var trade : trades.items())
            lot(trade, prices, valuationDate).ifPresent(result::add);
        return result;
    }

    private static Optional<OpenLotBenchmark> lot(Trade trade, BenchmarkPrices prices, LocalDate valuationDate)
    {
        if (!trade.isLong() || trade.end().isPresent() || trade.entryValue().isEmpty()
                        || trade.exitValue().isEmpty() || trade.entryValue().get().signum() <= 0)
            return Optional.empty();
        var start = trade.start().toLocalDate();
        if (start.isAfter(valuationDate))
            return Optional.empty();
        var entry = trade.entryValue().get();
        var current = trade.exitValue().get();
        var lotReturn = current.divide(entry, MathContext.DECIMAL64).subtract(BigDecimal.ONE);
        var benchmark = prices.returnBetween(opening(start, true), valuationDate);
        var excess = benchmark.map(b -> lotReturn.subtract(b));
        var difference = benchmark.map(b -> current.subtract(entry.multiply(BigDecimal.ONE.add(b))));
        boolean shortHolding = ChronoUnit.DAYS.between(start, valuationDate) < PerformanceAnalysis.SHORT_HOLDING_DAYS;
        return Optional.of(new OpenLotBenchmark(trade.instrumentUuid(), trade.instrumentName(), start,
                        trade.shares(), entry, current, lotReturn, benchmark, excess, difference, shortHolding));
    }
}
