// Port of PerformanceAnalysisTest: calculation tests on synthetic figures; names and uuids are invented.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import { type InstrumentKind, instrumentKindOf } from "../../src/core/instrument_kind.ts";
import {
  analyse,
  contribution,
  currencyPart,
  firstTradeDate,
  holdingDays,
  includedLots,
  instrumentContributions,
  type InstrumentResult,
  lotIncluded,
  type PeriodResult,
} from "../../src/core/performance_analysis.ts";
import type { Period } from "../../src/core/performance_periods.ts";
import type {
  InstrumentPerformance,
  InstrumentPerformances,
  Performance,
  Trade,
  Trades,
  TradeWarning,
} from "../../src/source/pp_model.ts";
import { assertDec } from "../support/decimal.ts";

const OPENING = "2025-12-31";
const CLOSING = "2026-05-20";
const YTD: Period = { kind: "YEAR_TO_DATE", opening: OPENING, closing: CLOSING, available: true };
const d = (value: string) => new Dec(value);

function item(
  uuid: string,
  opening: string,
  closing: string,
  realized: string,
  unrealized: string,
  currencyReal: string,
  currencyUnreal: string,
  dividends: string,
  fees: string,
  taxes: string,
  annualized: string | null,
): InstrumentPerformance {
  return {
    uuid,
    name: `Name ${uuid}`,
    currencyCode: "EUR",
    valuation: { shares: d("10"), openingValue: d(opening), closingValue: d(closing), periodCostBasis: d("0") },
    gains: {
      realizedCapitalGains: d(realized),
      realizedCurrencyComponent: d(currencyReal),
      unrealizedCapitalGains: d(unrealized),
      unrealizedCurrencyComponent: d(currencyUnreal),
    },
    income: { dividends: d(dividends), dividendCount: 1, lastDividend: null },
    expenses: { fees: d(fees), taxes: d(taxes) },
    moneyWeighted: null,
    timeWeighted: { ttwror: null, ttwrorAnnualized: annualized == null ? null : d(annualized) },
    risk: null,
  };
}

const bare = (uuid: string): InstrumentPerformance => ({
  uuid,
  name: "n",
  currencyCode: "EUR",
  valuation: null,
  gains: null,
  income: null,
  expenses: null,
  moneyWeighted: null,
  timeWeighted: null,
  risk: null,
});

function performance(opening: string, closing: string, deposits: string): Performance {
  const zero = d("0");
  return {
    openingDate: OPENING,
    closingDate: CLOSING,
    reportingCurrency: "EUR",
    ttwror: null,
    irr: null,
    breakdown: {
      openingValue: d(opening),
      unrealizedCapitalGains: zero,
      realizedCapitalGains: zero,
      income: zero,
      fees: zero,
      taxes: zero,
      currencyGains: zero,
      netDeposits: d(deposits),
      closingValue: d(closing),
    },
  };
}

const instruments = (...items: InstrumentPerformance[]): InstrumentPerformances => ({
  openingDate: OPENING,
  closingDate: CLOSING,
  reportingCurrency: "EUR",
  items,
});

function lot(uuid: string, start: string, end: string | null, shares: string, entry: string | null, direction: string) {
  return {
    status: end == null ? "open" : "closed",
    direction,
    instrumentUuid: uuid,
    instrumentName: `Name ${uuid}`,
    start: `${start}T00:00:00`,
    end: end == null ? null : `${end}T00:00:00`,
    shares: d(shares),
    entryValue: entry == null ? null : d(entry),
    exitValue: null,
    profitLoss: null,
    returnRate: null,
    holdingPeriodDays: 0,
  } satisfies Trade;
}

const trades = (items: Trade[], ...warnings: TradeWarning[]): Trades => ({
  reportingCurrency: "EUR",
  valuationDate: CLOSING,
  items,
  warnings,
});

const find = (result: PeriodResult, uuid: string): InstrumentResult =>
  result.instruments.find((i) => i.performance.uuid === uuid)!;
const anyKind = (): InstrumentKind => "OTHER";
const none = performance("0", "0", "0");

