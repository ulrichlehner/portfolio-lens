// Port of CompositionValidatorTest: the acceptance rules of the composition validator on invented weights.
import { assert, assertEquals, assertFalse, assertStrictEquals } from "@std/assert";
import {
  type Completeness,
  type Constituent,
  type Denominator,
  type ExposureBasis,
  type FundComposition,
  providerAccount,
} from "../../src/core/composition.ts";
import {
  type Diagnostic,
  fatalDiagnostics,
  isFatal,
  isUsable,
  NET_CASH_LIMIT,
  RULES_VERSION,
  validate,
  validateArithmetic,
  type ValidationReason,
  type ValidationResult,
} from "../../src/core/composition_validator.ts";
import { Dec } from "../../src/core/decimal.ts";
import { assertDec } from "../support/decimal.ts";

const REASONS: ValidationReason[] = [
  "UNVERIFIED_DENOMINATOR",
  "UNSUPPORTED_EXPOSURE_BASIS",
  "MISSING_WEIGHT",
  "INVALID_WEIGHT",
  "NEGATIVE_WEIGHT",
  "TOTAL_EXCEEDS_ONE",
  "NETTED_IDENTIFIERLESS_ROWS",
  "NET_CASH",
  "NET_CASH_BEYOND_LIMIT",
];
const COMPLETENESS: Completeness[] = ["COMPLETE", "PARTIAL", "UNKNOWN"];

function snapshotOf(
  denominator: Denominator,
  basis: ExposureBasis,
  completeness: Completeness,
  rows: readonly Constituent[],
): FundComposition {
  const fund = { label: "Synthetic fund", identifiers: { test: "fund" } };
  const provenance = {
    source: providerAccount("synthetic", "test"),
    fund,
    retrievedAt: "2026-01-02T12:00:00Z",
    providerRefreshedAt: null,
    holdingsEffectiveDate: null,
  };
  return { provenance, denominator, exposureBasis: basis, completeness, constituents: rows };
}

const row = (weight: string | null): Constituent => ({
  instrument: { label: "Synthetic constituent", identifiers: { test: "instrument" } },
  weight,
});

function snapshot(...weights: (string | null)[]): FundComposition {
  return snapshotOf("TOTAL_FUND_NAV", "PHYSICAL_HOLDINGS", "UNKNOWN", weights.map(row));
}

function assertRejected(result: ValidationResult, reason: ValidationReason, index: number | null) {
  assertFalse(isUsable(result));
  assert(result.rows.length === 0);
  assert(result.shortfall == null);
  assert(result.diagnostics.some((d) => d.reason === reason && d.sourceIndex === index));
}

const total = (result: ValidationResult) => result.rows.reduce((s, r) => s.plus(r.weight), new Dec(0));

Deno.test("CompositionValidatorTest.testArithmeticAcceptanceKeepsUnknownSemanticsUnverified", () => {
  const source = snapshotOf("UNKNOWN", "UNKNOWN", "UNKNOWN", [row("0.30"), row("0.50")]);

  const strict = validate(source);
  assertFalse(isUsable(strict));
  assertFalse(strict.semanticsVerified);

  const arithmetic = validateArithmetic(source);
  assert(isUsable(arithmetic));
  assertFalse(arithmetic.semanticsVerified);
  assertStrictEquals(arithmetic.source, source);
  assertEquals(arithmetic.rows.length, 2);
  assertDec(arithmetic.shortfall, "0.20");
});

Deno.test("CompositionValidatorTest.testVerifiedSemanticsAreReportedIndependentlyOfArithmetic", () => {
  const verified = snapshot("0.30", "0.50");
  assert(validate(verified).semanticsVerified);
  assert(validateArithmetic(verified).semanticsVerified);

  const overfull = snapshot("0.70", "0.50");
  assertFalse(isUsable(validate(overfull)));
  assert(validate(overfull).semanticsVerified);
});

Deno.test("CompositionValidatorTest.testArithmeticRejectsMissingAndNegativeWeightsRegardlessOfSemantics", () => {
  const missing = snapshotOf("UNKNOWN", "UNKNOWN", "UNKNOWN", [row(null)]);
  assertFalse(isUsable(validateArithmetic(missing)));

  const negative = snapshotOf("UNKNOWN", "UNKNOWN", "UNKNOWN", [row("-0.10")]);
  assertFalse(isUsable(validateArithmetic(negative)));
});

