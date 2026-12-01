package io.portfoliolens.page;

import java.math.BigDecimal;
import java.text.MessageFormat;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import io.portfoliolens.core.ReviewSignals;
import io.portfoliolens.core.ReviewSignals.CompanySubject;
import io.portfoliolens.core.ReviewSignals.FundPairSubject;
import io.portfoliolens.core.ReviewSignals.InstrumentSubject;
import io.portfoliolens.core.ReviewSignals.LeftOut;
import io.portfoliolens.core.ReviewSignals.LotSubject;
import io.portfoliolens.core.ReviewSignals.Measure;
import io.portfoliolens.core.ReviewSignals.Metric;
import io.portfoliolens.core.ReviewSignals.NotEvaluated;
import io.portfoliolens.core.ReviewSignals.Signal;
import io.portfoliolens.core.BenchmarkState;
import io.portfoliolens.core.SignalKind;

/**
 * The Review section (design D7): the statement that signals are measurements, every kind in its fixed order
 * with rule and threshold, then its signals or the reason it was not evaluated, and the counts of what was
 * left out. It is rendered on the server and needs no script. A signal states its subject, the measured
 * values with their periods or windows, and the rule it meets; it recommends nothing.
 */
final class ReviewSection
{
    static final String ID = "review";

    /** A chip on a table row: the label of a signal kind and the anchor of the signal in this section. */
    record Chip(String label, String anchor)
    {
    }

    private final ReviewSignals.Result signals;
    private final String currency;
    private final BenchmarkState benchmark;
    private final Map<String, java.time.LocalDate> sold;

    ReviewSection(ReviewSignals.Result signals, String currency, BenchmarkState benchmark)
    {
        this(signals, currency, benchmark, Map.of());
    }

    /** As above, with the sale day of each sold instrument, for the context line of its rows. */
    ReviewSection(ReviewSignals.Result signals, String currency, BenchmarkState benchmark,
                    Map<String, java.time.LocalDate> sold)
    {
        this.sold = Map.copyOf(sold);
        this.signals = signals;
        this.currency = currency;
        this.benchmark = benchmark;
    }

    private static String e(String text)
    {
        return Html.escape(text);
    }

    // ---- texts per kind

    static String label(SignalKind kind)
    {
        return switch (kind)
        {
            case BEHIND_BENCHMARK -> Texts.ReviewLabelBehindBenchmark;
            case BEHIND_PORTFOLIO -> Texts.ReviewLabelBehindPortfolio;
            case RETURN_FOR_RISK -> Texts.ReviewLabelReturnForRisk;
            case FUND_DUPLICATION -> Texts.ReviewLabelFundDuplication;
            case HELD_VIA_FUNDS -> Texts.ReviewLabelHeldViaFunds;
            case SMALL_POSITION -> Texts.ReviewLabelSmallPosition;
            case LOT_AT_LOSS -> Texts.ReviewLabelLotAtLoss;
            case COSTS_VS_RESULT -> Texts.ReviewLabelCostsVsResult;
        };
    }

    private static String rule(SignalKind kind)
    {
        return switch (kind)
        {
            case BEHIND_BENCHMARK -> Texts.ReviewRuleBehindBenchmark;
            case BEHIND_PORTFOLIO -> Texts.ReviewRuleBehindPortfolio;
            case RETURN_FOR_RISK -> Texts.ReviewRuleReturnForRisk;
            case FUND_DUPLICATION -> Texts.ReviewRuleFundDuplication;
            case HELD_VIA_FUNDS -> Texts.ReviewRuleHeldViaFunds;
            case SMALL_POSITION -> Texts.ReviewRuleSmallPosition;
            case LOT_AT_LOSS -> Texts.ReviewRuleLotAtLoss;
            case COSTS_VS_RESULT -> Texts.ReviewRuleCostsVsResult;
        };
    }

    private static String thresholdTemplate(SignalKind kind)
    {
        return switch (kind)
        {
            case BEHIND_BENCHMARK -> Texts.ReviewThresholdBehindBenchmark;
            case BEHIND_PORTFOLIO -> Texts.ReviewThresholdBehindPortfolio;
            case RETURN_FOR_RISK -> Texts.ReviewThresholdReturnForRisk;
            case FUND_DUPLICATION -> Texts.ReviewThresholdFundDuplication;
            case HELD_VIA_FUNDS -> Texts.ReviewThresholdHeldViaFunds;
            case SMALL_POSITION -> Texts.ReviewThresholdSmallPosition;
            case LOT_AT_LOSS -> Texts.ReviewThresholdLotAtLoss;
            case COSTS_VS_RESULT -> Texts.ReviewThresholdCostsVsResult;
        };
    }

    private static String whyTemplate(SignalKind kind)
    {
        return switch (kind)
        {
            case BEHIND_BENCHMARK -> Texts.ReviewWhyBehindBenchmark;
            case BEHIND_PORTFOLIO -> Texts.ReviewWhyBehindPortfolio;
            case RETURN_FOR_RISK -> Texts.ReviewWhyReturnForRisk;
            case FUND_DUPLICATION -> Texts.ReviewWhyFundDuplication;
            case HELD_VIA_FUNDS -> Texts.ReviewWhyHeldViaFunds;
            case SMALL_POSITION -> Texts.ReviewWhySmallPosition;
            case LOT_AT_LOSS -> Texts.ReviewWhyLotAtLoss;
            case COSTS_VS_RESULT -> Texts.ReviewWhyCostsVsResult;
        };
    }