Deno.test("PerformanceAnalysisTest.testContributionOfAHeldPosition", () => {
  const position = item("u-1", "1000", "1500", "100", "400", "5", "7", "50", "10", "15", null);
  assertDec(contribution(position), "525");
  assertDec(currencyPart(position), "12");
});

Deno.test("PerformanceAnalysisTest.testMissingGroupsCountAsZero", () => {
  assertDec(contribution(bare("u-1")), 0);
  assertDec(currencyPart(bare("u-1")), 0);
});

Deno.test("PerformanceAnalysisTest.testResidualMakesInstrumentsAndCashEqualThePortfolioChange", () => {
  // change = 11640 - 10000 - 500 = 1140
  const a = item("u-1", "6000", "6500", "0", "400", "0", "20", "30", "5", "5", null); // 420
  const b = item("u-2", "4000", "4300", "100", "180", "0", "0", "10", "0", "0", null); // 290
  const c = item("u-3", "0", "840", "0", "0", "0", "0", "0", "0", "0", null); // 0
  const result = analyse(YTD, performance("10000", "11640", "500"), instruments(a, b, c), trades([]), anyKind);
  assertDec(result.performanceChange, "1140");
  assertDec(instrumentContributions(result), "710");
  assertDec(result.cashAndOther, "430");
  assert(result.performanceChange.eq(instrumentContributions(result).plus(result.cashAndOther)));
});

Deno.test("PerformanceAnalysisTest.testCashAndOtherExample", () => {
  // change 1000 and contributions 960 leave 40
  const a = item("u-1", "0", "0", "0", "960", "0", "0", "0", "0", "0", null);
  const result = analyse(YTD, performance("5000", "6000", "0"), instruments(a), trades([]), anyKind);
  assertDec(result.cashAndOther, "40");
});

Deno.test("PerformanceAnalysisTest.testLotCarriedIntoThePeriodGetsItsShareOfTheOpeningValue", () => {
  const position = item("u-1", "1200", "1500", "0", "0", "0", "0", "0", "0", "0", null);
  // two lots held at the opening (3 and 1 shares), one bought inside the period
  const lots = [
    lot("u-1", "2024-02-01", null, "3", "800", "long"),
    lot("u-1", "2025-06-01", null, "1", "300", "long"),
    lot("u-1", "2026-03-02", null, "2", "700", "long"),
  ];
  const result = analyse(YTD, none, instruments(position), trades(lots), anyKind);
  const windows = find(result, "u-1").lots;
  assertEquals(windows.length, 3);
  const carried = windows[0];
  assertFalse(carried.startedInPeriod);
  assertEquals(carried.start, OPENING);
  assertEquals(carried.end, CLOSING);
  assert(carried.open);
  assertDec(carried.capital, "900");
  assertDec(windows[1].capital, "300");
  const inside = windows[2];
  assert(inside.startedInPeriod);
  assertEquals(inside.start, "2026-03-02");
  assertDec(inside.capital, "700");
  const window = find(result, "u-1").holdingWindow!;
  assertEquals(window.start, OPENING);
  assertEquals(window.end, CLOSING);
});

Deno.test("PerformanceAnalysisTest.testPartiallySoldInstrumentHasAClosedAndAnOpenLot", () => {
  const position = item("u-1", "1000", "400", "150", "0", "0", "0", "0", "0", "0", "0.05");
  const lots = [
    lot("u-1", "2025-01-10", "2026-02-15", "6", "600", "long"),
    lot("u-1", "2025-01-10", null, "4", "400", "long"),
  ];
  const result = analyse(YTD, none, instruments(position), trades(lots), anyKind);
  const instrument = find(result, "u-1");
  const closed = instrument.lots[0];
  assertEquals(closed.end, "2026-02-15");
  assertFalse(closed.open);
  assertDec(closed.capital, "600");
  assert(instrument.lots[1].open);
  assertEquals(instrument.holdingWindow!.start, OPENING);
  assertEquals(instrument.holdingWindow!.end, CLOSING);
  assertEquals(includedLots(result).length, 2);
});

