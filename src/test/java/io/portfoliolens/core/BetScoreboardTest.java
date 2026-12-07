package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.BetScoreboard.VerdictKind;
import io.portfoliolens.core.BetSplit.Assignment;
import io.portfoliolens.core.BetSplit.Side;
import io.portfoliolens.core.PerformanceAnalysis.InstrumentResult;
import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.core.TradeMirror.Compared;
import io.portfoliolens.core.TradeMirror.Exclusion;
import io.portfoliolens.source.PpModel.InstrumentPerformance;
import io.portfoliolens.source.PpModel.InstrumentValuation;
import io.portfoliolens.source.PpModel.Trade;

/** The rows, the total and the verdict of the bet scoreboard on invented values (spec bet-scoreboard). */
public class BetScoreboardTest
{
    private static final Period WINDOW = new Period(Kind.SINCE_FIRST_TRADE, LocalDate.of(2020, 1, 1),
                    LocalDate.of(2024, 1, 1), true);
    private static final BenchmarkPrices PRICES = new BenchmarkPrices(Map.of(), "EUR", "EUR", Map.of());

    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static void assertNumber(String expected, BigDecimal actual)
    {
        assertEquals(0, d(expected).compareTo(actual.setScale(4, RoundingMode.HALF_UP)), actual.toPlainString());
    }

    private static Trade lot(String uuid, String start)
    {
        return new Trade("open", "long", uuid, "Name " + uuid, LocalDate.parse(start).atStartOfDay(), Optional.empty(),
                        d("10"), Optional.of(d("1000")), Optional.empty(), Optional.empty(), Optional.empty(), 0);
    }

    /**
     * An instrument that earned {@code excess} more than its benchmark account: the contribution is the excess, the
     * account earned nothing.
     */
    private static Compared compared(String uuid, String closing, String excess, String capital, String start)
    {
        var valuation = new InstrumentValuation(d("10"), d("0"), d(closing), d("0"));
        var performance = new InstrumentPerformance(uuid, "Name " + uuid, "EUR", Optional.of(valuation), Optional.empty(),
                        Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty());
        var instrument = new InstrumentResult(performance, InstrumentKind.OTHER, d(excess), d("0"), Optional.empty(),
                        Optional.empty(), false, false, List.of(), List.of(lot(uuid, start)));
        return new Compared(instrument, new BenchmarkAccount.Result(d("0"), d("0"), d("0"), d(capital)));
    }

    private static TradeMirror.Mirror mirror(Map<Exclusion, Integer> leftOut, String comparedWeight, String totalWeight,
                    Compared... compared)
    {
        return new TradeMirror.Mirror(List.of(compared), d(comparedWeight), d(totalWeight), leftOut);
    }

    private static TradeMirror.Mirror mirror(Compared... compared)
    {
        return mirror(Map.of(), "100000", "100000", compared);
    }

    private static BetSplit.Split split(String... coreUuids)
    {
        return split(new HashMap<>(), coreUuids);
    }

    private static BetSplit.Split split(Map<String, Assignment> bets, String... coreUuids)
    {
        var map = new HashMap<>(bets);
        for (var uuid : coreUuids)
            map.put(uuid, new Assignment(Side.CORE, BetSplit.CORE_KEY, "", Optional.of(d("0.85")), false));
        return new BetSplit.Split(map, false);
    }

    private static Assignment bet(String uuid)
    {
        return new Assignment(Side.BET, "i:" + uuid, "Name " + uuid, Optional.empty(), false);
    }

    private static BetScoreboard.Result scoreboard(TradeMirror.Mirror mirror, BetSplit.Split split)
    {
        return BetScoreboard.of(mirror, WINDOW, split, Optional.empty(), PRICES).orElseThrow();
    }

    private TradeMirror.Mirror coreAndTwoBets()
    {
        return mirror(compared("core", "70000", "1200", "70000", "2020-01-01"),
                        compared("loss", "20000", "-2500", "20000", "2020-03-02"),
                        compared("gain", "10000", "400", "10000", "2021-05-03"));
    }