    private String reason(NotEvaluated reason)
    {
        return switch (reason)
        {
            case NO_BENCHMARK -> benchmarkReason();
            case FEWER_THAN_TWO_DECOMPOSED_FUNDS -> Texts.ReviewNotEvaluatedFewFunds;
            case NO_LOOK_THROUGH -> Texts.ReviewNotEvaluatedNoLookThrough;
            case NO_TRADES -> Texts.ReviewNotEvaluatedNoTrades;
            case NO_PERIOD -> Texts.ReviewNotEvaluatedNoPeriod;
            case NO_SECURITIES_VALUE -> Texts.ReviewNotEvaluatedNoSecuritiesValue;
        };
    }

    /** Why there are no benchmark prices, as the Performance view states it. */
    private String benchmarkReason()
    {
        return switch (benchmark)
        {
            case NOT_CONFIGURED -> Texts.ReviewNotEvaluatedBenchmarkNotConfigured;
            case NO_KEY -> Texts.ReviewNotEvaluatedBenchmarkNoKey;
            case NOT_CONFIRMED -> Texts.ReviewNotEvaluatedBenchmarkNotConfirmed;
            case UNKNOWN_CURRENCY -> Texts.ReviewNotEvaluatedBenchmarkUnknownCurrency;
            case UNAVAILABLE -> Texts.ReviewNotEvaluatedBenchmarkUnavailable;
            case STALE, OK -> Texts.ReviewNotEvaluatedNoBenchmark;
        };
    }

    private static String leftOutLabel(LeftOut reason)
    {
        return switch (reason)
        {
            case SHORT_HOLDING -> Texts.ReviewLeftOutShortHolding;
            case RECENT_LOT -> Texts.ReviewLeftOutRecentLot;
            case RECENT_PURCHASE -> Texts.ReviewLeftOutRecentPurchase;
            case INCOMPLETE_LOT_DATA -> Texts.ReviewLeftOutIncompleteLotData;
            case SHORT_POSITION -> Texts.ReviewLeftOutShortPosition;
        };
    }

    // ---- formats

    /** The threshold as a plain number: a count, years, or a percentage without trailing zeros. */
    private static String number(SignalKind kind)
    {
        var value = kind.threshold();
        return kind.unit() == SignalKind.Unit.FRACTION ? plain(value.movePointRight(2)) + "%" : plain(value);
    }

    private static String plain(BigDecimal value)
    {
        return value.stripTrailingZeros().toPlainString();
    }

    static String thresholdText(SignalKind kind)
    {
        return thresholdTemplate(kind).replace("{0}", number(kind));
    }

    private static String window(Measure measure)
    {
        var period = measure.period().map(PerformanceSection::periodLabel).orElse("");
        var range = measure.window()
                        .map(w -> Values.Date.format(w.start()) + " to " + Values.Date.format(w.end())).orElse("");
        if (period.isEmpty())
            return range;
        return range.isEmpty() ? period : period + ", " + range;
    }

    private static Optional<Measure> first(Signal signal, Metric metric)
    {
        return signal.measures().stream().filter(m -> m.metric() == metric).findFirst();
    }

    private static List<Measure> all(Signal signal, Metric metric)
    {
        return signal.measures().stream().filter(m -> m.metric() == metric).toList();
    }

    private static String share(Signal signal, Metric metric)
    {
        return first(signal, metric).map(m -> PerformanceSection.percent(m.value(), false))
                        .orElse(Texts.PerformanceNotAvailable);
    }

    static String subject(Signal signal)
    {
        return switch (signal.subject())
        {
            case InstrumentSubject i -> i.name();
            case FundPairSubject p -> p.firstName() + " and " + p.secondName();
            case CompanySubject c -> c.label();
            case LotSubject l -> l.instrumentName() + ", lot of " + plain(l.shares()) + " bought "
                            + Values.Date.format(l.start());
        };
    }