Deno.test("PerformanceAnalysisTest.testLotsOutsideThePeriodAreIgnored", () => {
  const position = item("u-1", "100", "100", "0", "0", "0", "0", "0", "0", "0", null);
  const lots = [
    lot("u-1", "2024-01-10", "2025-12-31", "5", "500", "long"), // ended on the opening date
    lot("u-1", "2026-05-21", null, "1", "100", "long"), // after the closing date
    lot("u-1", "2025-01-10", "2026-01-15", "4", "400", "long"),
  ];
  const windows = find(analyse(YTD, none, instruments(position), trades(lots), anyKind), "u-1").lots;
  assertEquals(windows.length, 1);
  assertEquals(windows[0].end, "2026-01-15");
});

Deno.test("PerformanceAnalysisTest.testRecentPurchaseIsAShortHoldingWithoutAnnualizedReturn", () => {
  const position = item("u-1", "0", "100", "0", "5", "0", "0", "0", "0", "0", "0.40");
  const lots = [lot("u-1", "2026-05-08", null, "1", "95", "long")]; // 12 days before closing
  const instrument = find(analyse(YTD, none, instruments(position), trades(lots), anyKind), "u-1");
  assertEquals(holdingDays(instrument.holdingWindow!), 12);
  assert(instrument.shortHolding);
  assertEquals(instrument.annualizedReturn, null);
});

Deno.test("PerformanceAnalysisTest.testHoldingOfThirtyDaysIsNotShort", () => {
  const position = item("u-1", "0", "100", "0", "5", "0", "0", "0", "0", "0", null);
  const lots = [lot("u-1", "2026-04-20", null, "1", "95", "long")]; // 30 days
  assertFalse(find(analyse(YTD, none, instruments(position), trades(lots), anyKind), "u-1").shortHolding);
});

Deno.test("PerformanceAnalysisTest.testAnnualizedReturnOnlyForWindowsOfAtLeastOneYear", () => {
  const oneYear: Period = { kind: "SINCE_FIRST_TRADE", opening: "2025-05-19", closing: CLOSING, available: true };
  const position = item("u-1", "0", "100", "0", "5", "0", "0", "0", "0", "0", "0.07");
  const exactYear = [lot("u-1", "2025-05-20", null, "1", "95", "long")];
  assertDec(
    find(analyse(oneYear, none, instruments(position), trades(exactYear), anyKind), "u-1").annualizedReturn,
    "0.07",
  );
  const shorter = [lot("u-1", "2025-05-21", null, "1", "95", "long")];
  assertEquals(
    find(analyse(oneYear, none, instruments(position), trades(shorter), anyKind), "u-1").annualizedReturn,
    null,
  );
});

Deno.test("PerformanceAnalysisTest.testWarnedInstrumentIsIncompleteAndOthersAreNot", () => {
  const warned = item("u-1", "100", "120", "0", "20", "0", "0", "0", "0", "0", null);
  const fine = item("u-2", "100", "130", "0", "30", "0", "0", "0", "0", "0", null);
  const lots = [lot("u-2", "2024-01-10", null, "1", "90", "long")];
  const warning = { instrumentUuid: "u-1", instrumentName: "Name u-1", code: "no-holdings-for-sell" };
  const result = analyse(YTD, none, instruments(warned, fine), trades(lots, warning), anyKind);
  const incomplete = find(result, "u-1");
  assert(incomplete.incomplete);
  assertEquals(incomplete.holdingWindow, null);
  assertEquals(incomplete.lots.length, 0);
  assertDec(incomplete.contribution, "20");
  const other = find(result, "u-2");
  assertFalse(other.incomplete);
  assert(other.holdingWindow != null);
});