Deno.test("CompositionValidatorTest.testPartialFractionsAreNotNormalized", () => {
  const source = snapshot("0.30", "0.50");
  const result = validate(source);

  assert(isUsable(result));
  assertEquals(result.diagnostics.length, 0);
  assertStrictEquals(result.source, source);
  assertStrictEquals(result.source.provenance, source.provenance);
  assertDec(result.shortfall, "0.20");
  assertDec(result.rows[0].weight, "0.30");
  assertDec(result.rows[1].weight, "0.50");
  assertEquals(result.source.completeness, "UNKNOWN");
});

Deno.test("CompositionValidatorTest.testTiniestPositiveShortfallIsRetainedExactly", () => {
  const result = validate(snapshot("0.9999999999999999999999999999999999999999"));

  assert(isUsable(result));
  assertDec(result.shortfall, "0.0000000000000000000000000000000000000001");
  assert(result.shortfall!.gt(0));
});

Deno.test("CompositionValidatorTest.testDecimalAdditionZeroAndScientificNotationAreExact", () => {
  const result = validate(snapshot("0.1", "0.2", "7E-1", "0", "-0.00"));

  assert(isUsable(result));
  assert(result.shortfall!.isZero());
  assertEquals(result.rows.length, 5);
  assertDec(result.rows[2].weight, "7E-1");
});

Deno.test("CompositionValidatorTest.testDuplicatesStayOrderedAndContributeSeparately", () => {
  const duplicate = row("0.3");
  const sameName: Constituent = {
    instrument: { label: duplicate.instrument.label, identifiers: { test: "different-instrument" } },
    weight: "0.1",
  };
  const source = snapshotOf("TOTAL_FUND_NAV", "PHYSICAL_HOLDINGS", "PARTIAL", [
    duplicate,
    sameName,
    duplicate,
    row("0.2"),
  ]);
  const result = validate(source);

  assert(isUsable(result));
  assertEquals(result.rows.length, 4);
  assertDec(result.shortfall, "0.1");
  for (let index = 0; index < result.rows.length; index++) {
    assertEquals(result.rows[index].sourceIndex, index);
    assertStrictEquals(result.rows[index].source, source.constituents[index]);
  }
  // Java asserts the lists are unmodifiable; TypeScript's readonly types rule out modifying them.
});

Deno.test("CompositionValidatorTest.testNormalizedTopHoldingsAndUnknownDenominatorAreRejectedEvenAtOne", () => {
  for (const denominator of ["UNKNOWN", "REPORTED_HOLDINGS"] as Denominator[]) {
    const source = snapshotOf(denominator, "PHYSICAL_HOLDINGS", "COMPLETE", [row("0.6"), row("0.4")]);
    const result = validate(source);
    assertRejected(result, "UNVERIFIED_DENOMINATOR", null);
    assertStrictEquals(result.source, source);
  }
});

Deno.test("CompositionValidatorTest.testUnsupportedExposureSemanticsAreRejectedWithoutDeduplicating", () => {
  for (const basis of ["UNKNOWN", "SYNTHETIC_COLLATERAL", "DERIVATIVE_EXPOSURE"] as ExposureBasis[]) {
    const duplicate = row("0.5");
    const source = snapshotOf("TOTAL_FUND_NAV", basis, "COMPLETE", [duplicate, duplicate]);
    const result = validate(source);
    assertRejected(result, "UNSUPPORTED_EXPOSURE_BASIS", null);
    assertEquals(result.source.constituents, [duplicate, duplicate]);
  }
});

Deno.test("CompositionValidatorTest.testMissingMalformedAndNonfiniteWeightsRejectWholeSnapshot", () => {
  const invalid: (string | null)[] = [
    null,
    ...["", " ", "malformed", "NaN", "Infinity", "+Infinity", "-Infinity", "0,2", "20%"],
  ];
  for (const token of invalid) {
    const source = snapshot("0.4", token, "0.2");
    const result = validate(source);
    assertRejected(result, token == null ? "MISSING_WEIGHT" : "INVALID_WEIGHT", 1);
    assertStrictEquals(result.source, source);
    assertEquals(result.source.constituents[1].weight, token);
  }
});

Deno.test("CompositionValidatorTest.testNegativeRowsAreNotDroppedEvenWhenSumIsOne", () => {
  const source = snapshot("0.7", "-0.2", "0.5");
  const result = validate(source);

  assertRejected(result, "NEGATIVE_WEIGHT", 1);
  assertEquals(result.source.constituents, source.constituents);
  assertRejected(validate(snapshot("1", "-1E-40")), "NEGATIVE_WEIGHT", 1);
});