    /** The measured values of a signal, each with its period or window. */
    private String measured(Signal signal)
    {
        var parts = new ArrayList<String>();
        switch (signal.kind())
        {
            case BEHIND_BENCHMARK -> all(signal, Metric.EXCESS_RETURN).forEach(
                            m -> parts.add(window(m) + ": " + PerformanceSection.points(m.value())));
            case BEHIND_PORTFOLIO -> {
                var returns = all(signal, Metric.RETURN);
                var portfolio = all(signal, Metric.PORTFOLIO_RETURN);
                for (int i = 0; i < returns.size(); i++)
                    parts.add(window(returns.get(i)) + ": instrument "
                                    + PerformanceSection.percent(returns.get(i).value(), true) + ", portfolio "
                                    + (i < portfolio.size() ? PerformanceSection.percent(portfolio.get(i).value(), true)
                                                    : Texts.PerformanceNotAvailable));
            }
            case RETURN_FOR_RISK -> first(signal, Metric.RETURN).ifPresent(own -> parts.add(window(own)
                            + ": return " + PerformanceSection.percent(own.value(), true) + " against benchmark "
                            + first(signal, Metric.BENCHMARK_RETURN).map(m -> PerformanceSection.percent(m.value(), true))
                                            .orElse(Texts.PerformanceNotAvailable)
                            + ", maximum drawdown " + share(signal, Metric.MAX_DRAWDOWN) + " against benchmark "
                            + share(signal, Metric.BENCHMARK_MAX_DRAWDOWN)));
            case FUND_DUPLICATION -> {
                parts.add("overlap " + share(signal, Metric.OVERLAP));
                first(signal, Metric.SHARED_COMPANIES).ifPresent(m -> parts.add(
                                new java.text.DecimalFormat("#,##0").format(m.value()) + " shared companies"));
            }
            case HELD_VIA_FUNDS -> {
                parts.add("held directly " + share(signal, Metric.DIRECT_SHARE) + " of the portfolio");
                parts.add("through funds " + share(signal, Metric.FUND_SHARE));
                var funds = all(signal, Metric.FUND_CONTRIBUTION).stream().map(
                                m -> m.label().orElse("") + " " + PerformanceSection.percent(m.value(), false)).toList();
                if (!funds.isEmpty())
                    parts.add("largest funds " + String.join(", ", funds));
                parts.add("look-through covers " + share(signal, Metric.LOOK_THROUGH_COVERAGE) + " of the portfolio");
            }
            case SMALL_POSITION -> parts.add("value " + share(signal, Metric.VALUE_SHARE) + " of the securities value");
            case LOT_AT_LOSS -> {
                first(signal, Metric.LOT_RETURN).ifPresent(m -> parts
                                .add(window(m) + ": return " + PerformanceSection.percent(m.value(), true)));
                first(signal, Metric.ENTRY_VALUE).ifPresent(
                                m -> parts.add("entry " + currency + " " + PerformanceSection.amount(m.value(), false)));
                first(signal, Metric.CURRENT_VALUE).ifPresent(m -> parts
                                .add("current value " + currency + " " + PerformanceSection.amount(m.value(), false)));
                first(signal, Metric.BENCHMARK_RETURN).ifPresent(
                                m -> parts.add("benchmark " + PerformanceSection.percent(m.value(), true)
                                                + " over the same window"));
            }
            case COSTS_VS_RESULT -> {
                first(signal, Metric.GROSS_RESULT).ifPresent(m -> parts.add(window(m) + ": gross result " + currency
                                + " " + PerformanceSection.amount(m.value(), true)));
                first(signal, Metric.COSTS).ifPresent(m -> parts
                                .add("fees and taxes " + currency + " " + PerformanceSection.amount(m.value(), false)));
                parts.add(share(signal, Metric.COSTS_SHARE) + " of the gross result");
            }
        }
        return String.join("\n", parts);
    }

    private String why(Signal signal)
    {
        var kind = signal.kind();
        var template = whyTemplate(kind);
        var threshold = number(kind);
        return switch (kind)
        {
            case BEHIND_BENCHMARK -> template.replace("{0}", String.valueOf(all(signal, Metric.EXCESS_RETURN).size()))
                            .replace("{1}", threshold);
            case BEHIND_PORTFOLIO -> template.replace("{0}", String.valueOf(all(signal, Metric.RETURN).size()))
                            .replace("{1}", threshold);
            case RETURN_FOR_RISK -> template.replace("{0}", threshold);
            case FUND_DUPLICATION -> template.replace("{0}", share(signal, Metric.OVERLAP)).replace("{1}", threshold);
            case HELD_VIA_FUNDS -> template.replace("{0}", share(signal, Metric.FUND_SHARE)).replace("{1}", threshold);
            case SMALL_POSITION -> template.replace("{0}", share(signal, Metric.VALUE_SHARE)).replace("{1}", threshold);
            case LOT_AT_LOSS -> template
                            .replace("{0}",
                                            first(signal, Metric.LOT_RETURN)
                                                            .map(m -> PerformanceSection.percent(m.value(), true))
                                                            .orElse(Texts.PerformanceNotAvailable))
                            .replace("{1}", threshold);
            case COSTS_VS_RESULT -> template.replace("{0}", share(signal, Metric.COSTS_SHARE)).replace("{1}",
                            threshold);
        };
    }

    // ---- chips

    /** One chip per signal kind among the given signals, in the order of the kinds. */
    static List<Chip> chips(List<Signal> signals)
    {
        var byKind = new EnumMap<SignalKind, Chip>(SignalKind.class);
        for (var signal : signals)
            byKind.putIfAbsent(signal.kind(), new Chip(label(signal.kind()), signal.anchor()));
        return List.copyOf(byKind.values());
    }

    /**
     * One chip with the number of signals of a row: it leads to the first signal and names the kinds in its title, so
     * no label is cut and the row keeps its height (design D8). Empty without signals.
     */
    static String countChip(List<Chip> chips)
    {
        if (chips.isEmpty())
            return "";
        var first = chips.get(0).anchor();
        var names = chips.stream().map(Chip::label).collect(java.util.stream.Collectors.joining(", "));
        return "<a class=\"chip count\" href=\"#" + e(first) + "\" data-signal=\"" + e(first) + "\" title=\""
                        + e(names) + "\">" + MessageFormat.format(Texts.ChipSignals, chips.size()) + "</a>";
    }

