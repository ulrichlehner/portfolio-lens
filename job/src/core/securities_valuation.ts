// Port of io.portfoliolens.core.SecuritiesValuation: current positive securities only; account cash is always
// outside this scope. This is valuation completeness, not composition or company coverage.
import type { Dec } from "./decimal.ts";
import type { HeldInstrument } from "./held_instrument.ts";
import type { Money } from "./money.ts";

export type Reason = "UNSUPPORTED_NEGATIVE_POSITION" | "MISSING_VALUATION" | "MISSING_CONVERSION";

export interface Position {
  readonly security: HeldInstrument;
  readonly shares: Dec;
  readonly value: Money;
}

export interface Diagnostic {
  readonly security: HeldInstrument;
  readonly reason: Reason;
}

export class SecuritiesValuation {
  constructor(
    /** The valuation date, YYYY-MM-DD. */
    readonly date: string,
    readonly positions: readonly Position[],
    readonly diagnostics: readonly Diagnostic[],
    /** Known value only. Must be labelled as a subset if valuations are missing. */
    readonly valuedSubset: Money,
  ) {}

  isValuationComplete(): boolean {
    return this.diagnostics.every((d) => d.reason === "UNSUPPORTED_NEGATIVE_POSITION");
  }

  /** False also for excluded shorts, even when the positive denominator is known. */
  isEntireSelectionSupported(): boolean {
    return this.diagnostics.length === 0;
  }

  /**
   * Denominator for percentages of selected positive securities value, never of account-inclusive assets. Null for
   * incomplete valuations and an empty or zero scope.
   */
  denominator(): Money | null {
    return this.isValuationComplete() && this.valuedSubset.amount > 0 ? this.valuedSubset : null;
  }
}