Deno.test("CompositionValidatorTest.testOverfullTotalsAreRejectedWithoutToleranceOrNormalization", () => {
  for (const source of [snapshot("0.6", "0.5"), snapshot("0.6", "0.6"), snapshot("1", "0.0001"), snapshot("1.1")]) {
    const result = validate(source);
    assertRejected(result, "TOTAL_EXCEEDS_ONE", null);
    assertStrictEquals(result.source, source);
  }
});

Deno.test("CompositionValidatorTest.testProviderRoundingExcessIsAcceptedWithoutNormalization", () => {
  // A public UCITS fund published weights summing to 100.00000001%.
  const source = snapshot("0.5", "0.5", "0.0000000001");
  const result = validateArithmetic(source);

  assert(isUsable(result));
  assertEquals(result.diagnostics.length, 0);
  assertEquals(result.rows.length, 3);
  assertDec(result.shortfall, 0);
  // The decomposition reconciles exactly to one after the rounding correction.
  assertDec(total(result), 1);
  // Source rows keep the published weights; the correction is tiny.
  assertEquals(source.constituents[0].weight, "0.5");
  assert(result.rows[0].weight.minus("0.5").abs().lt("0.000001"));
});

Deno.test("CompositionValidatorTest.testAllProblemsRemainAvailableForDiagnostics", () => {
  const source = snapshotOf("REPORTED_HOLDINGS", "SYNTHETIC_COLLATERAL", "UNKNOWN", [
    row(null),
    row("NaN"),
    row("-0.2"),
  ]);
  const result = validate(source);

  assertRejected(result, "UNVERIFIED_DENOMINATOR", null);
  assertRejected(result, "UNSUPPORTED_EXPOSURE_BASIS", null);
  assertRejected(result, "MISSING_WEIGHT", 0);
  assertRejected(result, "INVALID_WEIGHT", 1);
  assertRejected(result, "NEGATIVE_WEIGHT", 2);
  assertEquals(result.diagnostics.length, 5);
  assertStrictEquals(result.source, source);
});

Deno.test("CompositionValidatorTest.testEmptyRowsLeaveEntireNavUnresolved", () => {
  const result = validate(snapshot());

  assert(isUsable(result));
  assertEquals(result.rows.length, 0);
  assertDec(result.shortfall, 1);
  assertEquals(result.source.completeness, "UNKNOWN");
  assertRejected(
    validate(snapshotOf("UNKNOWN", "PHYSICAL_HOLDINGS", "UNKNOWN", [])),
    "UNVERIFIED_DENOMINATOR",
    null,
  );
});

Deno.test("CompositionValidatorTest.testCompletenessDeclarationCannotHideShortfall", () => {
  const source = snapshotOf("TOTAL_FUND_NAV", "PHYSICAL_HOLDINGS", "COMPLETE", [row("0.8")]);
  const result = validate(source);

  assert(isUsable(result));
  assertDec(result.shortfall, "0.2");
  assertEquals(result.source.completeness, "COMPLETE");
});

Deno.test("CompositionValidatorTest.testReconciledSumDoesNotEstablishCompletenessOrIdentity", () => {
  for (const completeness of COMPLETENESS) {
    const unidentified: Constituent = { instrument: { label: "Unknown asset", identifiers: {} }, weight: "1" };
    const source = snapshotOf("TOTAL_FUND_NAV", "PHYSICAL_HOLDINGS", completeness, [unidentified]);
    const result = validate(source);

    assert(isUsable(result));
    assert(result.shortfall!.isZero());
    assertEquals(result.source.completeness, completeness);
    assertEquals(Object.keys(result.rows[0].source.instrument.identifiers).length, 0);
  }
});

const identified = (id: string, weight: string): Constituent => ({
  instrument: { label: "Synthetic share " + id, identifiers: { test: id } },
  weight,
});

const unidentified = (label: string, weight: string): Constituent => ({
  instrument: { label, identifiers: {} },
  weight,
});

const verified = (...rows: Constituent[]) => snapshotOf("TOTAL_FUND_NAV", "PHYSICAL_HOLDINGS", "UNKNOWN", rows);

const diag = (reason: ValidationReason, sourceIndex: number | null = null): Diagnostic => ({ reason, sourceIndex });