    /** The chip column of a Funds table row: the count chip of its signals. */
    static String chipCell(List<Chip> chips)
    {
        return "<td class=\"chips\">" + countChip(chips) + "</td>";
    }

    /** A chip that links to its signal in the Review view. */
    static String chipHtml(Chip chip)
    {
        return "<a class=\"chip\" href=\"#" + e(chip.anchor()) + "\" data-signal=\"" + e(chip.anchor())
                        + "\" title=\"" + e(chip.label()) + "\">" + e(chip.label()) + "</a>";
    }

    // ---- groups and charts

    /** The signal groups of the tiles, each with its kinds in the order of the fixed thresholds. */
    record Group(String label, List<SignalKind> kinds)
    {
    }

    static final List<Group> GROUPS = List.of(
                    new Group(Texts.ReviewGroupPerformance,
                                    List.of(SignalKind.BEHIND_BENCHMARK, SignalKind.BEHIND_PORTFOLIO,
                                                    SignalKind.RETURN_FOR_RISK)),
                    new Group(Texts.ReviewGroupStructure,
                                    List.of(SignalKind.FUND_DUPLICATION, SignalKind.HELD_VIA_FUNDS,
                                                    SignalKind.SMALL_POSITION)),
                    new Group(Texts.ReviewGroupLots, List.of(SignalKind.LOT_AT_LOSS)),
                    new Group(Texts.ReviewGroupCosts, List.of(SignalKind.COSTS_VS_RESULT)));

    /** The row of a period in the charts with one row per period. */
    private static int track(Measure measure, int index)
    {
        return measure.period().map(kind -> switch (kind)
        {
            case ONE_YEAR -> 0;
            case THREE_YEARS -> 1;
            case SINCE_FIRST_TRADE -> 2;
            // the signals compare only 1 year, 3 years and since the first trade
            case YEAR_TO_DATE, TWO_YEARS, FIVE_YEARS, TEN_YEARS -> Math.min(index, Charts.TRACKS - 1);
        }).orElse(Math.min(index, Charts.TRACKS - 1));
    }

    private static double v(Signal signal, Metric metric)
    {
        return first(signal, metric).map(m -> Charts.d(m.value())).orElse(0d);
    }

    private static boolean has(Signal signal, Metric metric)
    {
        return first(signal, metric).isPresent();
    }

    /** The values a kind's chart shows, so every row of a kind has the same scale (design D4). */
    private static List<Double> extent(Signal signal)
    {
        var values = new ArrayList<Double>();
        var threshold = Charts.d(signal.kind().threshold());
        switch (signal.kind())
        {
            case BEHIND_BENCHMARK -> all(signal, Metric.EXCESS_RETURN).forEach(m -> values.add(Charts.d(m.value())));
            case BEHIND_PORTFOLIO -> {
                all(signal, Metric.RETURN).forEach(m -> values.add(Charts.d(m.value())));
                all(signal, Metric.PORTFOLIO_RETURN).forEach(m -> values.add(Charts.d(m.value())));
            }
            case RETURN_FOR_RISK -> {
                values.add(v(signal, Metric.RETURN));
                values.add(v(signal, Metric.BENCHMARK_RETURN));
                values.add(-Math.abs(v(signal, Metric.MAX_DRAWDOWN)));
                values.add(-Math.abs(v(signal, Metric.BENCHMARK_MAX_DRAWDOWN)));
            }
            case FUND_DUPLICATION -> values.add(1d);
            case HELD_VIA_FUNDS -> {
                values.add(v(signal, Metric.FUND_SHARE) + v(signal, Metric.DIRECT_SHARE));
                values.add(threshold * 2);
            }
            case SMALL_POSITION -> {
                values.add(v(signal, Metric.VALUE_SHARE));
                values.add(threshold * 2);
            }
            case LOT_AT_LOSS -> {
                values.add(v(signal, Metric.LOT_RETURN));
                values.add(v(signal, Metric.BENCHMARK_RETURN));
                values.add(-threshold * 1.5);
            }
            case COSTS_VS_RESULT -> {
                values.add(v(signal, Metric.GROSS_RESULT));
                values.add(Math.abs(v(signal, Metric.COSTS)));
            }
        }
        return values;
    }

