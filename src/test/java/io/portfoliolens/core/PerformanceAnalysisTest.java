package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.InstrumentEvidence.AssetType;
import io.portfoliolens.core.PerformanceAnalysis.InstrumentResult;
import io.portfoliolens.core.PerformanceAnalysis.LotExclusion;
import io.portfoliolens.core.PerformancePeriods.Kind;
import io.portfoliolens.core.PerformancePeriods.Period;
import io.portfoliolens.source.PpModel.InstrumentExpenses;
import io.portfoliolens.source.PpModel.InstrumentGains;
import io.portfoliolens.source.PpModel.InstrumentIncome;
import io.portfoliolens.source.PpModel.InstrumentPerformance;
import io.portfoliolens.source.PpModel.InstrumentPerformances;
import io.portfoliolens.source.PpModel.InstrumentTimeWeighted;
import io.portfoliolens.source.PpModel.InstrumentValuation;
import io.portfoliolens.source.PpModel.Performance;
import io.portfoliolens.source.PpModel.PerformanceBreakdown;
import io.portfoliolens.source.PpModel.Trade;
import io.portfoliolens.source.PpModel.TradeWarning;
import io.portfoliolens.source.PpModel.Trades;

/** Calculation tests on synthetic figures; names and uuids are invented. */
public class PerformanceAnalysisTest
{
    private static final LocalDate OPENING = LocalDate.of(2025, 12, 31);
    private static final LocalDate CLOSING = LocalDate.of(2026, 5, 20);
    private static final Period YTD = new Period(Kind.YEAR_TO_DATE, OPENING, CLOSING, true);

    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static InstrumentPerformance item(String uuid, String opening, String closing, String realized,
                    String unrealized, String currencyReal, String currencyUnreal, String dividends, String fees,
                    String taxes, String annualized)
    {
        return new InstrumentPerformance(uuid, "Name " + uuid, "EUR",
                        Optional.of(new InstrumentValuation(d("10"), d(opening), d(closing), d("0"))),
                        Optional.of(new InstrumentGains(d(realized), d(currencyReal), d(unrealized), d(currencyUnreal))),
                        Optional.of(new InstrumentIncome(d(dividends), 1, Optional.empty())),
                        Optional.of(new InstrumentExpenses(d(fees), d(taxes))), Optional.empty(),
                        Optional.of(new InstrumentTimeWeighted(Optional.empty(),
                                        annualized == null ? Optional.empty() : Optional.of(d(annualized)))),
                        Optional.empty());
    }

    private static Performance performance(String opening, String closing, String deposits)
    {
        var zero = d("0");
        return new Performance(OPENING, CLOSING, "EUR", Optional.empty(), Optional.empty(),
                        new PerformanceBreakdown(d(opening), zero, zero, zero, zero, zero, zero, d(deposits),
                                        d(closing)));
    }

    private static InstrumentPerformances instruments(InstrumentPerformance... items)
    {
        return new InstrumentPerformances(OPENING, CLOSING, "EUR", List.of(items));
    }

    private static Trade lot(String uuid, String start, String end, String shares, String entry, String direction)
    {
        return new Trade(end == null ? "open" : "closed", direction, uuid, "Name " + uuid,
                        LocalDate.parse(start).atStartOfDay(),
                        Optional.ofNullable(end).map(e -> LocalDate.parse(e).atStartOfDay()), d(shares),
                        Optional.ofNullable(entry).map(BigDecimal::new), Optional.empty(), Optional.empty(),
                        Optional.empty(), 0);
    }

    private static Trades trades(List<Trade> items, TradeWarning... warnings)
    {
        return new Trades("EUR", CLOSING, items, List.of(warnings));
    }

    private static InstrumentResult find(PerformanceAnalysis.PeriodResult result, String uuid)
    {
        return result.instruments().stream().filter(i -> i.uuid().equals(uuid)).findFirst().orElseThrow();
    }

    private static InstrumentKind anyKind(String uuid)
    {
        return InstrumentKind.OTHER;
    }

    @Test
    public void testContributionOfAHeldPosition()
    {
        var position = item("u-1", "1000", "1500", "100", "400", "5", "7", "50", "10", "15", null);
        assertEquals(d("525"), PerformanceAnalysis.contribution(position));
        assertEquals(d("12"), PerformanceAnalysis.currencyPart(position));
    }

    @Test
    public void testMissingGroupsCountAsZero()
    {
        var bare = new InstrumentPerformance("u-1", "n", "EUR", Optional.empty(), Optional.empty(), Optional.empty(),
                        Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty());
        assertEquals(BigDecimal.ZERO, PerformanceAnalysis.contribution(bare));
        assertEquals(BigDecimal.ZERO, PerformanceAnalysis.currencyPart(bare));
    }

