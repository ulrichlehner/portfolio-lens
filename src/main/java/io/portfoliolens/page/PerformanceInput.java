package io.portfoliolens.page;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

import io.portfoliolens.core.BenchmarkComparison.OpenLotBenchmark;
import io.portfoliolens.core.BenchmarkComparison.PeriodBenchmark;
import io.portfoliolens.core.BenchmarkState;
import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;
import io.portfoliolens.core.PerformancePeriods.Period;

/**
 * What the performance section shows, collected by one run (design D7, D8).
 *
 * @param state
 *            whether the periods were read
 * @param failure
 *            a short reason without names or amounts, present only for {@code FAILED}
 * @param reportingCurrency
 *            the currency of every amount
 * @param periods
 *            all four periods in display order, empty without trades or when reading failed; the flag
 *            {@code available} tells which have a result
 * @param results
 *            one result per available period, in the order of {@code periods}
 * @param benchmarkState
 *            the benchmark state of the run
 * @param benchmarkLastPriceDate
 *            the newest price day, present when prices are used
 * @param benchmarks
 *            one comparison per result in the same order; empty without benchmark prices
 * @param openLots
 *            open lots compared with the benchmark; empty without benchmark prices
 * @param tradeWarnings
 *            the number of instruments PP could not reconcile in the trades
 * @param benchmarkId
 *            the identifier of the configured benchmark; empty when the benchmark is turned off
 * @param benchmarkName
 *            the name the provider gives the benchmark, when it gives one
 * @param taxRate
 *            the rate of the comparison after taxes, set or inferred; empty when neither applies
 * @param valuationDate
 *            the holdings valuation date when the periods close earlier on the comparison date, the newest price
 *            day of the yardsticks; empty when they close on the valuation date (change comparison-date)
 * @param comparisonStart
 *            the day the comparisons since the first trade open on when it is after the first trade, the first day
 *            with prices of every yardstick; empty when they open at the first trade (change comparison-start)
 * @param trackingError
 *            the annual tracking error of the monthly returns since the comparison start, the one of the Strategy view;
 *            empty under 36 monthly intervals (change add-excess-levels)
 */