    /** The background layers of a signal's chart (design D2). */
    static String chart(Signal signal, Charts.Domain domain)
    {
        var layers = new Charts.Layers(domain);
        var threshold = Charts.d(signal.kind().threshold());
        switch (signal.kind())
        {
            case BEHIND_BENCHMARK -> {
                layers.zero();
                var gaps = all(signal, Metric.EXCESS_RETURN);
                for (int i = 0; i < gaps.size(); i++)
                    layers.bar(track(gaps.get(i), i), Charts.d(gaps.get(i).value()));
            }
            case BEHIND_PORTFOLIO -> {
                layers.zero();
                var returns = all(signal, Metric.RETURN);
                var portfolio = all(signal, Metric.PORTFOLIO_RETURN);
                for (int i = 0; i < returns.size(); i++)
                    layers.bar(track(returns.get(i), i), Charts.d(returns.get(i).value()));
                for (int i = 0; i < portfolio.size(); i++)
                    layers.dot(track(portfolio.get(i), i), Charts.d(portfolio.get(i).value()), Charts.PORTFOLIO);
            }
            case RETURN_FOR_RISK -> {
                layers.zero().bar(0, v(signal, Metric.RETURN))
                                .bar(1, -Math.abs(v(signal, Metric.MAX_DRAWDOWN)));
                if (has(signal, Metric.BENCHMARK_RETURN))
                    layers.dot(0, v(signal, Metric.BENCHMARK_RETURN), Charts.BENCH);
                if (has(signal, Metric.BENCHMARK_MAX_DRAWDOWN))
                    layers.dot(1, -Math.abs(v(signal, Metric.BENCHMARK_MAX_DRAWDOWN)), Charts.BENCH);
            }
            case FUND_DUPLICATION -> layers.threshold(threshold).bar(1, 0, v(signal, Metric.OVERLAP), Charts.SHARE);
            case HELD_VIA_FUNDS -> {
                var funds = v(signal, Metric.FUND_SHARE);
                layers.threshold(threshold).bar(1, 0, funds, Charts.SHARE).bar(1, funds,
                                funds + v(signal, Metric.DIRECT_SHARE), Charts.SHARE_2);
            }
            case SMALL_POSITION -> layers.threshold(threshold).bar(1, 0, v(signal, Metric.VALUE_SHARE), Charts.SHARE);
            case LOT_AT_LOSS -> {
                layers.zero().threshold(-threshold).bar(1, v(signal, Metric.LOT_RETURN));
                if (has(signal, Metric.BENCHMARK_RETURN))
                    layers.dot(1, v(signal, Metric.BENCHMARK_RETURN), Charts.BENCH);
            }
            case COSTS_VS_RESULT -> {
                var gross = v(signal, Metric.GROSS_RESULT);
                layers.threshold(gross * threshold).bar(0, 0, gross, Charts.colourOf(gross)).bar(1, 0,
                                Math.abs(v(signal, Metric.COSTS)), Charts.COST);
            }
        }
        return layers.style();
    }

    /** The key value of a row, shown in bold next to the subject. */
    private static String keyValue(Signal signal)
    {
        return switch (signal.kind())
        {
            case BEHIND_BENCHMARK -> all(signal, Metric.EXCESS_RETURN).stream().map(Measure::value)
                            .min(Comparator.naturalOrder()).map(PerformanceSection::points)
                            .orElse(Texts.PerformanceNotAvailable);
            case BEHIND_PORTFOLIO -> MessageFormat.format(Texts.ReviewKeyPeriods, all(signal, Metric.RETURN).size());
            case RETURN_FOR_RISK -> first(signal, Metric.RETURN).map(m -> PerformanceSection.percent(m.value(), true))
                            .orElse(Texts.PerformanceNotAvailable);
            case FUND_DUPLICATION -> share(signal, Metric.OVERLAP);
            case HELD_VIA_FUNDS -> share(signal, Metric.FUND_SHARE);
            case SMALL_POSITION -> share(signal, Metric.VALUE_SHARE);
            case LOT_AT_LOSS -> first(signal, Metric.LOT_RETURN).map(m -> PerformanceSection.percent(m.value(), true))
                            .orElse(Texts.PerformanceNotAvailable);
            case COSTS_VS_RESULT -> share(signal, Metric.COSTS_SHARE);
        };
    }

    /** The second line of the subject: what the key value means, or the purchase of a lot, and a sale. */
    private String sub(Signal signal)
    {
        var line = context(signal);
        var soldOn = signal.subject() instanceof InstrumentSubject i ? Optional.ofNullable(sold.get(i.uuid()))
                        : Optional.<java.time.LocalDate>empty();
        return soldOn.map(d -> {
            var s = MessageFormat.format(Texts.PerformanceMarkSoldOn, Values.Date.format(d));
            return line.isEmpty() ? s : s + " \u00b7 " + line;
        }).orElse(line);
    }

    private String context(Signal signal)
    {
        return switch (signal.kind())
        {
            case BEHIND_BENCHMARK -> MessageFormat.format(Texts.ReviewSubWindows,
                            all(signal, Metric.EXCESS_RETURN).stream().filter(m -> m.value().signum() < 0).count());
            case BEHIND_PORTFOLIO -> Texts.ReviewSubPeriods;
            case RETURN_FOR_RISK -> MessageFormat.format(Texts.ReviewSubRisk, share(signal, Metric.MAX_DRAWDOWN),
                            first(signal, Metric.BENCHMARK_RETURN).map(m -> PerformanceSection.percent(m.value(), true))
                                            .orElse(Texts.PerformanceNotAvailable),
                            share(signal, Metric.BENCHMARK_MAX_DRAWDOWN));
            case FUND_DUPLICATION -> first(signal, Metric.SHARED_COMPANIES).map(m -> MessageFormat
                            .format(Texts.ReviewSubShared, new java.text.DecimalFormat("#,##0").format(m.value())))
                            .orElse("");
            case HELD_VIA_FUNDS -> MessageFormat.format(Texts.ReviewSubThroughFunds, share(signal, Metric.DIRECT_SHARE));
            case SMALL_POSITION -> Texts.ReviewSubSmall;
            case LOT_AT_LOSS -> signal.subject() instanceof LotSubject lot
                            ? MessageFormat.format(Texts.ReviewSubBought, Values.Date.format(lot.start()))
                            : "";
            case COSTS_VS_RESULT -> first(signal, Metric.GROSS_RESULT).map(m -> MessageFormat.format(
                            Texts.ReviewSubOfResult, currency + " " + PerformanceSection.amount(m.value(), true)))
                            .orElse("");
        };
    }

