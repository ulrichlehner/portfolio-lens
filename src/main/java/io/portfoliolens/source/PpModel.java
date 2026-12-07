package io.portfoliolens.source;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/** The parts of PP REST v1 responses that Lens reads. Unknown fields are ignored when parsing. */
public final class PpModel
{
    private PpModel()
    {
    }

    public record ApiVersion(String apiVersion, Optional<String> applicationVersion)
    {
        /** The major version number, or -1 when it cannot be read. */
        public int major()
        {
            try
            {
                return Integer.parseInt(apiVersion.split("\\.", 2)[0]);
            }
            catch (NumberFormatException e)
            {
                return -1;
            }
        }
    }

    /** An enabled file. The path is never shown on the page or logged. */
    public record PpFile(String id, Optional<String> alias, String label, String path)
    {
        @Override
        public String toString()
        {
            return "PpFile[id=" + id + ", alias=" + alias.orElse("") + "]";
        }
    }

    public record MonetaryValue(BigDecimal value, String currency)
    {
    }

    public record Price(BigDecimal value, String currency, Optional<LocalDate> date)
    {
    }

    /** Holding types Lens knows; the set is open in PP, other values stay as text. */
    public static final String INSTRUMENT = "instrument";
    public static final String CASH_ACCOUNT = "cash-account";

    public record Holding(String type, String uuid, String name, Optional<BigDecimal> shares, Optional<Price> price,
                    MonetaryValue valuation, BigDecimal weight, Optional<MonetaryValue> localValuation)
    {
        public boolean isInstrument()
        {
            return INSTRUMENT.equals(type);
        }

        public boolean isCashAccount()
        {
            return CASH_ACCOUNT.equals(type);
        }
    }

    public record Holdings(LocalDate date, String reportingCurrency, MonetaryValue totalAssets, List<Holding> items)
    {
        public Holdings
        {
            Objects.requireNonNull(date);
            items = List.copyOf(items);
        }
    }

    public record Instrument(String uuid, String name, Optional<String> currencyCode, Optional<String> isin,
                    Optional<String> wkn, Optional<String> tickerSymbol)
    {
    }

    /**
     * The value change of a period as PP reports it. All amounts are in the reporting currency; fees and
     * taxes are negative, so the fields add up to the closing value.
     */
    public record PerformanceBreakdown(BigDecimal openingValue, BigDecimal unrealizedCapitalGains,
                    BigDecimal realizedCapitalGains, BigDecimal income, BigDecimal fees, BigDecimal taxes,
                    BigDecimal currencyGains, BigDecimal netDeposits, BigDecimal closingValue)
    {
        /** The performance-driven change: closing value less opening value and net deposits. */
        public BigDecimal performanceChange()
        {
            return closingValue.subtract(openingValue).subtract(netDeposits);
        }
    }

    /** Returns that PP cannot define are empty, never zero. */
    public record Performance(LocalDate openingDate, LocalDate closingDate, String reportingCurrency,
                    Optional<BigDecimal> ttwror, Optional<BigDecimal> irr, PerformanceBreakdown breakdown)
    {
    }

    /** Amounts in the reporting currency of the enclosing {@link InstrumentPerformances}. */
    public record InstrumentValuation(BigDecimal shares, BigDecimal openingValue, BigDecimal closingValue,
                    BigDecimal periodCostBasis)
    {
    }

    public record InstrumentGains(BigDecimal realizedCapitalGains, BigDecimal realizedCurrencyComponent,
                    BigDecimal unrealizedCapitalGains, BigDecimal unrealizedCurrencyComponent)
    {
    }

    public record InstrumentIncome(BigDecimal dividends, int dividendCount, Optional<LocalDate> lastDividend)
    {
    }

    /** Fees and taxes are positive magnitudes here. */
    public record InstrumentExpenses(BigDecimal fees, BigDecimal taxes)
    {
        /** Fees and taxes together: the costs of an instrument in a period. */
        public BigDecimal costs()
        {
            return fees.add(taxes);
        }
    }

    public record InstrumentMoneyWeighted(Optional<BigDecimal> irr)
    {
    }

    public record InstrumentTimeWeighted(Optional<BigDecimal> ttwror, Optional<BigDecimal> ttwrorAnnualized)
    {
    }

    public record InstrumentRisk(Optional<BigDecimal> volatility, Optional<BigDecimal> semiVolatility,
                    Optional<BigDecimal> maxDrawdown, int longestDrawdownDays)
    {
    }

    /** One instrument's performance; a metric group PP did not send is empty. */
    public record InstrumentPerformance(String uuid, String name, String currencyCode,
                    Optional<InstrumentValuation> valuation, Optional<InstrumentGains> gains,
                    Optional<InstrumentIncome> income, Optional<InstrumentExpenses> expenses,
                    Optional<InstrumentMoneyWeighted> moneyWeighted, Optional<InstrumentTimeWeighted> timeWeighted,
                    Optional<InstrumentRisk> risk)
    {
    }

    public record InstrumentPerformances(LocalDate openingDate, LocalDate closingDate, String reportingCurrency,
                    List<InstrumentPerformance> items)
    {
        public InstrumentPerformances
        {
            items = List.copyOf(items);
        }
    }

    public static final String TRADE_OPEN = "open";
    public static final String TRADE_CLOSED = "closed";
    public static final String TRADE_LONG = "long";
    public static final String TRADE_SHORT = "short";

    /**
     * One trade; with per-lot grouping, one lot. Status and direction keep the text PP sent, so a value
     * Lens does not know is carried along instead of failing. Amounts are in the reporting currency of the
     * enclosing {@link Trades}; entry value, exit value and profit are empty where PP cannot define them
     * (always for a short trade).
     */
    public record Trade(String status, String direction, String instrumentUuid, String instrumentName,
                    LocalDateTime start, Optional<LocalDateTime> end, BigDecimal shares,
                    Optional<BigDecimal> entryValue, Optional<BigDecimal> exitValue, Optional<BigDecimal> profitLoss,
                    Optional<BigDecimal> returnRate, int holdingPeriodDays)
    {
        public boolean isLong()
        {
            return TRADE_LONG.equals(direction);
        }

        public boolean isShort()
        {
            return TRADE_SHORT.equals(direction);
        }
    }

    /** A security PP could not reconcile; it contributes no trades. The code is an open set. */
    public record TradeWarning(String instrumentUuid, String instrumentName, String code)
    {
    }

    public record Trades(String reportingCurrency, LocalDate valuationDate, List<Trade> items,
                    List<TradeWarning> warnings)
    {
        public Trades
        {
            items = List.copyOf(items);
            warnings = List.copyOf(warnings);
        }
    }
}