    @Test
    public void testCoreAndTwoBets()
    {
        // spec "Core and two bets": shares of 70%, 20% and 10%, the larger loss first, the total row at -900
        var result = scoreboard(coreAndTwoBets(), split(Map.of("loss", bet("loss"), "gain", bet("gain")), "core"));
        assertEquals(List.of("", "Name loss", "Name gain"), result.rows().stream().map(BetScoreboard.Row::label).toList());
        assertEquals(List.of(true, false, false), result.rows().stream().map(BetScoreboard.Row::core).toList());
        assertNumber("0.7", result.rows().get(0).share());
        assertNumber("0.2", result.rows().get(1).share());
        assertNumber("0.1", result.rows().get(2).share());
        assertNumber("1200", result.rows().get(0).moneyExcess());
        assertNumber("-2500", result.rows().get(1).moneyExcess());
        assertNumber("400", result.rows().get(2).moneyExcess());
        assertNumber("-900", result.total().moneyExcess());
        assertNumber("1", result.total().share());
        assertTrue(result.total().verdict().isEmpty());
        assertEquals(Optional.of(LocalDate.of(2020, 1, 1)), result.rows().get(0).firstHeld());
        assertEquals(Optional.of(LocalDate.of(2020, 3, 2)), result.rows().get(1).firstHeld());
        assertEquals(Optional.of(LocalDate.of(2021, 5, 3)), result.rows().get(2).firstHeld());
    }

    @Test
    public void testLeadFigures()
    {
        // spec "Bets behind, core ahead": the bets hold 30% and earned 2,100 less, the core earned 1,200 more
        var result = scoreboard(coreAndTwoBets(), split(Map.of("loss", bet("loss"), "gain", bet("gain")), "core"));
        assertNumber("0.3", result.betShare());
        assertNumber("-2100", result.betExcess());
        assertNumber("1200", result.coreExcess());
        assertTrue(result.hasBets());
        assertTrue(result.hasCore());
    }

    @Test
    public void testNoBets()
    {
        // spec "No bets": the core row and the total row only
        var result = scoreboard(mirror(compared("a", "60000", "100", "60000", "2020-01-01"),
                        compared("b", "40000", "50", "40000", "2020-01-01")), split("a", "b"));
        assertFalse(result.hasBets());
        assertEquals(1, result.rows().size());
        assertTrue(result.rows().get(0).core());
        assertNumber("150", result.total().moneyExcess());
        assertNumber("0", result.betShare());
    }

    @Test
    public void testSoldBet()
    {
        // spec "Sold bet": a share of 0%, marked sold, -300
        var result = scoreboard(mirror(compared("core", "80000", "500", "80000", "2020-01-01"),
                        compared("gone", "0", "-300", "5000", "2021-01-04")),
                        split(Map.of("gone", bet("gone")), "core"));
        var sold = result.rows().get(1);
        assertTrue(sold.sold());
        assertNumber("0", sold.share());
        assertNumber("-300", sold.moneyExcess());
        assertFalse(result.rows().get(0).sold());
    }

    @Test
    public void testExcessPerYear()
    {
        // spec "Excess per year": an average capital of 10,000 over 4 years and 1,000 less than the benchmark: -2.50 pp
        var result = scoreboard(mirror(compared("bet", "11000", "-1000", "10000", "2020-01-01")),
                        split(Map.of("bet", bet("bet"))));
        assertNumber("-0.025", result.rows().get(0).perYear().orElseThrow());
        assertNumber("-0.025", result.total().perYear().orElseThrow());
    }

    @Test
    public void testRowHeldUnderAYearShowsNoExcessPerYear()
    {
        // spec "Held under a year": held for 6 months to the closing date, 1,000 less than the benchmark: a dash
        var result = scoreboard(mirror(compared("short", "11000", "-1000", "1250", "2023-07-01"),
                        compared("long", "11000", "-1000", "10000", "2020-01-01")),
                        split(Map.of("short", bet("short"), "long", bet("long"))));
        var rows = result.rows();
        var shortRow = rows.stream().filter(r -> r.label().contains("short")).findFirst().orElseThrow();
        var longRow = rows.stream().filter(r -> r.label().contains("long")).findFirst().orElseThrow();
        assertTrue(shortRow.perYear().isEmpty());
        assertNumber("-0.025", longRow.perYear().orElseThrow());
    }