public record PerformanceInput(State state, Optional<String> failure, String reportingCurrency, List<Period> periods,
                List<PeriodResult> results, BenchmarkState benchmarkState, Optional<LocalDate> benchmarkLastPriceDate,
                List<PeriodBenchmark> benchmarks, List<OpenLotBenchmark> openLots, int tradeWarnings,
                Optional<String> benchmarkId, Optional<String> benchmarkName, Optional<io.portfoliolens.core.TaxRate> taxRate,
                Optional<Gold> gold, List<Growth> growth, Optional<LocalDate> valuationDate, Optional<LocalDate> comparisonStart,
                Optional<Double> trackingError, List<PeriodStretches> stretches)
{
    public PerformanceInput(State state, Optional<String> failure, String reportingCurrency, List<Period> periods,
                    List<PeriodResult> results, BenchmarkState benchmarkState, Optional<LocalDate> benchmarkLastPriceDate,
                    List<PeriodBenchmark> benchmarks, List<OpenLotBenchmark> openLots, int tradeWarnings,
                    Optional<String> benchmarkId, Optional<String> benchmarkName, Optional<io.portfoliolens.core.TaxRate> taxRate,
                    Optional<Gold> gold, List<Growth> growth, Optional<LocalDate> valuationDate,
                    Optional<LocalDate> comparisonStart, Optional<Double> trackingError)
    {
        this(state, failure, reportingCurrency, periods, results, benchmarkState, benchmarkLastPriceDate, benchmarks,
                        openLots, tradeWarnings, benchmarkId, benchmarkName, taxRate, gold, growth, valuationDate,
                        comparisonStart, trackingError, List.of());
    }

    /**
     * The money comparison of one stretch of a period (change add-new-page-drove-view, D2).
     *
     * @param difference
     *            the gap before taxes in the stretch: what the portfolio earned minus what the same money earned in
     *            the benchmark
     * @param partial
     *            whether the comparison misses money in this stretch, or the period misses a stretch Portfolio
     *            Performance could not answer
     */
    public record Stretch(io.portfoliolens.core.Stretches.Kind kind, LocalDate opening, LocalDate closing,
                    BigDecimal difference, boolean partial)
    {
        public Stretch
        {
            Objects.requireNonNull(kind);
            Objects.requireNonNull(opening);
            Objects.requireNonNull(closing);
            Objects.requireNonNull(difference);
        }
    }

    /** The stretches of one period, oldest first. */
    public record PeriodStretches(io.portfoliolens.core.PerformancePeriods.Kind kind, List<Stretch> stretches)
    {
        public PeriodStretches
        {
            Objects.requireNonNull(kind);
            stretches = List.copyOf(stretches);
        }
    }

    /** The stretches of a period; empty when it has none. */
    public Optional<List<Stretch>> stretchesOf(io.portfoliolens.core.PerformancePeriods.Kind kind)
    {
        return stretches.stream().filter(s -> s.kind() == kind).findFirst().map(PeriodStretches::stretches);
    }

    public PerformanceInput(State state, Optional<String> failure, String reportingCurrency, List<Period> periods,
                    List<PeriodResult> results, BenchmarkState benchmarkState, Optional<LocalDate> benchmarkLastPriceDate,
                    List<PeriodBenchmark> benchmarks, List<OpenLotBenchmark> openLots, int tradeWarnings,
                    Optional<String> benchmarkId, Optional<String> benchmarkName, Optional<io.portfoliolens.core.TaxRate> taxRate,
                    Optional<Gold> gold, List<Growth> growth, Optional<LocalDate> valuationDate,
                    Optional<LocalDate> comparisonStart)
    {
        this(state, failure, reportingCurrency, periods, results, benchmarkState, benchmarkLastPriceDate, benchmarks,
                        openLots, tradeWarnings, benchmarkId, benchmarkName, taxRate, gold, growth, valuationDate,
                        comparisonStart, Optional.empty(), List.of());
    }

    /**
     * Gold as a second yardstick (change lead-chart-and-gold): its identifier and name, the state of its prices and
     * the comparison per period, on the same basis as the benchmark.
     */
    public record Gold(String id, Optional<String> name, BenchmarkState state, Optional<LocalDate> lastPriceDate,
                    List<PeriodBenchmark> comparisons)
    {
        public Gold
        {
            Objects.requireNonNull(id);
            Objects.requireNonNull(name);
            comparisons = List.copyOf(comparisons);
        }

        /** The comparison of a period, when its prices cover it. */
        public Optional<PeriodBenchmark> of(io.portfoliolens.core.PerformancePeriods.Kind kind)
        {
            return comparisons.stream().filter(c -> c.period().kind() == kind).findFirst();
        }

        /** Gold as the page names it: its name, else its identifier. */
        public String label()
        {
            return name.orElse(id);
        }
    }

    /** The growth of 100 of one period for the lead card chart (change lead-chart-and-gold, D1). */
    public record Growth(io.portfoliolens.core.PerformancePeriods.Kind kind,
                    List<io.portfoliolens.core.MonthlyReturns.GrowthPoint> points)
    {
        public Growth
        {
            points = List.copyOf(points);
        }
    }

    public PerformanceInput(State state, Optional<String> failure, String reportingCurrency, List<Period> periods,
                    List<PeriodResult> results, BenchmarkState benchmarkState, Optional<LocalDate> benchmarkLastPriceDate,
                    List<PeriodBenchmark> benchmarks, List<OpenLotBenchmark> openLots, int tradeWarnings,
                    Optional<String> benchmarkId, Optional<String> benchmarkName, Optional<io.portfoliolens.core.TaxRate> taxRate)
    {
        this(state, failure, reportingCurrency, periods, results, benchmarkState, benchmarkLastPriceDate, benchmarks,
                        openLots, tradeWarnings, benchmarkId, benchmarkName, taxRate, Optional.empty(), List.of());
    }

    public PerformanceInput(State state, Optional<String> failure, String reportingCurrency, List<Period> periods,
                    List<PeriodResult> results, BenchmarkState benchmarkState, Optional<LocalDate> benchmarkLastPriceDate,
                    List<PeriodBenchmark> benchmarks, List<OpenLotBenchmark> openLots, int tradeWarnings,
                    Optional<String> benchmarkId, Optional<String> benchmarkName, Optional<io.portfoliolens.core.TaxRate> taxRate,
                    Optional<Gold> gold, List<Growth> growth)
    {
        this(state, failure, reportingCurrency, periods, results, benchmarkState, benchmarkLastPriceDate, benchmarks,
                        openLots, tradeWarnings, benchmarkId, benchmarkName, taxRate, gold, growth, Optional.empty(),
                        Optional.empty());
    }

    public PerformanceInput(State state, Optional<String> failure, String reportingCurrency, List<Period> periods,
                    List<PeriodResult> results, BenchmarkState benchmarkState, Optional<LocalDate> benchmarkLastPriceDate,
                    List<PeriodBenchmark> benchmarks, List<OpenLotBenchmark> openLots, int tradeWarnings,
                    Optional<String> benchmarkId, Optional<String> benchmarkName, Optional<io.portfoliolens.core.TaxRate> taxRate,
                    Optional<Gold> gold, List<Growth> growth, Optional<LocalDate> valuationDate)
    {
        this(state, failure, reportingCurrency, periods, results, benchmarkState, benchmarkLastPriceDate, benchmarks,
                        openLots, tradeWarnings, benchmarkId, benchmarkName, taxRate, gold, growth, valuationDate,
                        Optional.empty());
    }

    /**
     * The day the periods close on when it is earlier than the valuation date, the last day with prices for the
     * yardsticks; empty when they close on the valuation date (change comparison-date, D4).
     */
    public Optional<LocalDate> comparedUpTo()
    {
        return valuationDate.isEmpty() ? Optional.empty() : periods.stream().map(Period::closing).findFirst();
    }

    /** The growth of a period, empty when it has none. */
    public List<io.portfoliolens.core.MonthlyReturns.GrowthPoint> growthOf(io.portfoliolens.core.PerformancePeriods.Kind kind)
    {
        return growth.stream().filter(g -> g.kind() == kind).findFirst().map(Growth::points).orElse(List.of());
    }

    /** The benchmark as the page names it: its name and identifier, or the identifier alone (change more-periods). */
    public Optional<String> benchmarkLabel()
    {
        return benchmarkId.map(id -> benchmarkName.map(n -> n + " \u00b7 " + id).orElse(id));
    }

    public enum State
    {
        /** At least one period was read. */
        OK,
        /** The file has no trade, so no period applies. */
        NO_TRADES,
        /** PP could not deliver the data; the rest of the page is still written. */
        FAILED
    }

    public PerformanceInput
    {
        Objects.requireNonNull(state);
        Objects.requireNonNull(failure);
        Objects.requireNonNull(reportingCurrency);
        Objects.requireNonNull(benchmarkState);
        Objects.requireNonNull(benchmarkLastPriceDate);
        Objects.requireNonNull(benchmarkId);
        Objects.requireNonNull(benchmarkName);
        Objects.requireNonNull(taxRate);
        periods = List.copyOf(periods);
        results = List.copyOf(results);
        benchmarks = List.copyOf(benchmarks);
        openLots = List.copyOf(openLots);
        Objects.requireNonNull(gold);
        growth = List.copyOf(growth);
        Objects.requireNonNull(valuationDate);
        Objects.requireNonNull(comparisonStart);
        Objects.requireNonNull(trackingError);
        stretches = List.copyOf(stretches);
    }

    /** A result without periods: no trades, or a failure with its reason. */
    public static PerformanceInput without(State state, Optional<String> failure, String reportingCurrency,
                    BenchmarkState benchmarkState, Optional<LocalDate> lastPriceDate, Optional<String> benchmarkId,
                    Optional<String> benchmarkName)
    {
        return new PerformanceInput(state, failure, reportingCurrency, List.of(), List.of(), benchmarkState,
                        lastPriceDate, List.of(), List.of(), 0, benchmarkId, benchmarkName, Optional.empty());
    }

    /** The most instruments of any period, for the log. */
    public int instrumentCount()
    {
        return results.stream().mapToInt(r -> r.instruments().size()).max().orElse(0);
    }
}
