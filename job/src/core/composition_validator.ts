// Ports of io.portfoliolens.core.CompositionValidator and CompositionValidationResult. Two explicit levels of
// acceptance: `validate` requires nonnegative, unleveraged fractions of total NAV with verified physical-holdings
// semantics, the only level that counts as validated coverage; `validateArithmetic` checks the same numerical rules but
// not the allocation semantics, so its rows may be shown as an unverified decomposition only. Rows are never merged by
// name or ID; the one exception is rows without a security identifier, netted when at least one of them is negative.
import type { Constituent, FundComposition } from "./composition.ts";
import { Dec, DECIMAL128, parseBigDecimal } from "./decimal.ts";

export type ValidationReason =
  | "UNVERIFIED_DENOMINATOR"
  | "UNSUPPORTED_EXPOSURE_BASIS"
  | "MISSING_WEIGHT"
  | "INVALID_WEIGHT"
  | "NEGATIVE_WEIGHT"
  | "TOTAL_EXCEEDS_ONE"
  /** Informational: identifierless rows, one negative, replaced by one nonnegative netted row that stays unresolved. */
  | "NETTED_IDENTIFIERLESS_ROWS"
  /** Informational: identifierless rows net to a negative amount within NET_CASH_LIMIT, the fund's net cash. */
  | "NET_CASH"
  /** Identifierless rows net below NET_CASH_LIMIT, which likely means leverage. */
  | "NET_CASH_BEYOND_LIMIT";

/** A fatal reason makes the result unusable. */
export const isFatal = (reason: ValidationReason) => reason !== "NETTED_IDENTIFIERLESS_ROWS" && reason !== "NET_CASH";

/** A null source index denotes a snapshot-level diagnostic; indices are zero-based. */
export interface Diagnostic {
  readonly reason: ValidationReason;
  readonly sourceIndex: number | null;
}

/** The negative net of the identifierless rows; the index is the most negative of them, for provenance only. */
export interface NetCash {
  readonly sourceIndex: number;
  readonly weight: Dec;
}

/** Separate source occurrences stay separate, including identical rows. */
export interface ValidatedRow {
  readonly sourceIndex: number;
  readonly source: Constituent;
  readonly weight: Dec;
}

/**
 * Numerical and allocation-semantic validation only. Unusable results expose no rows or shortfall: the entire fund must
 * remain unresolved. `shortfall` is exact one minus the validated sum; `netCash` is not part of the rows (rows plus net
 * cash plus shortfall make one); `semanticsVerified` only on an affirmative declaration.
 */
export interface ValidationResult {
  readonly source: FundComposition;
  readonly rows: readonly ValidatedRow[];
  readonly shortfall: Dec | null;
  readonly netCash: NetCash | null;
  readonly diagnostics: readonly Diagnostic[];
  readonly semanticsVerified: boolean;
}

/** Usable when no diagnostic is fatal; informational ones are allowed. */
export const isUsable = (result: ValidationResult) => !result.diagnostics.some((d) => isFatal(d.reason));
/** Only the diagnostics that make the result unusable. */
export const fatalDiagnostics = (result: ValidationResult) => result.diagnostics.filter((d) => isFatal(d.reason));

/**
 * Published weights are rounded decimals and their sum can exceed 100% by a rounding artefact. Up to one millionth
 * above one is accepted; rows are never scaled beyond that.
 */
const ROUNDING_EXCESS_TOLERANCE = new Dec("0.000001");
/** Lowest net of the identifierless rows, as a fraction of NAV, that counts as the fund's net cash. */
export const NET_CASH_LIMIT = new Dec("-0.10");
/** Version of the acceptance rules; raised when a change can make a rejected composition usable. */
export const RULES_VERSION = 2;

export function validate(source: FundComposition): ValidationResult {
  return check(source, semanticsDiagnostics(source));
}

/** Numerical acceptance only. Semantics stay unverified; a caller must label the result so and keep coverage partial. */
export function validateArithmetic(source: FundComposition): ValidationResult {
  return check(source, []);
}

function semanticsDiagnostics(source: FundComposition): Diagnostic[] {
  const out: Diagnostic[] = [];
  if (source.denominator !== "TOTAL_FUND_NAV") out.push({ reason: "UNVERIFIED_DENOMINATOR", sourceIndex: null });
  if (source.exposureBasis !== "PHYSICAL_HOLDINGS") {
    out.push({ reason: "UNSUPPORTED_EXPOSURE_BASIS", sourceIndex: null });
  }
  return out;
}

/** A row without any security identifier, independent of its label. */
const isIdentifierless = (row: Constituent) => Object.keys(row.instrument.identifiers).length === 0;