    @Test
    public void testNoCapitalMeansNoExcessPerYear()
    {
        var result = scoreboard(mirror(compared("bet", "11000", "-1000", "0", "2020-01-01")),
                        split(Map.of("bet", bet("bet"))));
        assertTrue(result.rows().get(0).perYear().isEmpty());
    }

    @Test
    public void testGroupedInstrumentsAreOneRowWithTheSum()
    {
        // spec "Two funds in one bet"
        var group = new Assignment(Side.BET, "g:Emerging markets", "Emerging markets", Optional.empty(), false);
        var result = scoreboard(mirror(compared("core", "50000", "0", "50000", "2020-01-01"),
                        compared("e1", "20000", "-700", "20000", "2020-02-03"),
                        compared("e2", "30000", "-300", "30000", "2020-04-01")),
                        split(Map.of("e1", group, "e2", group), "core"));
        assertEquals(2, result.rows().size());
        var row = result.rows().get(1);
        assertEquals("Emerging markets", row.label());
        assertNumber("-1000", row.moneyExcess());
        assertNumber("0.5", row.share());
        assertEquals(2, row.members().size());
        assertEquals(Optional.of(LocalDate.of(2020, 2, 3)), row.firstHeld());
    }

    @Test
    public void testTotalEqualsTheLeadCardFigure()
    {
        // spec "Same figure": the total row is the money excess of the comparison, by construction
        var mirror = coreAndTwoBets();
        var result = scoreboard(mirror, split(Map.of("loss", bet("loss"), "gain", bet("gain")), "core"));
        var lead = BenchmarkComparison.beforeTax(mirror).orElseThrow();
        assertEquals(0, lead.difference().compareTo(result.total().moneyExcess()));
    }

    @Test
    public void testInstrumentLeftOutIsInNoRowAndTheCardKnowsWhy()
    {
        // spec "Instrument left out": it is in no row, the coverage and the reason are carried
        var mirror = mirror(Map.of(Exclusion.INCOMPLETE_TRADES, 1), "90000", "100000",
                        compared("core", "90000", "10", "90000", "2020-01-01"));
        var result = scoreboard(mirror, split("core"));
        assertEquals(1, result.rows().size());
        assertNumber("0.9", result.coverage());
        assertEquals(Map.of(Exclusion.INCOMPLETE_TRADES, 1), result.leftOut());
    }

    @Test
    public void testNothingComparedMeansNoCard()
    {
        assertTrue(BetScoreboard.of(mirror(), WINDOW, split(), Optional.empty(), PRICES).isEmpty());
    }

    // ---- the verdict (spec "Luck verdict per row")

    /** Sixty months of excess with the given annual mean and tracking error, alternating around the mean. */
    private static List<MonthlyReturns.Month> months(int count, double meanPerYear, double trackingError)
    {
        var out = new ArrayList<MonthlyReturns.Month>();
        var mean = meanPerYear / 12;
        // two values around the mean, whose sample standard deviation gives the tracking error
        var spread = trackingError / Math.sqrt(12) * Math.sqrt((count - 1.0) / count);
        var day = LocalDate.of(2019, 1, 1);
        for (int i = 0; i < count; i++)
        {
            var benchmark = 0.004 + (i % 7) * 0.001;
            out.add(new MonthlyReturns.Month(day, day.plusMonths(1), benchmark + mean + (i % 2 == 0 ? spread : -spread),
                            benchmark));
            day = day.plusMonths(1);
        }
        return out;
    }

    @Test
    public void testLargeGapShortHistory()
    {
        // spec "Large gap, short history": 20 months say so, whatever the gap
        var verdict = BetScoreboard.verdict(months(20, -0.30, 0.05));
        assertEquals(VerdictKind.TOO_SHORT, verdict.kind());
        assertEquals(20, verdict.months());
        assertTrue(verdict.yearsNeeded().isEmpty());
    }

