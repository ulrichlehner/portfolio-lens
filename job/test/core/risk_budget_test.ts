// Port of RiskBudgetTest: the risk budget scenarios of the risk-budget change on invented values.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import type { GrowthPoint, Risk } from "../../src/core/monthly_returns.ts";
import { above, drop, largest, NO_LIMITS, riskBudget } from "../../src/core/risk_budget.ts";
import { dateOf } from "../../src/core/dates.ts";

const d = (value: string) => new Dec(value);
const pct = (fraction: Dec | null) => fraction!.mul(100).toFixed(2, Dec.ROUND_HALF_UP);

function growth(portfolio: number[], benchmark: number[]): GrowthPoint[] {
  return portfolio.map((p, i) => ({ date: dateOf(2025, 1 + i, 2), portfolio: p, benchmark: benchmark[i], gold: null }));
}

const risk = (trackingError: number): Risk => ({
  months: 48,
  meanExcess: 0.004,
  trackingError,
  informationRatio: 0.13,
  beta: 1.0,
  alpha: 0.004,
  exposure: 0,
  yearsNeeded: null,
  residualRisk: 0,
  alphaYearsNeeded: null,
});

const DROP = growth([100, 110, 88, 95], [100, 105, 90, 98]);

Deno.test("RiskBudgetTest.testLargestDropOnTheSameDates", () => {
  // spec "Largest drop on the same dates"
  const budget = riskBudget(DROP, null, null, null, NO_LIMITS);
  assertEquals(pct(budget.drawdown.portfolio), "20.00");
  assertEquals(pct(budget.drawdown.benchmark), "14.29");
});

Deno.test("RiskBudgetTest.testDropIsZeroWithoutAFallAndEmptyWithoutPoints", () => {
  assert(drop([100.0, 101.0, 105.0])!.isZero());
  assertEquals(drop([100.0]), null);
});

Deno.test("RiskBudgetTest.testAboveTheLimit", () => {
  // spec "Above the limit": 20.00% against 15
  const budget = riskBudget(DROP, null, null, null, { ...NO_LIMITS, drawdown: d("0.15") });
  assert(above(budget.drawdown));
  // equal at two decimals of a percent is not above
  assertFalse(above({ portfolio: d("0.150004"), benchmark: null, limit: d("0.15") }));
});

Deno.test("RiskBudgetTest.testWithinTheLimit", () => {
  // spec "Within the limit": 3.10% against 5
  const budget = riskBudget(DROP, risk(0.031), null, null, { ...NO_LIMITS, trackingError: d("0.05") });
  assertEquals(pct(budget.trackingError.portfolio), "3.10");
  assertEquals(pct(budget.trackingError.benchmark), "0.00");
  assertFalse(above(budget.trackingError));
});

Deno.test("RiskBudgetTest.testNoLimitSet", () => {
  // spec "No limit set": the company row without a limit
  const budget = riskBudget(
    DROP,
    null,
    { name: "Company A", share: d("0.062") },
    { name: "Company B", share: d("0.048") },
    NO_LIMITS,
  );
  assertEquals(pct(budget.company.portfolio), "6.20");
  assertEquals(pct(budget.company.benchmark), "4.80");
  assertEquals(budget.company.limit, null);
  assertFalse(above(budget.company));
  assertEquals(budget.portfolioCompany!.name, "Company A");
});

Deno.test("RiskBudgetTest.testShortHistory", () => {
  // spec "Short history": no risk comparison below 36 months, the other rows still measured
  const budget = riskBudget(DROP, null, null, null, NO_LIMITS);
  assertEquals(budget.trackingError.portfolio, null);
  assert(budget.drawdown.portfolio != null);
});

Deno.test("RiskBudgetTest.testLargestConstituent", () => {
  const constituent = (label: string, weight: string | null) => ({ instrument: { label, identifiers: {} }, weight });
  const best = largest({
    constituents: [
      constituent("Company B", "0.031"),
      constituent("Company A", " 0.048 "),
      constituent("Broken", "x"),
      constituent("Missing", null),
      constituent("Negative", "-1"),
    ],
  })!;
  assertEquals(best.name, "Company A");
  assert(best.share.eq("0.048"));
  assertEquals(largest({ constituents: [] }), null);
});