function check(source: FundComposition, diagnostics: Diagnostic[]): ValidationResult {
  const semanticsVerified = semanticsDiagnostics(source).length === 0;
  let rows: ValidatedRow[] = [];
  let total = new Dec(0);
  let identifierlessNet = new Dec(0);
  let negativeIdentifierless = false;
  let allWeightsPresent = true;
  source.constituents.forEach((row, index) => {
    if (row.weight == null) {
      diagnostics.push({ reason: "MISSING_WEIGHT", sourceIndex: index });
      allWeightsPresent = false;
      return;
    }
    // BigDecimal rejects malformed and nonfinite tokens alike
    const weight = parseBigDecimal(row.weight);
    if (weight == null) {
      diagnostics.push({ reason: "INVALID_WEIGHT", sourceIndex: index });
      allWeightsPresent = false;
      return;
    }
    if (isIdentifierless(row)) {
      identifierlessNet = identifierlessNet.plus(weight);
      negativeIdentifierless ||= weight.lt(0);
    } else if (weight.lt(0)) diagnostics.push({ reason: "NEGATIVE_WEIGHT", sourceIndex: index });
    total = total.plus(weight);
    rows.push({ sourceIndex: index, source: row, weight });
  });
  // Negative identifierless rows (cash balances, currency forwards) are netted against the other identifierless rows.
  // Only a net below the limit rejects. Rows are never classified by name, and identified rows keep their weights.
  let netted = false;
  let netCash: NetCash | null = null;
  if (negativeIdentifierless) {
    if (identifierlessNet.lt(NET_CASH_LIMIT)) diagnostics.push({ reason: "NET_CASH_BEYOND_LIMIT", sourceIndex: null });
    else if (identifierlessNet.lt(0)) {
      netCash = { sourceIndex: mostNegative(rows), weight: identifierlessNet };
      rows = netIdentifierless(rows, identifierlessNet);
    } else {
      rows = netIdentifierless(rows, identifierlessNet);
      netted = true;
    }
  }
  if (allWeightsPresent && total.gt(ROUNDING_EXCESS_TOLERANCE.plus(1))) {
    diagnostics.push({ reason: "TOTAL_EXCEEDS_ONE", sourceIndex: null });
  }
  if (diagnostics.some((d) => isFatal(d.reason))) {
    return { source, rows: [], shortfall: null, netCash: null, diagnostics, semanticsVerified };
  }
  if (netted) diagnostics.push({ reason: "NETTED_IDENTIFIERLESS_ROWS", sourceIndex: null });
  if (netCash != null) diagnostics.push({ reason: "NET_CASH", sourceIndex: null });
  let shortfall = new Dec(1).minus(total);
  if (shortfall.lt(0)) {
    // Accepted publishing-rounding excess, removed proportionally so the expansion reconciles exactly; the largest row
    // takes the residual. With net cash the identified rows reconcile to one minus the net cash.
    const cash = netCash?.weight ?? new Dec(0);
    const target = new Dec(1).minus(cash);
    const scale = new DECIMAL128(target).div(total.minus(cash));
    const scaled = rows.map((row) => ({ ...row, weight: row.weight.mul(scale) }));
    const sum = scaled.reduce((s, row) => s.plus(row.weight), new Dec(0));
    let largest = 0;
    for (let i = 1; i < scaled.length; i++) if (scaled[i].weight.gt(scaled[largest].weight)) largest = i;
    scaled[largest] = { ...scaled[largest], weight: scaled[largest].weight.plus(target.minus(sum)) };
    rows = scaled;
    shortfall = new Dec(0);
  }
  return { source, rows, shortfall, netCash, diagnostics, semanticsVerified };
}

/** Source index of the most negative identifierless row. */
function mostNegative(rows: readonly ValidatedRow[]): number {
  let lowest: ValidatedRow | null = null;
  for (const row of rows) {
    if (isIdentifierless(row.source) && (lowest == null || row.weight.lt(lowest.weight))) lowest = row;
  }
  return lowest!.sourceIndex;
}

/**
 * Replaces all identifierless rows by one row with the net weight, at the position of the first row with the largest
 * positive weight, which stays its source. A zero or negative net leaves no row.
 */
function netIdentifierless(rows: readonly ValidatedRow[], net: Dec): ValidatedRow[] {
  let representative: ValidatedRow | null = null;
  for (const row of rows) {
    if (
      isIdentifierless(row.source) && row.weight.gt(0) &&
      (representative == null || row.weight.gt(representative.weight))
    ) {
      representative = row;
    }
  }
  const out: ValidatedRow[] = [];
  for (const row of rows) {
    if (!isIdentifierless(row.source)) out.push(row);
    else if (row === representative && net.gt(0)) out.push({ ...row, weight: net });
  }
  return out;
}
