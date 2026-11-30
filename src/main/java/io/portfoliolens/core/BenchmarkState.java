package io.portfoliolens.core;

/** The state of the benchmark in a run, for the page and the status file. */
public enum BenchmarkState
{
    /** No {@code LENS_BENCHMARK}. */
    NOT_CONFIGURED,
    /** No provider key. */
    NO_KEY,
    /** A key, but no local storage confirmation. */
    NOT_CONFIRMED,
    /** The provider does not state the currency of the price series. */
    UNKNOWN_CURRENCY,
    /** The request failed, was refused or blocked by the budget, and no cache exists. */
    UNAVAILABLE,
    /** The request failed and the cached prices are used; they end on the last price date. */
    STALE,
    /** Prices are current for today. */
    OK
}
