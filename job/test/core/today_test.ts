// The figures of "Today" (change add-today-view) on invented values: a test per scenario of its specs.
import { assert, assertAlmostEquals, assertEquals } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import {
  flowsOf,
  holdingsOf,
  lastPriceDay,
  type MoneyFlow,
  partsOf,
  periodOf,
  securitiesValue,
  seriesDays,
  seriesOf,
  windowsOf,
  yearlyReturn,
} from "../../src/core/today.ts";
import type { Holding, Holdings, InstrumentPerformance, Trade, Trades } from "../../src/source/pp_model.ts";

const d = (value: number | string) => new Dec(value);
const n = (value: Dec | null) => value == null ? null : value.toNumber();

const holding = (uuid: string, value: number, priceDate: string | null, type = "instrument"): Holding => ({
  type,
  uuid,
  name: "Name " + uuid,
  shares: type === "instrument" ? d(10) : null,
  price: priceDate == null ? null : { value: d(value / 10), currency: "EUR", date: priceDate },
  valuation: { value: d(value), currency: "EUR" },
  weight: d(0),
  localValuation: null,
});
const holdings = (date: string, ...items: Holding[]): Holdings => ({
  date,
  reportingCurrency: "EUR",
  totalAssets: { value: d(0), currency: "EUR" },
  items,
});

interface Figures {
  open?: number;
  close?: number;
  cost?: number;
  held?: number;
  sold?: number;
  dividends?: number;
  fees?: number;
  taxes?: number;
}
const item = (uuid: string, f: Figures): InstrumentPerformance => ({
  uuid,
  name: "Name " + uuid,
  currencyCode: "EUR",
  valuation: {
    shares: d(10),
    openingValue: d(f.open ?? 0),
    closingValue: d(f.close ?? 0),
    periodCostBasis: d(f.cost ?? 0),
  },
  gains: {
    realizedCapitalGains: d(f.sold ?? 0),
    realizedCurrencyComponent: d(0),
    unrealizedCapitalGains: d(f.held ?? 0),
    unrealizedCurrencyComponent: d(0),
  },
  income: { dividends: d(f.dividends ?? 0), dividendCount: 1, lastDividend: null },
  expenses: { fees: d(f.fees ?? 0), taxes: d(f.taxes ?? 0) },
  moneyWeighted: null,
  timeWeighted: null,
  risk: null,
});
const performances = (...items: InstrumentPerformance[]) => ({
  openingDate: "2026-01-01",
  closingDate: "2026-07-20",
  reportingCurrency: "EUR",
  items,
});

const trade = (start: string, entry: number | null, end: string | null = null, exit: number | null = null): Trade => ({
  status: end == null ? "open" : "closed",
  direction: "long",
  instrumentUuid: "a",
  instrumentName: "Name a",
  start: start + "T00:00:00",
  end: end == null ? null : end + "T00:00:00",
  shares: d(10),
  entryValue: entry == null ? null : d(entry),
  exitValue: exit == null ? null : d(exit),
  profitLoss: null,
  returnRate: null,
  holdingPeriodDays: 1,
});
const trades = (items: Trade[], warned = false): Trades => ({
  reportingCurrency: "EUR",
  valuationDate: "2026-07-20",
  items,
  warnings: warned ? [{ instrumentUuid: "x", instrumentName: "Name x", code: "c" }] : [],
});

Deno.test("today: the value counts funds and shares without cash", () => {
  const all = holdings("2026-07-20", holding("a", 900, null), holding("c", 500, null, "cash-account"));
  assertEquals(n(securitiesValue(all)), 900);
});

Deno.test("today: one small price from the weekend leaves the last price day on Friday", () => {
  // 2026-07-19 is a Sunday
  const sunday = holdings("2026-07-19", holding("a", 9500, "2026-07-17"), holding("b", 500, "2026-07-19"));
  assertEquals(lastPriceDay(sunday), "2026-07-17");
});

Deno.test("today: half of the value with a price of the day makes it the last price day", () => {
  const morning = holdings("2026-07-20", holding("a", 500, "2026-07-20"), holding("b", 500, "2026-07-17"));
  assertEquals(lastPriceDay(morning), "2026-07-20");
  assertEquals(lastPriceDay(holdings("2026-07-20", holding("a", 500, "2026-07-21"))), "2026-07-20");
});