    /** The names of the tracks of a chart with more than one track, one per line. */
    private static Optional<String> tracks(SignalKind kind)
    {
        return switch (kind)
        {
            case BEHIND_BENCHMARK, BEHIND_PORTFOLIO -> Optional.of(Texts.ReviewTracksPeriods);
            case RETURN_FOR_RISK -> Optional.of(Texts.ReviewTracksRisk);
            case COSTS_VS_RESULT -> Optional.of(Texts.ReviewTracksCosts);
            default -> Optional.empty();
        };
    }

    /** The threshold of a kind as a position on its axis, where it is a value rather than a count. */
    private static Optional<Double> axisThreshold(SignalKind kind)
    {
        var t = Charts.d(kind.threshold());
        return switch (kind)
        {
            case FUND_DUPLICATION, HELD_VIA_FUNDS, SMALL_POSITION -> Optional.of(t);
            case LOT_AT_LOSS -> Optional.of(-t);
            default -> Optional.empty();
        };
    }

    /** A value of a kind's scale as an axis label. */
    private String axisLabel(SignalKind kind, double value)
    {
        if (kind == SignalKind.COSTS_VS_RESULT)
            return currency + " " + new java.text.DecimalFormat("#,##0", java.text.DecimalFormatSymbols
                            .getInstance(java.util.Locale.ENGLISH)).format(Math.round(value)).replace('-', '\u2212');
        var scaled = value * 100;
        var digits = Math.abs(scaled) >= 10 || Math.abs(scaled - Math.rint(scaled)) < 1e-9 ? 0 : 1;
        var text = String.format(java.util.Locale.ROOT, "%." + digits + "f", scaled).replace('-', '−');
        if (text.equals("−0") || text.equals("−0.0"))
            text = "0";
        return text + (kind == SignalKind.BEHIND_BENCHMARK ? " pp" : "%");
    }

    /**
     * The axis of a kind (design D4): its scale once above the rows, with both ends, zero and the threshold where it
     * is a value. A label too close to one already placed is left out, the threshold and zero first.
     */
    private void axis(StringBuilder out, SignalKind kind, Charts.Domain domain)
    {
        record Label(double value, String role)
        {
        }
        // zero is always labelled; the threshold may sit closer to it than the ends may (spec "Review chart axis and
        // legend")
        var wanted = new ArrayList<Label>();
        if (domain.holdsZero())
            wanted.add(new Label(0, ""));
        axisThreshold(kind).ifPresent(t -> wanted.add(new Label(t, "t")));
        wanted.add(new Label(domain.min(), "lo"));
        wanted.add(new Label(domain.max(), "hi"));
        var placed = new ArrayList<Label>();
        for (var label : wanted)
        {
            var at = domain.at(label.value());
            var gap = label.role().equals("t") ? 9 : 14;
            if (placed.stream().noneMatch(p -> Math.abs(domain.at(p.value()) - at) < gap))
                placed.add(label);
        }
        out.append("<div class=\"axis\" aria-hidden=\"true\"><b>");
        for (var label : placed)
        {
            // a label at an end of the scale is aligned to that end, so it stays inside the chart
            var at = domain.at(label.value());
            var cls = at < 1 ? "lo" : at > 99 ? "hi" : "";
            out.append("<span").append(cls.isEmpty() ? "" : " class=\"" + cls + "\"")
                            .append(" style=\"--x:")
                            .append(String.format(java.util.Locale.ROOT, "%.4f", domain.at(label.value()) / 100))
                            .append("\">").append(e(axisLabel(kind, label.value()))).append("</span>");
        }
        out.append("</b></div>");
    }

