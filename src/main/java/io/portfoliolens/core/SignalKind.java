package io.portfoliolens.core;

import java.math.BigDecimal;

/**
 * The review signal kinds with their fixed rules. This is the one place for the kind identifiers (public
 * interface, used in {@code status.json}), the thresholds and the keys of the rule texts; the evaluation and
 * the page both read them from here. Order of the constants is the order on the page.
 */
public enum SignalKind
{
    BEHIND_BENCHMARK("behind-benchmark", Unit.WINDOWS, "2"), //
    BEHIND_PORTFOLIO("behind-portfolio", Unit.PERIODS, "2"), //
    RETURN_FOR_RISK("return-for-risk", Unit.YEARS, "1"), //
    FUND_DUPLICATION("fund-duplication", Unit.FRACTION, "0.5"), //
    HELD_VIA_FUNDS("held-via-funds", Unit.FRACTION, "0.01"), //
    SMALL_POSITION("small-position", Unit.FRACTION, "0.005"), //
    LOT_AT_LOSS("lot-at-loss", Unit.FRACTION, "0.10"), //
    COSTS_VS_RESULT("costs-vs-result", Unit.FRACTION, "0.25");

    /** What the threshold counts. A fraction is shown as a percentage. */
    public enum Unit
    {
        WINDOWS, PERIODS, YEARS, FRACTION
    }

    /** Holdings and lots held for fewer days than this fire no signal. */
    public static final int MIN_HOLDING_DAYS = PerformanceAnalysis.SHORT_HOLDING_DAYS;

    /** A holding window that starts at most this many days after the period opens covers the whole period. */
    public static final int FULL_PERIOD_TOLERANCE_DAYS = 7;

    private final String id;
    private final Unit unit;
    private final BigDecimal threshold;

    SignalKind(String id, Unit unit, String threshold)
    {
        this.id = id;
        this.unit = unit;
        this.threshold = new BigDecimal(threshold);
    }

    /** The identifier in {@code status.json}. */
    public String id()
    {
        return id;
    }

    public Unit unit()
    {
        return unit;
    }

    /** A count, a number of years, or a fraction (0.5 is 50 %), by {@link #unit()}. */
    public BigDecimal threshold()
    {
        return threshold;
    }

    /** The key of the rule text on the page. */
    public String ruleKey()
    {
        return "review.rule." + id;
    }
}