Deno.test("CompositionValidatorTest.testNegativeRowsWithoutIdentifierAreNettedIntoOneUnresolvedRow", () => {
  const source = verified(
    identified("a", "0.6"),
    unidentified("Synthetic cash", "0.0005"),
    identified("b", "0.39965"),
    unidentified("Synthetic forward", "-0.00015"),
  );
  const original = [...source.constituents];

  for (const result of [validate(source), validateArithmetic(source)]) {
    assert(isUsable(result));
    assertEquals(fatalDiagnostics(result).length, 0);
    assertEquals(result.diagnostics, [diag("NETTED_IDENTIFIERLESS_ROWS")]);
    assertEquals(result.rows.length, 3);
    assertDec(result.rows[0].weight, "0.6");
    assertEquals(result.rows[0].sourceIndex, 0);
    assertEquals(result.rows[1].sourceIndex, 1);
    assertStrictEquals(result.rows[1].source, source.constituents[1]);
    assertDec(result.rows[1].weight, "0.00035");
    assertDec(result.rows[2].weight, "0.39965");
    assertEquals(result.rows[2].sourceIndex, 2);
    assert(result.shortfall!.isZero());
    assertDec(total(result), 1);
  }

  assertEquals(original, source.constituents);
  assertEquals(source.constituents[3].weight, "-0.00015");
});

Deno.test("CompositionValidatorTest.testNettedRowUsesLargestPositiveRowWithoutIdentifier", () => {
  const source = verified(
    unidentified("Synthetic small", "0.001"),
    identified("a", "0.9"),
    unidentified("Synthetic large", "0.002"),
    unidentified("Synthetic negative", "-0.0005"),
  );
  const result = validate(source);

  assert(isUsable(result));
  assertEquals(result.rows.length, 2);
  assertEquals(result.rows[0].sourceIndex, 1);
  assertEquals(result.rows[1].sourceIndex, 2);
  assertDec(result.rows[1].weight, "0.0025");
  assertDec(result.shortfall, "0.0975");
});

Deno.test("CompositionValidatorTest.testRowsWithoutIdentifierStaySeparateWithoutNegativeRow", () => {
  const source = verified(
    identified("a", "0.9"),
    unidentified("Synthetic cash", "0.05"),
    unidentified("Synthetic other", "0.05"),
  );
  const result = validate(source);

  assert(isUsable(result));
  assertEquals(result.diagnostics.length, 0);
  assertEquals(result.rows.length, 3);
  assertDec(result.rows[1].weight, "0.05");
  assertDec(result.rows[2].weight, "0.05");
});

Deno.test("CompositionValidatorTest.testSmallNegativeNetWithoutIdentifierIsNetCash", () => {
  const source = verified(
    identified("a", "0.9"),
    unidentified("Synthetic cash", "0.0001"),
    unidentified("Synthetic forward", "-0.0002"),
  );

  const result = validate(source);
  assert(isUsable(result));
  assertEquals(result.diagnostics, [diag("NET_CASH")]);
  assertEquals(result.rows.length, 1);
  assertDec(result.rows[0].weight, "0.9");
  assertDec(result.netCash!.weight, "-0.0001");
  assertEquals(result.netCash!.sourceIndex, 2);
  assertDec(result.shortfall, "0.1001");
  assert(isUsable(validateArithmetic(source)));
});

/**
 * A fund whose identified holdings sum to 103% and whose cash and currency rows without an
 * identifier net to -3%: the holdings keep their real weights, the rows become net cash.
 */
Deno.test("CompositionValidatorTest.testIdentifiedRowsAboveOneBalancedByNetCash", () => {
  const source = verified(
    identified("a", "0.6"),
    identified("b", "0.43"),
    unidentified("USD CASH", "-0.05"),
    unidentified("INR/USD", "-0.001"),
    unidentified("EUR CASH", "0.021"),
  );

  const result = validate(source);
  assert(isUsable(result));
  assert(result.diagnostics.some((d) => d.reason === "NET_CASH" && d.sourceIndex == null));
  assertEquals(result.rows.length, 2);
  assertDec(result.rows[0].weight, "0.6");
  assertDec(result.rows[1].weight, "0.43");
  assertDec(result.netCash!.weight, "-0.030");
  assertEquals(result.netCash!.sourceIndex, 2);
  assert(result.shortfall!.isZero());
  assertEquals(result.source.constituents.length, 5);
});

Deno.test("CompositionValidatorTest.testNetCashAtTheLimitIsUsable", () => {
  const source = verified(identified("a", "1.1"), unidentified("Synthetic cash", "-0.1"));
  const result = validate(source);
  assert(isUsable(result));
  assertDec(result.netCash!.weight, "-0.1");
});