    /** The legend of a group card: one entry for each colour and mark its charts use (design D5). */
    private static void legend(StringBuilder out, List<SignalKind> kinds)
    {
        var entries = new java.util.LinkedHashMap<String, String>();
        for (var kind : kinds)
            switch (kind)
            {
                case BEHIND_BENCHMARK, BEHIND_PORTFOLIO, RETURN_FOR_RISK, COSTS_VS_RESULT -> {
                    entries.put(Texts.ReviewLegendPositive, "|" + Charts.POS);
                    entries.put(Texts.ReviewLegendNegative, "|" + Charts.NEG);
                }
                // a lot at a loss is always below zero
                case LOT_AT_LOSS -> entries.put(Texts.ReviewLegendNegative, "|" + Charts.NEG);
                default -> {
                }
            }
        for (var kind : kinds)
            switch (kind)
            {
                case BEHIND_PORTFOLIO -> entries.put(Texts.ReviewLegendPortfolio, "dot|" + Charts.PORTFOLIO);
                case RETURN_FOR_RISK, LOT_AT_LOSS -> entries.put(Texts.ReviewLegendBenchmark, "dot|" + Charts.BENCH);
                case FUND_DUPLICATION, SMALL_POSITION -> entries.putIfAbsent(Texts.ReviewLegendShare, "|" + Charts.SHARE);
                case HELD_VIA_FUNDS -> entries.put(Texts.ReviewLegendDirect, "|" + Charts.SHARE_2);
                case COSTS_VS_RESULT -> entries.put(Texts.ReviewLegendCosts, "|" + Charts.COST);
                default -> {
                }
            }
        if (kinds.contains(SignalKind.HELD_VIA_FUNDS))
        {
            var label = entries.containsKey(Texts.ReviewLegendShare) ? Texts.ReviewLegendShareThroughFunds
                            : Texts.ReviewLegendThroughFunds;
            entries.remove(Texts.ReviewLegendShare);
            var rest = new java.util.LinkedHashMap<String, String>(entries);
            entries.clear();
            entries.put(label, "|" + Charts.SHARE);
            entries.putAll(rest);
        }
        if (kinds.stream().anyMatch(k -> k != SignalKind.BEHIND_BENCHMARK && k != SignalKind.BEHIND_PORTFOLIO
                        && k != SignalKind.RETURN_FOR_RISK))
            entries.put(Texts.ReviewLegendThreshold, "dash|");
        out.append("<p class=\"legend\">");
        entries.forEach((text, spec) -> {
            var cls = spec.substring(0, spec.indexOf('|'));
            var colour = spec.substring(spec.indexOf('|') + 1);
            out.append("<span").append(cls.isEmpty() ? "" : " class=\"" + cls + "\"")
                            .append(colour.isEmpty() ? "" : " style=\"--lc:var(" + colour + ")\"").append(">")
                            .append(e(text)).append("</span>");
        });
        out.append("</p>");
    }

    // ---- HTML

    String html()
    {
        var out = new StringBuilder(32 * 1024);
        out.append("<section id=\"").append(ID).append("\" class=\"page-section\"><h2>")
                        .append(e(Texts.ReviewHeading)).append("</h2>\n");
        out.append("<p class=\"view-notice\">").append(e(Texts.ReviewStatement)).append("</p>\n");
        tiles(out);
        if (signals.signals().isEmpty())
            out.append("<p class=\"empty\">").append(e(Texts.ReviewNoSignalAtAll)).append("</p>\n");
        for (var group : GROUPS)
            groupCard(out, group);
        leftOut(out);
        return out.append("</section>\n").toString();
    }

    private Optional<ReviewSignals.KindResult> result(SignalKind kind)
    {
        return signals.kinds().stream().filter(r -> r.kind() == kind).findFirst();
    }

    static String groupId(Group group)
    {
        return "review-group-" + group.kinds().get(0).id();
    }

    /**
     * One card per group (design D1): the kinds with signals, each with its heading, rule hint, axis and rows, and
     * one muted line for the kinds without a signal and those not evaluated.
     */
    private void groupCard(StringBuilder out, Group group)
    {
        var withSignals = new ArrayList<ReviewSignals.KindResult>();
        var none = new ArrayList<String>();
        var notEvaluated = new java.util.LinkedHashMap<String, List<String>>();
        for (var kind : group.kinds())
        {
            var result = result(kind);
            if (result.isEmpty())
                continue;
            if (!result.get().evaluated())
                notEvaluated.computeIfAbsent(reason(result.get().reason().get()), k -> new ArrayList<>())
                                .add(label(kind));
            else if (result.get().signals().isEmpty())
                none.add(label(kind) + " (" + thresholdText(kind) + ")");
            else
                withSignals.add(result.get());
        }
        out.append("<section class=\"review-group\" id=\"").append(groupId(group)).append("\"><h3>")
                        .append(e(group.label())).append("</h3>");
        if (!withSignals.isEmpty())
            legend(out, withSignals.stream().map(ReviewSignals.KindResult::kind).toList());
        for (var result : withSignals)
        {
            var kind = result.kind();
            out.append("<div class=\"review-kind\" id=\"review-").append(kind.id()).append("\"><h4>")
                            .append(e(label(kind))).append("<span class=\"perf-range\">")
                            .append(e(Texts.ReviewThreshold.replace("{0}", thresholdText(kind)))).append("</span>")
                            .append(PageWriter.hint(rule(kind))).append("</h4>");
            signalList(out, kind, result.signals());
            out.append("</div>");
        }
        if (!none.isEmpty() || !notEvaluated.isEmpty())
        {
            out.append("<p class=\"empty-kinds\">");
            var lines = new ArrayList<String>();
            if (!none.isEmpty())
                lines.add(MessageFormat.format(Texts.ReviewEmptyNoSignal, String.join(", ", none)));
            notEvaluated.forEach((reason, kinds) -> lines
                            .add(Texts.ReviewEmptyNotEvaluated.replace("{0}", String.join(", ", kinds)).replace("{1}", reason)));
            out.append(e(String.join(" ", lines))).append("</p>");
        }
        out.append("</section>\n");
    }

