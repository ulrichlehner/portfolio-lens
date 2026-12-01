package io.portfoliolens.page;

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
 * @param taxRate
 *            the rate of the comparison after taxes, set or inferred; empty when neither applies
 */
public record PerformanceInput(State state, Optional<String> failure, String reportingCurrency, List<Period> periods,
                List<PeriodResult> results, BenchmarkState benchmarkState, Optional<LocalDate> benchmarkLastPriceDate,
                List<PeriodBenchmark> benchmarks, List<OpenLotBenchmark> openLots, int tradeWarnings,
                Optional<String> benchmarkId, Optional<io.portfoliolens.core.TaxRate> taxRate)
{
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
        Objects.requireNonNull(taxRate);
        periods = List.copyOf(periods);
        results = List.copyOf(results);
        benchmarks = List.copyOf(benchmarks);
        openLots = List.copyOf(openLots);
    }

    /** A result without periods: no trades, or a failure with its reason. */
    public static PerformanceInput without(State state, Optional<String> failure, String reportingCurrency,
                    BenchmarkState benchmarkState, Optional<LocalDate> lastPriceDate, Optional<String> benchmarkId)
    {
        return new PerformanceInput(state, failure, reportingCurrency, List.of(), List.of(), benchmarkState,
                        lastPriceDate, List.of(), List.of(), 0, benchmarkId, Optional.empty());
    }

    /** The most instruments of any period, for the log. */
    public int instrumentCount()
    {
        return results.stream().mapToInt(r -> r.instruments().size()).max().orElse(0);
    }
}
