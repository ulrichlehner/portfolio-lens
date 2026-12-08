// Port of StrategyEvidenceTest: the verdicts on the excess and on alpha in the block "Luck and market exposure" (change
// alpha-luck-test).
import { assert, assertFalse } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import type { Risk } from "../../src/core/monthly_returns.ts";
import type { Cost, StrategyResult } from "../../src/core/strategy_check.ts";
import { StrategySection } from "../../src/page/strategy_section.ts";

function html(risk: Risk): string {
  const zero = new Dec(0);
  const cost: Cost = {
    fees: zero,
    taxes: zero,
    running: zero,
    total: zero,
    share: zero,
    unknownTer: [],
    years: 5,
    funds: null,
    ters: [],
  };
  const result: StrategyResult = {
    cost,
    evidence: { years: [], months: risk.months, risk },
    chain: null,
    taxStep: null,
    range: null,
    switches: [],
    sales: [],
    drags: [],
    bets: null,
  };
  return new StrategySection(result, "EUR", "").html();
}

const risk = (
  months: number,
  meanExcess: number,
  trackingError: number,
  informationRatio: number | null,
  beta: number,
  alpha: number,
  exposure: number,
  yearsNeeded: number | null,
  residualRisk: number,
  alphaYearsNeeded: number | null,
): Risk => ({
  months,
  meanExcess,
  trackingError,
  informationRatio,
  beta,
  alpha,
  exposure,
  yearsNeeded,
  residualRisk,
  alphaYearsNeeded,
});

Deno.test("StrategyEvidenceTest.testAlphaConsistentWithLuck", () => {
  // spec "Alpha consistent with luck": alpha +0.6 %, residual risk 2 %, about 43 years
  const page = html(risk(60, 0.004, 0.03, 0.13, 1.0, 0.006, 0, 216.0, 0.02, 42.68));
  assert(page.includes("the excess is consistent with luck."), page);
  assert(page.includes("Measured against the residual risk of 2.00% a year"), page);
  assert(
    page.includes("alpha is consistent with luck: telling it from zero at the 95% level takes about 43 years."),
    page,
  );
});

Deno.test("StrategyEvidenceTest.testAlphaDistinguishable", () => {
  const page = html(risk(60, 0.06, 0.02, 3.0, 1.0, 0.06, 0, 0.4, 0.02, 0.4));
  assert(page.includes("alpha is distinguishable from luck at the 95% level."), page);
});

Deno.test("StrategyEvidenceTest.testExcessFromExposureOnly", () => {
  // spec "Excess from exposure only": no residual risk, no sentence on alpha
  const page = html(risk(60, -0.02, 0.03, -0.67, 0.8, 0, -0.02, 8.6, 0, null));
  assert(page.includes("the excess is consistent with luck."), page);
  assertFalse(page.includes("residual risk"), page);
});