Deno.test("today: without dated prices for half of the value there is no last price day", () => {
  assertEquals(lastPriceDay(holdings("2026-07-20", holding("a", 900, null), holding("b", 100, "2026-07-20"))), null);
  assertEquals(lastPriceDay(holdings("2026-07-20")), null);
});

Deno.test("today: periods that open before the first trade are left out, except all", () => {
  assertEquals(windowsOf("2026-07-20", "2026-07-17", "2026-06-01"), [
    { kind: "DAY", opening: "2026-07-16" },
    { kind: "WEEK", opening: "2026-07-13" },
    { kind: "MONTH", opening: "2026-06-20" },
    { kind: "ALL", opening: "2026-05-31" },
  ]);
  assertEquals(windowsOf("2026-07-20", null, "2020-01-01").map((w) => w.kind), [
    "WEEK",
    "MONTH",
    "YEAR_TO_DATE",
    "ONE_YEAR",
    "ALL",
  ]);
});

Deno.test("today: money added in a month is not part of its gain", () => {
  const month = periodOf(
    { kind: "MONTH", opening: "2026-06-20" },
    performances(item("a", { open: 5000, close: 6000, held: 200 })),
  );
  assertEquals([n(month.gain), n(month.openingValue), n(month.added)], [200, 5000, 800]);
});

Deno.test("today: the parts add up to the gain since the first trade", () => {
  const since = performances(
    item("a", { close: 48250.4, held: 10420.1, dividends: 845.5, fees: 75.2 }),
    item("b", { sold: 1960, taxes: 800 }),
  );
  const parts = partsOf(since);
  assertEquals([n(parts.held), n(parts.sold), n(parts.dividends), n(parts.costs)], [10420.1, 1960, 845.5, -875.2]);
  const period = periodOf({ kind: "ALL", opening: "2020-12-31" }, since);
  assertEquals(n(period.gain), 12350.4);
  assertEquals(n(period.added), 35900);
});

Deno.test("today: the flows add up to the money put in, with the dividend tax spread over the dividends", () => {
  // bought for 1,010 with costs, dividends of 40 and 60 with 25 tax, worth 1,200 today
  const since = performances(item("a", { close: 1200, held: 200, dividends: 100, fees: 10, taxes: 25 }));
  const period = periodOf({ kind: "ALL", opening: "2024-01-01" }, since);
  const flows = flowsOf(
    trades([trade("2024-01-02", 1010)]),
    [{ date: "2025-01-02", amount: d(40) }, { date: "2026-01-02", amount: d(60) }],
    period,
    partsOf(since),
    "2026-07-20",
  )!;
  assertEquals(flows.map((f) => [f.date, n(f.amount)]), [
    ["2024-01-02", 1010],
    ["2025-01-02", -30],
    ["2026-01-02", -45],
  ]);
  const series = seriesOf([{ date: "2024-06-28", value: d(1050) }, { date: "2026-07-20", value: d(1200) }], flows);
  assertEquals(series.map((p) => n(p.putIn)), [1010, 935]);
  assertEquals(1200 - 935, n(period.gain));
});

Deno.test("today: a sale lowers the money put in, a cost without a trade falls on the valuation date", () => {
  const since = performances(item("a", { sold: 100, taxes: 30 }));
  const period = periodOf({ kind: "ALL", opening: "2024-01-01" }, since);
  // the exit value carries 10 of the 30 of taxes
  const flows = flowsOf(
    trades([trade("2024-01-02", 1000, "2025-01-02", 1090)]),
    [],
    period,
    partsOf(since),
    "2026-07-20",
  );
  assertEquals(flows!.map((f) => [f.date, n(f.amount)]), [
    ["2024-01-02", 1000],
    ["2025-01-02", -1090],
    ["2026-07-20", 20],
  ]);
});