Deno.test("CompositionValidatorTest.testNegativeNetBeyondTheLimitRejects", () => {
  const source = verified(
    identified("a", "1.12"),
    unidentified("Synthetic cash", "-0.125"),
    unidentified("Synthetic forward", "0.005"),
  );

  const result = validate(source);
  assertRejected(result, "NET_CASH_BEYOND_LIMIT", null);
  assertEquals(result.diagnostics, [diag("NET_CASH_BEYOND_LIMIT")]);
  assert(result.netCash == null);
  assertFalse(isUsable(validateArithmetic(source)));
});

Deno.test("CompositionValidatorTest.testRoundingExcessWithNetCashReconcilesToOne", () => {
  const source = verified(identified("a", "0.6"), identified("b", "0.4300005"), unidentified("USD CASH", "-0.03"));
  const result = validate(source);

  assert(isUsable(result));
  assertDec(result.shortfall, 0);
  assertDec(total(result).plus(result.netCash!.weight), 1);
  assertEquals(source.constituents[1].weight, "0.4300005");
});

Deno.test("CompositionValidatorTest.testNegativeIdentifiedRowRejectsEvenIfRowsWithoutIdentifierCouldAbsorbIt", () => {
  const source = verified(
    identified("a", "0.9"),
    identified("short", "-0.0001"),
    unidentified("Synthetic cash", "0.01"),
    unidentified("Synthetic forward", "-0.0001"),
  );

  const result = validate(source);
  assertRejected(result, "NEGATIVE_WEIGHT", 1);
  assertEquals(result.diagnostics, [diag("NEGATIVE_WEIGHT", 1)]);
  assertFalse(isUsable(validateArithmetic(source)));
});

Deno.test("CompositionValidatorTest.testNettingDoesNotHideOverfullTotal", () => {
  const source = verified(
    identified("a", "1.01"),
    unidentified("Synthetic cash", "0.002"),
    unidentified("Synthetic forward", "-0.001"),
  );

  const result = validate(source);
  assertRejected(result, "TOTAL_EXCEEDS_ONE", null);
  assert(result.diagnostics.every((d) => isFatal(d.reason)));
});

Deno.test("CompositionValidatorTest.testNettingKeepsMissingWeightFatal", () => {
  const source = verified(
    identified("a", "0.9"),
    unidentified("Synthetic cash", "0.002"),
    unidentified("Synthetic forward", "-0.001"),
    { instrument: { label: "Synthetic gap", identifiers: {} }, weight: null },
  );

  assertRejected(validate(source), "MISSING_WEIGHT", 3);
});

Deno.test("CompositionValidatorTest.testZeroNetWithoutIdentifierLeavesNoNettedRow", () => {
  const source = verified(
    identified("a", "0.7"),
    unidentified("Synthetic cash", "0.0003"),
    identified("b", "0.3"),
    unidentified("Synthetic forward", "-0.0003"),
  );
  const result = validate(source);

  assert(isUsable(result));
  assert(result.diagnostics.some((d) => d.reason === "NETTED_IDENTIFIERLESS_ROWS" && d.sourceIndex == null));
  assertEquals(result.rows.length, 2);
  assertDec(result.rows[0].weight, "0.7");
  assertDec(result.rows[1].weight, "0.3");
  assert(result.shortfall!.isZero());
  assertEquals(result.source.constituents.length, 4);
});

Deno.test("CompositionValidatorTest.testNettedRowsTakePartInRoundingExcessCorrection", () => {
  const source = verified(
    identified("a", "0.6"),
    identified("b", "0.3999995"),
    unidentified("Synthetic cash", "0.000002"),
    unidentified("Synthetic forward", "-0.000001"),
  );
  const result = validate(source);

  assert(isUsable(result));
  assertEquals(result.rows.length, 3);
  assertDec(result.shortfall, 0);
  assertDec(total(result), 1);
  assertEquals(source.constituents[2].weight, "0.000002");
});

Deno.test("CompositionValidatorTest.testOnlyNettingAndNetCashDiagnosticsAreNotFatal", () => {
  for (const reason of REASONS) {
    assertEquals(isFatal(reason), reason !== "NETTED_IDENTIFIERLESS_ROWS" && reason !== "NET_CASH", reason);
  }
  // The limit and the rules version are part of the acceptance rules.
  assertDec(NET_CASH_LIMIT, "-0.10");
  assertEquals(RULES_VERSION, 2);
});
