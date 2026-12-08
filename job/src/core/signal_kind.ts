// Port of io.portfoliolens.core.SignalKind: the review signal kinds with their fixed rules. This is the one place for the
// kind identifiers (public interface, used in status.json), the thresholds and the keys of the rule texts; the
// evaluation and the page both read them from here. The order of SIGNAL_KINDS is the order on the page.
import { Dec } from "./decimal.ts";
import { SHORT_HOLDING_DAYS } from "./performance_analysis.ts";

export type SignalKind =
  | "BEHIND_BENCHMARK"
  | "BEHIND_PORTFOLIO"
  | "RETURN_FOR_RISK"
  | "FUND_DUPLICATION"
  | "HELD_VIA_FUNDS"
  | "SMALL_POSITION"
  | "LOT_AT_LOSS"
  | "COSTS_VS_RESULT";

/** What the threshold counts. A fraction is shown as a percentage. */
export type Unit = "WINDOWS" | "PERIODS" | "YEARS" | "FRACTION";

/** The kinds in the order of the page; the position is the Java ordinal. */
export const SIGNAL_KINDS: readonly SignalKind[] = [
  "BEHIND_BENCHMARK",
  "BEHIND_PORTFOLIO",
  "RETURN_FOR_RISK",
  "FUND_DUPLICATION",
  "HELD_VIA_FUNDS",
  "SMALL_POSITION",
  "LOT_AT_LOSS",
  "COSTS_VS_RESULT",
];

interface KindInfo {
  readonly id: string;
  readonly unit: Unit;
  readonly threshold: Dec;
}

const INFO: Readonly<Record<SignalKind, KindInfo>> = {
  BEHIND_BENCHMARK: { id: "behind-benchmark", unit: "WINDOWS", threshold: new Dec("2") },
  BEHIND_PORTFOLIO: { id: "behind-portfolio", unit: "PERIODS", threshold: new Dec("2") },
  RETURN_FOR_RISK: { id: "return-for-risk", unit: "YEARS", threshold: new Dec("1") },
  FUND_DUPLICATION: { id: "fund-duplication", unit: "FRACTION", threshold: new Dec("0.5") },
  HELD_VIA_FUNDS: { id: "held-via-funds", unit: "FRACTION", threshold: new Dec("0.01") },
  SMALL_POSITION: { id: "small-position", unit: "FRACTION", threshold: new Dec("0.005") },
  LOT_AT_LOSS: { id: "lot-at-loss", unit: "FRACTION", threshold: new Dec("0.10") },
  COSTS_VS_RESULT: { id: "costs-vs-result", unit: "FRACTION", threshold: new Dec("0.25") },
};

/** Holdings and lots held for fewer days than this fire no signal. */
export const MIN_HOLDING_DAYS = SHORT_HOLDING_DAYS;

/** A holding window that starts at most this many days after the period opens covers the whole period. */
export const FULL_PERIOD_TOLERANCE_DAYS = 7;

/** The position of the kind in {@link SIGNAL_KINDS}. */
export const ordinal = (kind: SignalKind) => SIGNAL_KINDS.indexOf(kind);

/** The identifier in status.json. */
export const kindId = (kind: SignalKind) => INFO[kind].id;

export const kindUnit = (kind: SignalKind) => INFO[kind].unit;

/** A count, a number of years, or a fraction (0.5 is 50 %), by the unit. */
export const kindThreshold = (kind: SignalKind) => INFO[kind].threshold;

/** The key of the rule text on the page. */
export const ruleKey = (kind: SignalKind) => "review.rule." + INFO[kind].id;
