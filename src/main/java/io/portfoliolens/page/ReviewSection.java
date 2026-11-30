package io.portfoliolens.page;

import java.math.BigDecimal;
import java.util.ArrayList;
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

    ReviewSection(ReviewSignals.Result signals, String currency)
    {
        this.signals = signals;
        this.currency = currency;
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

    private static String reason(NotEvaluated reason)
    {
        return switch (reason)
        {
            case NO_BENCHMARK -> Texts.ReviewNotEvaluatedNoBenchmark;
            case FEWER_THAN_TWO_DECOMPOSED_FUNDS -> Texts.ReviewNotEvaluatedFewFunds;
            case NO_LOOK_THROUGH -> Texts.ReviewNotEvaluatedNoLookThrough;
            case NO_TRADES -> Texts.ReviewNotEvaluatedNoTrades;
            case NO_PERIOD -> Texts.ReviewNotEvaluatedNoPeriod;
            case NO_SECURITIES_VALUE -> Texts.ReviewNotEvaluatedNoSecuritiesValue;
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
        return String.join("; ", parts);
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

    /** The chips that fit into the chip column of a table row: the others are counted. */
    static final int CHIPS_PER_ROW = 2;

    /**
     * The chip column of a table row: at most {@link #CHIPS_PER_ROW} chips and, for the rest, "+n" that leads to the
     * first signal of the row. The column has a fixed width, so a row with chips is as high as a row without.
     */
    static String chipCell(List<Chip> chips)
    {
        var out = new StringBuilder("<td class=\"chips\">");
        for (int i = 0; i < Math.min(chips.size(), CHIPS_PER_ROW); i++)
            out.append(chipHtml(chips.get(i)));
        var rest = chips.size() - CHIPS_PER_ROW;
        if (rest > 0)
        {
            var first = chips.get(0).anchor();
            out.append("<a class=\"chip more\" href=\"#").append(e(first)).append("\" data-signal=\"").append(e(first))
                            .append("\" title=\"").append(e(rest + " more " + (rest == 1 ? "signal" : "signals")))
                            .append("\">+").append(rest).append("</a>");
        }
        return out.append("</td>").toString();
    }

    /** A chip that links to its signal in the Review view. */
    static String chipHtml(Chip chip)
    {
        return "<a class=\"chip\" href=\"#" + e(chip.anchor()) + "\" data-signal=\"" + e(chip.anchor())
                        + "\" title=\"" + e(chip.label()) + "\">" + e(chip.label()) + "</a>";
    }

    // ---- HTML

    String html()
    {
        var out = new StringBuilder(32 * 1024);
        out.append("<section id=\"").append(ID).append("\" class=\"page-section\"><h2>")
                        .append(e(Texts.ReviewHeading)).append("</h2>\n");
        out.append("<p class=\"view-notice\">").append(e(Texts.ReviewStatement)).append("</p>\n");
        if (signals.signals().isEmpty())
            out.append("<p class=\"empty\">").append(e(Texts.ReviewNoSignalAtAll)).append("</p>\n");
        for (var result : signals.kinds())
        {
            var kind = result.kind();
            out.append("<div class=\"perf-block review-kind\" id=\"review-").append(kind.id()).append("\"><h3>")
                            .append(e(label(kind))).append("<span class=\"perf-range\">")
                            .append(e(Texts.ReviewThreshold.replace("{0}", thresholdText(kind))))
                            .append("</span></h3><p class=\"view-notice\">").append(e(rule(kind))).append("</p>");
            if (!result.evaluated())
                out.append("<p class=\"empty\">")
                                .append(e(Texts.ReviewNotEvaluated.replace("{0}", reason(result.reason().get()))))
                                .append("</p>");
            else if (result.signals().isEmpty())
                out.append("<p class=\"empty\">").append(e(Texts.ReviewNoSignal)).append("</p>");
            else
            {
                out.append("<ul class=\"signals\">");
                for (var signal : result.signals().stream()
                                .sorted(java.util.Comparator.comparing(Signal::ordering).reversed()).toList())
                    out.append("<li class=\"signal\" id=\"").append(e(signal.anchor())).append("\"><b>")
                                    .append(e(subject(signal))).append("</b> <span>").append(e(measured(signal)))
                                    .append("</span> <small>")
                                    .append(e(Texts.ReviewWhy.replace("{0}", why(signal)))).append("</small></li>");
                out.append("</ul>");
            }
            out.append("</div>\n");
        }
        leftOut(out);
        return out.append("</section>\n").toString();
    }

    private void leftOut(StringBuilder out)
    {
        Map<LeftOut, Integer> counts = signals.leftOut();
        out.append("<div class=\"perf-block review-left-out\" id=\"review-left-out\"><h3>")
                        .append(e(Texts.ReviewLeftOutTitle)).append("</h3><ul class=\"signals\">");
        for (var reason : LeftOut.values())
            out.append("<li>").append(e(leftOutLabel(reason))).append(": ")
                            .append(counts.getOrDefault(reason, 0)).append("</li>");
        out.append("</ul></div>\n");
    }
}