    /** One tile per group with the number of its signals and one line per kind (design D2); it leads to its card. */
    private void tiles(StringBuilder out)
    {
        out.append("<div class=\"tiles\" id=\"review-tiles\">");
        for (var group : GROUPS)
        {
            var count = 0;
            var lines = new StringBuilder();
            for (var kind : group.kinds())
            {
                var result = result(kind);
                if (result.isEmpty())
                    continue;
                var evaluated = result.get().evaluated();
                var n = result.get().signals().size();
                count += n;
                lines.append("<span class=\"k").append(evaluated ? "" : " off").append("\" data-n=\"")
                                .append(evaluated ? String.valueOf(n) : e(Texts.ReviewTileNotEvaluated)).append("\">")
                                .append(e(label(kind))).append("</span>");
            }
            var target = groupId(group);
            out.append("<a class=\"tile").append(count == 0 ? " muted" : "").append("\" href=\"#").append(target)
                            .append("\" data-view=\"").append(ID).append("\" data-target=\"").append(target)
                            .append("\"><span class=\"l\">").append(e(group.label())).append("</span><span class=\"f\">")
                            .append(count).append("</span>").append(lines).append("</a>");
        }
        out.append("</div>\n");
    }

    /** The signals of a kind as chart rows on one scale with one axis; lots grouped per instrument. */
    private void signalList(StringBuilder out, SignalKind kind, List<Signal> list)
    {
        var values = new ArrayList<Double>();
        list.forEach(signal -> values.addAll(extent(signal)));
        // a margin keeps a dot at the end of the range whole; charts without dots end at their values
        var dots = kind == SignalKind.BEHIND_PORTFOLIO || kind == SignalKind.RETURN_FOR_RISK
                        || kind == SignalKind.LOT_AT_LOSS;
        var domain = dots ? Charts.Domain.of(values).padded(0.03) : Charts.Domain.of(values);
        out.append("<div class=\"sigs\">");
        axis(out, kind, domain);
        if (kind == SignalKind.LOT_AT_LOSS)
            lots(out, list, domain);
        else
            for (var signal : list.stream().sorted(Comparator.comparing(Signal::ordering).reversed()).toList())
                rowHtml(out, signal, subject(signal), domain);
        out.append("</div>");
    }

    /**
     * Lot signals per instrument (spec "Review lot rows"): the instruments by the summed value of their listed lots,
     * descending, each with its number of lots, and its lots by return, ascending.
     */
    private void lots(StringBuilder out, List<Signal> list, Charts.Domain domain)
    {
        var groups = new LinkedHashMap<String, List<Signal>>();
        for (var signal : list)
            if (signal.subject() instanceof LotSubject lot)
                groups.computeIfAbsent(lot.instrumentUuid(), k -> new ArrayList<>()).add(signal);
        var ordered = groups.values().stream().sorted(Comparator.comparing(
                        (List<Signal> g) -> g.stream().map(Signal::ordering).reduce(BigDecimal.ZERO, BigDecimal::add))
                        .reversed()).toList();
        for (var group : ordered)
        {
            var name = ((LotSubject) group.get(0).subject()).instrumentName();
            out.append("<p class=\"group\">").append(e(name + " · " + MessageFormat.format(Texts.ReviewLotCount,
                            group.size()))).append("</p>");
            for (var signal : group.stream().sorted(Comparator.comparing(s -> v(s, Metric.LOT_RETURN))).toList())
            {
                var lot = (LotSubject) signal.subject();
                rowHtml(out, signal, MessageFormat.format(Texts.ReviewLotLabel, plain(lot.shares())), domain);
            }
        }
    }

    /**
     * A signal row (design D3): a disclosure whose summary is the subject with its context line, the key value in
     * bold, the chart and the chevron, and which opens the measured values and the reason below it. It costs four
     * elements; the context line and track names are pseudo-elements.
     */
    private void rowHtml(StringBuilder out, Signal signal, String name, Charts.Domain domain)
    {
        var measured = measured(signal);
        var sub = sub(signal);
        out.append("<details class=\"signal\" id=\"").append(e(signal.anchor())).append("\"><summary><span class=\"n\" title=\"")
                        .append(e(subject(signal))).append("\"");
        if (!sub.isEmpty())
            out.append(" data-sub=\"").append(e(sub)).append("\"");
        out.append(">").append(e(name)).append("</span>").append(e(keyValue(signal)))
                        .append("<span class=\"sc\" role=\"img\" aria-label=\"").append(e(measured.replace("\n", "; "))).append("\"");
        tracks(signal.kind()).ifPresent(t -> out.append(" data-tracks=\"").append(e(t)).append("\""));
        // one line per measured value and the reason on its own line, as text, so the row costs no element more
        out.append(" style=\"").append(chart(signal, domain)).append("\"></span></summary>").append(e(measured))
                        .append("\n").append(e(Texts.ReviewWhy.replace("{0}", why(signal)))).append("</details>");
    }

    private void leftOut(StringBuilder out)
    {
        Map<LeftOut, Integer> counts = signals.leftOut();
        out.append("<div class=\"perf-block review-left-out\" id=\"review-left-out\"><h3>")
                        .append(e(Texts.ReviewLeftOutTitle)).append("</h3>");
        var shown = java.util.Arrays.stream(LeftOut.values()).filter(r -> counts.getOrDefault(r, 0) > 0).toList();
        if (shown.isEmpty())
            out.append("<p class=\"empty\">").append(e(Texts.ReviewNothingLeftOut)).append("</p>");
        else
        {
            out.append("<ul class=\"signals\">");
            for (var reason : shown)
                out.append("<li>").append(e(leftOutLabel(reason))).append(": ").append(counts.get(reason)).append("</li>");
            out.append("</ul>");
        }
        out.append("</div>\n");
    }
}