    @Test
    public void testResidualMakesInstrumentsAndCashEqualThePortfolioChange()
    {
        // change = 11640 - 10000 - 500 = 1140
        var a = item("u-1", "6000", "6500", "0", "400", "0", "20", "30", "5", "5", null); // 420
        var b = item("u-2", "4000", "4300", "100", "180", "0", "0", "10", "0", "0", null); // 290
        var c = item("u-3", "0", "840", "0", "0", "0", "0", "0", "0", "0", null); // 0
        var result = PerformanceAnalysis.analyse(YTD, performance("10000", "11640", "500"),
                        instruments(a, b, c), trades(List.of()), PerformanceAnalysisTest::anyKind);

        assertEquals(d("1140"), result.performanceChange());
        assertEquals(d("710"), result.instrumentContributions());
        assertEquals(d("430"), result.cashAndOther());
        assertEquals(result.performanceChange(), result.instrumentContributions().add(result.cashAndOther()));
    }

    @Test
    public void testCashAndOtherExample()
    {
        // change 1000 and contributions 960 leave 40
        var a = item("u-1", "0", "0", "0", "960", "0", "0", "0", "0", "0", null);
        var result = PerformanceAnalysis.analyse(YTD, performance("5000", "6000", "0"), instruments(a),
                        trades(List.of()), PerformanceAnalysisTest::anyKind);
        assertEquals(d("40"), result.cashAndOther());
    }

    @Test
    public void testLotCarriedIntoThePeriodGetsItsShareOfTheOpeningValue()
    {
        var position = item("u-1", "1200", "1500", "0", "0", "0", "0", "0", "0", "0", null);
        // two lots held at the opening (3 and 1 shares), one bought inside the period
        var lots = List.of(lot("u-1", "2024-02-01", null, "3", "800", "long"),
                        lot("u-1", "2025-06-01", null, "1", "300", "long"),
                        lot("u-1", "2026-03-02", null, "2", "700", "long"));
        var result = PerformanceAnalysis.analyse(YTD, performance("0", "0", "0"), instruments(position),
                        trades(lots), PerformanceAnalysisTest::anyKind);

        var windows = find(result, "u-1").lots();
        assertEquals(3, windows.size());
        var carried = windows.get(0);
        assertFalse(carried.startedInPeriod());
        assertEquals(OPENING, carried.start());
        assertEquals(CLOSING, carried.end());
        assertTrue(carried.open());
        assertEquals(0, d("900").compareTo(carried.capital().orElseThrow()));
        assertEquals(0, d("300").compareTo(windows.get(1).capital().orElseThrow()));
        var inside = windows.get(2);
        assertTrue(inside.startedInPeriod());
        assertEquals(LocalDate.of(2026, 3, 2), inside.start());
        assertEquals(Optional.of(d("700")), inside.capital());
        var window = find(result, "u-1").holdingWindow().orElseThrow();
        assertEquals(OPENING, window.start());
        assertEquals(CLOSING, window.end());
    }

    @Test
    public void testPartiallySoldInstrumentHasAClosedAndAnOpenLot()
    {
        var position = item("u-1", "1000", "400", "150", "0", "0", "0", "0", "0", "0", "0.05");
        var lots = List.of(lot("u-1", "2025-01-10", "2026-02-15", "6", "600", "long"),
                        lot("u-1", "2025-01-10", null, "4", "400", "long"));
        var result = PerformanceAnalysis.analyse(YTD, performance("0", "0", "0"), instruments(position),
                        trades(lots), PerformanceAnalysisTest::anyKind);

        var instrument = find(result, "u-1");
        var closed = instrument.lots().get(0);
        assertEquals(LocalDate.of(2026, 2, 15), closed.end());
        assertFalse(closed.open());
        assertEquals(0, d("600").compareTo(closed.capital().orElseThrow()));
        assertTrue(instrument.lots().get(1).open());
        assertEquals(OPENING, instrument.holdingWindow().orElseThrow().start());
        assertEquals(CLOSING, instrument.holdingWindow().orElseThrow().end());
        assertEquals(2, result.includedLots().size());
    }

    @Test
    public void testLotsOutsideThePeriodAreIgnored()
    {
        var position = item("u-1", "100", "100", "0", "0", "0", "0", "0", "0", "0", null);
        var lots = List.of(lot("u-1", "2024-01-10", "2025-12-31", "5", "500", "long"), // ended on the opening date
                        lot("u-1", "2026-05-21", null, "1", "100", "long"), // after the closing date
                        lot("u-1", "2025-01-10", "2026-01-15", "4", "400", "long"));
        var result = PerformanceAnalysis.analyse(YTD, performance("0", "0", "0"), instruments(position),
                        trades(lots), PerformanceAnalysisTest::anyKind);
        var windows = find(result, "u-1").lots();
        assertEquals(1, windows.size());
        assertEquals(LocalDate.of(2026, 1, 15), windows.get(0).end());
    }

