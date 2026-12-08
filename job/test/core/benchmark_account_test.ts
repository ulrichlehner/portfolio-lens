// Port of BenchmarkAccountTest: the account scenarios of the trade-mirror change on invented prices and amounts.
import { assert, assertEquals } from "@std/assert";
import { benchmarkAccount, earnings, type Flow, plusAccount } from "../../src/core/benchmark_account.ts";
import { BenchmarkPrices } from "../../src/core/benchmark_prices.ts";
import { plusDays } from "../../src/core/dates.ts";
import { Dec } from "../../src/core/decimal.ts";
import { DECIMAL64 } from "../../src/core/monthly_returns.ts";
import { assertDec } from "../support/decimal.ts";

const D1 = "2025-03-03";
const D2 = "2025-09-01";
const D3 = "2026-03-02";
const d = (value: string) => new Dec(value);
const flow = (date: string, amount: string): Flow => ({ date, amount: d(amount) });
const prices = (p: Record<string, string>) =>
  new BenchmarkPrices(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, d(v)])), "EUR", "EUR", {});
/** Equal to two decimals, half up. */
const assertNumber = (expected: string, actual: Dec) =>
  assertDec(actual.toDecimalPlaces(2, Dec.ROUND_HALF_UP), expected, actual.toFixed());
const before = (date: string) => plusDays(date, -1);

Deno.test("BenchmarkAccountTest.testSaleReinvested", () => {
  // spec "Sale reinvested": 10,000 in at 100, out 15,000 and in 15,000 at 120, closing at 132
  const p = prices({ [D1]: "100", [D2]: "120", [D3]: "132" });
  const account = benchmarkAccount(before(D1), D3, [flow(D1, "10000"), flow(D2, "-15000"), flow(D2, "15000")], p)!;
  assertNumber("13200", account.closingValue);
  assertNumber("3200", earnings(account));
  assertNumber("1800", d("5000").minus(earnings(account)));
});

Deno.test("BenchmarkAccountTest.testHoldingTheBenchmarkFundComparesEven", () => {
  // spec "Holding the benchmark fund": 100 shares bought at the close of the purchase day, valued at the close
  const p = prices({ [before(D1)]: "99", [D1]: "100", [D3]: "120" });
  const account = benchmarkAccount(before(D1), D3, [flow(D1, "10000")], p)!;
  assertNumber("0", d("2000").minus(earnings(account)));
});

Deno.test("BenchmarkAccountTest.testSaleAboveTheAccount", () => {
  // spec "Sale above the account": 1,000 in at 100, 3,000 out at 100, closing at 110
  const p = prices({ [D1]: "100", [D2]: "100", [D3]: "110" });
  const account = benchmarkAccount(before(D1), D3, [flow(D1, "1000"), flow(D2, "-3000")], p)!;
  assertNumber("-2200", account.closingValue);
  assertNumber("-200", earnings(account));
  assertNumber("2200", d("2000").minus(earnings(account)));
});

Deno.test("BenchmarkAccountTest.testAverageCapital", () => {
  // spec "Average capital": 10,000 at the opening of a 366-day year and 10,000 in its exact middle
  const p = prices({ "2024-01-01": "100", "2024-07-02": "100", "2025-01-01": "100" });
  const account = benchmarkAccount("2024-01-01", "2025-01-01", [
    flow("2024-01-01", "10000"),
    flow("2024-07-02", "10000"),
  ], p)!;
  assertNumber("15000", account.averageCapital);
  assertNumber("10.00", new DECIMAL64(1500).div(account.averageCapital).mul(100));
});

Deno.test("BenchmarkAccountTest.testDividendTakenOut", () => {
  // spec "Dividend taken out": 10,000 in at 100, 200 out at 110, closing at 121
  const p = prices({ [D1]: "100", [D2]: "110", [D3]: "121" });
  const account = benchmarkAccount(before(D1), D3, [flow(D1, "10000"), flow(D2, "-200")], p)!;
  assertNumber("2080", earnings(account));
  assertNumber("-1380", d("700").minus(earnings(account)));
});

Deno.test("BenchmarkAccountTest.testFlowWithoutPriceLeavesTheAccountUndefined", () => {
  const p = prices({ [D2]: "100", [D3]: "110" });
  assertEquals(benchmarkAccount(before(D1), D3, [flow(D1, "1000")], p), null);
  // no flows: an empty account, still defined
  assertNumber("0", earnings(benchmarkAccount(D1, D3, [], p)!));
  // no closing price
  assertEquals(benchmarkAccount(D1, "2026-06-01", [], p), null);
});

Deno.test("BenchmarkAccountTest.testAccountsAdd", () => {
  // the account is linear in its flows: the sum of two accounts equals one account of all flows
  const p = prices({ [D1]: "100", [D2]: "120", [D3]: "132" });
  const a = benchmarkAccount(before(D1), D3, [flow(D1, "10000"), flow(D2, "-15000")], p)!;
  const b = benchmarkAccount(before(D1), D3, [flow(D2, "15000")], p)!;
  assertNumber("3200", earnings(plusAccount(a, b)));
  // netted to nothing on a day: no flow
  assert(benchmarkAccount(before(D1), D3, [flow(D1, "100"), flow(D1, "-100")], p)!.inflows.isZero());
});
