package io.portfoliolens.core;

import java.math.BigDecimal;
import java.math.MathContext;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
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
     *            the instrument's time-weighted return less the benchmark return
     * @param moneyExcess
     *            contribution less what the benchmark would have earned on the capital of each lot over its
     *            window, empty when no lot has a defined benchmark return or the instrument is incomplete
     * @param partial
     *            some lot of the instrument could not be compared, so {@code moneyExcess} covers only
     *            part of the contribution
     */
    public record InstrumentBenchmark(String uuid, Optional<BigDecimal> benchmarkReturn,
                    Optional<BigDecimal> excessReturn, Optional<BigDecimal> moneyExcess, boolean partial)
    {
    }

    /**
     * @param portfolioReturn
     *            PP's time-weighted return of the portfolio for the period
     * @param excess
     *            portfolio return less benchmark return, as a fraction
     */
    public record PeriodBenchmark(Period period, Optional<BigDecimal> portfolioReturn,
                    Optional<BigDecimal> benchmarkReturn, Optional<BigDecimal> excess,
                    List<InstrumentBenchmark> instruments)
    {
        public PeriodBenchmark
        {
            instruments = List.copyOf(instruments);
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

    /** The date at which the benchmark window of a lot opens. */
    static LocalDate opening(LocalDate start, boolean startedInPeriod)
    {
        return startedInPeriod ? start.minusDays(1) : start;
    }

    public static PeriodBenchmark compare(PeriodResult result, BenchmarkPrices prices)
    {
        var period = result.period();
        var benchmark = prices.returnBetween(period.opening(), period.closing());
        var portfolio = result.performance().ttwror();
        var excess = benchmark.flatMap(b -> portfolio.map(p -> p.subtract(b)));
        var instruments = new ArrayList<InstrumentBenchmark>();
        for (var instrument : result.instruments())
            instruments.add(instrument(instrument, prices));
        return new PeriodBenchmark(period, portfolio, benchmark, excess, instruments);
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
        var excessReturn = benchmark.flatMap(b -> own.map(o -> o.subtract(b)));

        var earned = BigDecimal.ZERO;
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
        }
        var money = any ? Optional.of(instrument.contribution().subtract(earned)) : Optional.<BigDecimal>empty();
        return new InstrumentBenchmark(instrument.uuid(), benchmark, excessReturn, money, any && partial);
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