Deno.test("PerformanceAnalysisTest.testShortAndUnknownDirectionLotsAreExcludedWithReason", () => {
  const position = item("u-1", "0", "50", "0", "5", "0", "0", "0", "0", "0", null);
  const lots = [
    lot("u-1", "2026-01-10", null, "2", null, "short"),
    lot("u-1", "2026-01-11", null, "1", "10", "sideways"),
    lot("u-1", "2026-01-12", null, "1", null, "long"),
  ];
  const result = analyse(YTD, none, instruments(position), trades(lots), anyKind);
  const windows = find(result, "u-1").lots;
  assertEquals(windows.map((w) => w.exclusion), ["SHORT", "UNKNOWN_DIRECTION", "NO_ENTRY_VALUE"]);
  assert(!windows.some(lotIncluded));
  assertEquals(find(result, "u-1").holdingWindow, null);
  assertEquals(includedLots(result).length, 0);
});

Deno.test("PerformanceAnalysisTest.testCarriedLotWithoutOpeningValueIsExcluded", () => {
  const lots = [lot("u-1", "2024-01-10", null, "1", "90", "long")];
  const result = analyse(YTD, none, instruments(bare("u-1")), trades(lots), anyKind);
  assertEquals(find(result, "u-1").lots[0].exclusion, "NO_OPENING_CAPITAL");
});

Deno.test("PerformanceAnalysisTest.testInstrumentSoldDuringThePeriodKeepsItsContribution", () => {
  const sold = item("u-1", "500", "0", "80", "0", "0", "0", "6", "1", "2", null);
  const lots = [lot("u-1", "2024-01-10", "2026-03-10", "5", "420", "long")];
  const result = analyse(YTD, performance("500", "583", "0"), instruments(sold), trades(lots), anyKind);
  assertDec(find(result, "u-1").contribution, "83");
  assertEquals(find(result, "u-1").holdingWindow!.end, "2026-03-10");
});

Deno.test("PerformanceAnalysisTest.testKindGroupsPlusResidualEqualTheChange", () => {
  const fund = item("f-1", "0", "0", "0", "300", "0", "20", "10", "5", "0", null); // 305, currency 20
  const fund2 = item("f-2", "0", "0", "0", "100", "0", "0", "0", "0", "0", null); // 100
  const share = item("s-1", "0", "0", "50", "70", "3", "4", "20", "0", "10", null); // 130, currency 7
  const other = item("o-1", "0", "0", "0", "-40", "0", "0", "0", "0", "0", null); // -40
  const kinds: Record<string, InstrumentKind> = {
    "f-1": instrumentKindOf("FUND"),
    "f-2": "FUND",
    "s-1": instrumentKindOf("DEPOSITARY_RECEIPT"),
    "o-1": instrumentKindOf(null),
  };
  const result = analyse(
    YTD,
    performance("1000", "1750", "200"),
    instruments(fund, fund2, share, other),
    trades([]),
    (uuid) => kinds[uuid],
  );
  const totals = result.kinds;
  assertEquals(totals.map((t) => t.kind), ["FUND", "SHARE", "OTHER"]);
  assertDec(totals[0].contribution, "405");
  assertDec(totals[0].currencyPart, "20");
  assertEquals(totals[0].instruments, 2);
  assertDec(totals[1].contribution, "130");
  assertDec(totals[1].currencyPart, "7");
  assertDec(totals[2].contribution, "-40");
  const groupSum = totals.reduce((sum, t) => sum.plus(t.contribution), new Dec(0));
  assertDec(groupSum, "495");
  assert(result.performanceChange.eq(groupSum.plus(result.cashAndOther)));
  assertDec(result.performanceChange, "550");
});

Deno.test("PerformanceAnalysisTest.testClassifierTypesMapToKinds", () => {
  assertEquals(instrumentKindOf("FUND"), "FUND");
  assertEquals(instrumentKindOf("EQUITY"), "SHARE");
  assertEquals(instrumentKindOf("OTHER_NON_EQUITY"), "OTHER");
  assertEquals(instrumentKindOf("CASH"), "OTHER");
});

Deno.test("PerformanceAnalysisTest.testFirstTradeDate", () => {
  const items = [
    lot("u-1", "2024-09-02", null, "1", "1", "long"),
    lot("u-2", "2023-01-05", "2024-01-01", "1", "1", "long"),
  ];
  assertEquals(firstTradeDate(trades(items)), "2023-01-05");
  assertEquals(firstTradeDate(trades([])), null);
});