Deno.test("today: flows that are not all known give no money put in and no yearly return", () => {
  const since = performances(item("a", { close: 1200, held: 200 }));
  const period = periodOf({ kind: "ALL", opening: "2024-01-01" }, since);
  const flows = (t: Trades) => flowsOf(t, [], period, partsOf(since), "2026-07-20");
  assertEquals(flows(trades([trade("2024-01-02", 1000)], true)), null, "a trade warning");
  assertEquals(flows(trades([trade("2024-01-02", null)])), null, "no entry value");
  assertEquals(flows(trades([trade("2024-01-02", 700)])), null, "a purchase of 300 is missing");
  assert(flows(trades([trade("2024-01-02", 1000)])) != null);
  assertEquals(yearlyReturn(null, d(1200), "2026-07-20"), { rate: null, missing: "INCOMPLETE_TRADES" });
  assertEquals(seriesOf([{ date: "2026-07-20", value: d(1200) }], null)[0].putIn, null);
});

const flow = (date: string, amount: number): MoneyFlow => ({ date, amount: d(amount) });

Deno.test("today: 1,000 that became 1,210 in two years returned 10% a year", () => {
  // 730 days
  assertEquals(yearlyReturn([flow("2024-07-20", 1000)], d(1210), "2026-07-20"), { rate: 0.1, missing: null });
});

Deno.test("today: a loss and later purchases have a yearly return too", () => {
  assertAlmostEquals(yearlyReturn([flow("2024-07-20", 1000)], d(810), "2026-07-20").rate!, -0.1, 1e-6);
  // 1,000 for two years and 1,000 for one year at 5%
  const twice = yearlyReturn([flow("2024-07-20", 1000), flow("2025-07-20", 1000)], d(1102.5 + 1050), "2026-07-20");
  assertAlmostEquals(twice.rate!, 0.05, 1e-6);
});

Deno.test("today: less than a year or no unique rate gives no yearly return", () => {
  assertEquals(yearlyReturn([flow("2026-03-20", 1000)], d(1100), "2026-07-20").missing, "TOO_SHORT");
  assertEquals(yearlyReturn([], d(0), "2026-07-20").missing, "NO_DATA");
  // -1,000, +2,300 and -1,320 a year apart are solved by 10% and by 20%
  const two = [flow("2024-07-20", 1000), flow("2025-07-20", -2300), flow("2026-07-20", 1320)];
  assertEquals(yearlyReturn(two, d(0), "2026-07-20").missing, "NO_SOLUTION");
});

Deno.test("today: the days of the series get closer towards today", () => {
  const date = "2026-07-20";
  const days = seriesDays(date, "2024-03-06", windowsOf(date, date, "2024-03-06"));
  assertEquals(days[0], "2024-03-06");
  assertEquals(days, [...new Set(days)].sort());
  assert(days.every((day) => day < date));
  assert(days.includes("2024-03-31") && days.includes("2025-06-30"), "month ends");
  assert(days.includes("2025-07-20") && days.includes("2025-12-31") && days.includes("2026-07-13"), "openings");
  assert(days.includes("2026-05-15") && !days.includes("2026-05-14"), "Fridays of the last year");
  assert(days.includes("2026-07-16") && !days.includes("2026-07-18"), "weekdays of the last month");
  assert(days.length < 110);
});

Deno.test("today: a holding with an older price has no change, one bought today counts from its purchase", () => {
  const held = holdings(
    "2026-07-20",
    holding("a", 1010, "2026-07-20"),
    holding("b", 500, "2026-07-13"),
    holding("c", 495, "2026-07-20"),
    holding("cash", 5, null, "cash-account"),
  );
  const day = performances(
    item("a", { open: 1000, close: 1010, held: 10 }),
    item("b", { open: 500, close: 500 }),
    item("c", { close: 495, held: -5 }),
  );
  const since = performances(
    item("a", { close: 1010, held: 210, cost: 800 }),
    item("b", { close: 500, held: 0, cost: 500 }),
  );
  const rows = holdingsOf(held, "2026-07-20", day, since);
  assertEquals(rows.map((r) => [r.uuid, n(r.change), n(r.changeBase), n(r.gain), n(r.cost)]), [
    ["a", 10, 1000, 210, 800],
    ["b", null, null, 0, 500],
    ["c", -5, 500, null, null],
  ]);
});