    @Test
    public void testRecentPurchaseIsAShortHoldingWithoutAnnualizedReturn()
    {
        var position = item("u-1", "0", "100", "0", "5", "0", "0", "0", "0", "0", "0.40");
        var lots = List.of(lot("u-1", "2026-05-08", null, "1", "95", "long")); // 12 days before closing
        var result = PerformanceAnalysis.analyse(YTD, performance("0", "0", "0"), instruments(position),
                        trades(lots), PerformanceAnalysisTest::anyKind);
        var instrument = find(result, "u-1");
        assertEquals(12, instrument.holdingWindow().orElseThrow().days());
        assertTrue(instrument.shortHolding());
        assertEquals(Optional.empty(), instrument.annualizedReturn());
    }

    @Test
    public void testHoldingOfThirtyDaysIsNotShort()
    {
        var position = item("u-1", "0", "100", "0", "5", "0", "0", "0", "0", "0", null);
        var lots = List.of(lot("u-1", "2026-04-20", null, "1", "95", "long")); // 30 days
        var result = PerformanceAnalysis.analyse(YTD, performance("0", "0", "0"), instruments(position),
                        trades(lots), PerformanceAnalysisTest::anyKind);
        assertFalse(find(result, "u-1").shortHolding());
    }

    @Test
    public void testAnnualizedReturnOnlyForWindowsOfAtLeastOneYear()
    {
        var oneYear = new Period(Kind.SINCE_FIRST_TRADE, LocalDate.of(2025, 5, 19), CLOSING, true);
        var position = item("u-1", "0", "100", "0", "5", "0", "0", "0", "0", "0", "0.07");
        var exactYear = List.of(lot("u-1", "2025-05-20", null, "1", "95", "long"));
        var result = PerformanceAnalysis.analyse(oneYear, performance("0", "0", "0"), instruments(position),
                        trades(exactYear), PerformanceAnalysisTest::anyKind);
        assertEquals(Optional.of(d("0.07")), find(result, "u-1").annualizedReturn());

        var shorter = List.of(lot("u-1", "2025-05-21", null, "1", "95", "long"));
        result = PerformanceAnalysis.analyse(oneYear, performance("0", "0", "0"), instruments(position),
                        trades(shorter), PerformanceAnalysisTest::anyKind);
        assertEquals(Optional.empty(), find(result, "u-1").annualizedReturn());
    }

    @Test
    public void testWarnedInstrumentIsIncompleteAndOthersAreNot()
    {
        var warned = item("u-1", "100", "120", "0", "20", "0", "0", "0", "0", "0", null);
        var fine = item("u-2", "100", "130", "0", "30", "0", "0", "0", "0", "0", null);
        var lots = List.of(lot("u-2", "2024-01-10", null, "1", "90", "long"));
        var warning = new TradeWarning("u-1", "Name u-1", "no-holdings-for-sell");
        var result = PerformanceAnalysis.analyse(YTD, performance("0", "0", "0"), instruments(warned, fine),
                        trades(lots, warning), PerformanceAnalysisTest::anyKind);

        var incomplete = find(result, "u-1");
        assertTrue(incomplete.incomplete());
        assertEquals(Optional.empty(), incomplete.holdingWindow());
        assertTrue(incomplete.lots().isEmpty());
        assertEquals(d("20"), incomplete.contribution());
        var other = find(result, "u-2");
        assertFalse(other.incomplete());
        assertTrue(other.holdingWindow().isPresent());
    }

    @Test
    public void testShortAndUnknownDirectionLotsAreExcludedWithReason()
    {
        var position = item("u-1", "0", "50", "0", "5", "0", "0", "0", "0", "0", null);
        var lots = List.of(lot("u-1", "2026-01-10", null, "2", null, "short"),
                        lot("u-1", "2026-01-11", null, "1", "10", "sideways"),
                        lot("u-1", "2026-01-12", null, "1", null, "long"));
        var result = PerformanceAnalysis.analyse(YTD, performance("0", "0", "0"), instruments(position),
                        trades(lots), PerformanceAnalysisTest::anyKind);
        var windows = find(result, "u-1").lots();
        assertEquals(Optional.of(LotExclusion.SHORT), windows.get(0).exclusion());
        assertEquals(Optional.of(LotExclusion.UNKNOWN_DIRECTION), windows.get(1).exclusion());
        assertEquals(Optional.of(LotExclusion.NO_ENTRY_VALUE), windows.get(2).exclusion());
        assertTrue(windows.stream().noneMatch(w -> w.included()));
        assertEquals(Optional.empty(), find(result, "u-1").holdingWindow());
        assertTrue(result.includedLots().isEmpty());
    }