    @Test
    public void testConsistentWithLuck()
    {
        // spec "Consistent with luck": a mean of -2.0% and a tracking error of 10% give -0.20 and about 96 years
        var months = months(60, -0.02, 0.10);
        var risk = MonthlyReturns.risk(months).orElseThrow();
        assertEquals(-0.20, risk.informationRatio().orElseThrow(), 1e-9);
        var verdict = BetScoreboard.verdict(months);
        assertEquals(VerdictKind.LUCK, verdict.kind());
        assertEquals(60, verdict.months());
        assertEquals(96.04, verdict.yearsNeeded().orElseThrow(), 0.01);
    }

    @Test
    public void testDistinguishable()
    {
        // spec "Distinguishable": +9.0% against a tracking error of 8% over 5 years
        var verdict = BetScoreboard.verdict(months(60, 0.09, 0.08));
        assertEquals(VerdictKind.DISTINGUISHABLE, verdict.kind());
        assertTrue(verdict.yearsNeeded().orElseThrow() < 5);
    }

    @Test
    public void testRowsWithoutInstrumentReturnsHaveNoMonths()
    {
        var result = scoreboard(coreAndTwoBets(), split(Map.of("loss", bet("loss"), "gain", bet("gain")), "core"));
        for (var row : result.rows())
        {
            assertEquals(VerdictKind.TOO_SHORT, row.verdict().orElseThrow().kind());
            assertEquals(0, row.verdict().orElseThrow().months());
        }
    }

    @Test
    public void testMonthsOfAGroupFromTheIntervals()
    {
        var window = new Period(Kind.SINCE_FIRST_TRADE, LocalDate.of(2024, 1, 15), LocalDate.of(2024, 4, 15), true);
        var prices = new BenchmarkPrices(Map.of(LocalDate.of(2024, 1, 15), d("100"), LocalDate.of(2024, 2, 15), d("101"),
                        LocalDate.of(2024, 3, 15), d("102.01"), LocalDate.of(2024, 4, 15), d("103.0301")), "EUR", "EUR",
                        Map.of());
        var starts = List.of(LocalDate.of(2024, 1, 15), LocalDate.of(2024, 2, 15), LocalDate.of(2024, 3, 15));
        var intervals = new ArrayList<InstrumentReturns.Interval>();
        for (int i = 0; i < 3; i++)
        {
            var held = new HashMap<String, InstrumentReturns.Held>();
            // "a" is worth 3,000 and returns 2%, "b" 1,000 and 6%; in the last month "b" is sold and "a" has no return
            held.put("a", new InstrumentReturns.Held(d("3000"), d("3060"), i == 2 ? Optional.empty() : Optional.of(d("0.02"))));
            held.put("b", i == 2 ? new InstrumentReturns.Held(d("1000"), d("0"), Optional.of(d("0.5")))
                            : new InstrumentReturns.Held(d("1000"), d("1060"), Optional.of(d("0.06"))));
            intervals.add(new InstrumentReturns.Interval(starts.get(i), starts.get(i).plusMonths(1), held));
        }
        var returns = Optional.of(new InstrumentReturns(intervals));
        var months = BetScoreboard.months(Set.of("a", "b"), window, returns, prices);
        // the weighted return of the instruments held throughout: (3000 * 2% + 1000 * 6%) / 4000 = 3%
        assertEquals(2, months.size());
        assertEquals(0.03, months.get(0).portfolio(), 1e-12);
        assertEquals(0.01, months.get(0).benchmark(), 1e-9);
        // the last month: "a" has no return and "b" was sold, so the group was not held throughout
        assertEquals(LocalDate.of(2024, 3, 15), months.get(1).closing());
        assertEquals(2, BetScoreboard.months(Set.of("a"), window, returns, prices).size());
        assertEquals(0.02, BetScoreboard.months(Set.of("a"), window, returns, prices).get(0).portfolio(), 1e-12);
    }
}