    @Test
    public void testCarriedLotWithoutOpeningValueIsExcluded()
    {
        var bare = new InstrumentPerformance("u-1", "n", "EUR", Optional.empty(), Optional.empty(), Optional.empty(),
                        Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty());
        var lots = List.of(lot("u-1", "2024-01-10", null, "1", "90", "long"));
        var result = PerformanceAnalysis.analyse(YTD, performance("0", "0", "0"), instruments(bare), trades(lots),
                        PerformanceAnalysisTest::anyKind);
        assertEquals(Optional.of(LotExclusion.NO_OPENING_CAPITAL), find(result, "u-1").lots().get(0).exclusion());
    }

    @Test
    public void testInstrumentSoldDuringThePeriodKeepsItsContribution()
    {
        var sold = item("u-1", "500", "0", "80", "0", "0", "0", "6", "1", "2", null);
        var lots = List.of(lot("u-1", "2024-01-10", "2026-03-10", "5", "420", "long"));
        var result = PerformanceAnalysis.analyse(YTD, performance("500", "583", "0"), instruments(sold),
                        trades(lots), PerformanceAnalysisTest::anyKind);
        assertEquals(d("83"), find(result, "u-1").contribution());
        assertEquals(LocalDate.of(2026, 3, 10), find(result, "u-1").holdingWindow().orElseThrow().end());
    }

    @Test
    public void testKindGroupsPlusResidualEqualTheChange()
    {
        var fund = item("f-1", "0", "0", "0", "300", "0", "20", "10", "5", "0", null); // 305, currency 20
        var fund2 = item("f-2", "0", "0", "0", "100", "0", "0", "0", "0", "0", null); // 100
        var share = item("s-1", "0", "0", "50", "70", "3", "4", "20", "0", "10", null); // 130, currency 7
        var other = item("o-1", "0", "0", "0", "-40", "0", "0", "0", "0", "0", null); // -40
        var kinds = Map.of("f-1", InstrumentKind.of(Optional.of(AssetType.FUND)), "f-2", InstrumentKind.FUND,
                        "s-1", InstrumentKind.of(Optional.of(AssetType.DEPOSITARY_RECEIPT)), "o-1",
                        InstrumentKind.of(Optional.empty()));
        var result = PerformanceAnalysis.analyse(YTD, performance("1000", "1750", "200"),
                        instruments(fund, fund2, share, other), trades(List.of()), kinds::get);

        var totals = result.kinds();
        assertEquals(List.of(InstrumentKind.FUND, InstrumentKind.SHARE, InstrumentKind.OTHER),
                        totals.stream().map(PerformanceAnalysis.KindTotal::kind).toList());
        assertEquals(d("405"), totals.get(0).contribution());
        assertEquals(d("20"), totals.get(0).currencyPart());
        assertEquals(2, totals.get(0).instruments());
        assertEquals(d("130"), totals.get(1).contribution());
        assertEquals(d("7"), totals.get(1).currencyPart());
        assertEquals(d("-40"), totals.get(2).contribution());
        var groupSum = totals.stream().map(PerformanceAnalysis.KindTotal::contribution).reduce(BigDecimal.ZERO,
                        BigDecimal::add);
        assertEquals(d("495"), groupSum);
        assertEquals(result.performanceChange(), groupSum.add(result.cashAndOther()));
        assertEquals(d("550"), result.performanceChange());
    }

    @Test
    public void testClassifierTypesMapToKinds()
    {
        assertEquals(InstrumentKind.FUND, InstrumentKind.of(Optional.of(AssetType.FUND)));
        assertEquals(InstrumentKind.SHARE, InstrumentKind.of(Optional.of(AssetType.EQUITY)));
        assertEquals(InstrumentKind.OTHER, InstrumentKind.of(Optional.of(AssetType.OTHER_NON_EQUITY)));
        assertEquals(InstrumentKind.OTHER, InstrumentKind.of(Optional.of(AssetType.CASH)));
    }

    @Test
    public void testFirstTradeDate()
    {
        var items = List.of(lot("u-1", "2024-09-02", null, "1", "1", "long"),
                        lot("u-2", "2023-01-05", "2024-01-01", "1", "1", "long"));
        assertEquals(Optional.of(LocalDate.of(2023, 1, 5)),
                        PerformanceAnalysis.firstTradeDate(trades(items)));
        assertEquals(Optional.empty(), PerformanceAnalysis.firstTradeDate(trades(List.of())));
    }
}
