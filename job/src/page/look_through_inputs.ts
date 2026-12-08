// Port of io.portfoliolens.page.LookThroughInputs: the memory-only inputs of one breakdown calculation: the held funds,
// their retained compositions and the current classification evidence. Compared to skip a recalculation when nothing
// changed, and stored with a cached result to describe what that result was calculated from.
import type { Snapshot } from "../core/composition_refresh_coordinator.ts";
import type { InstrumentEvidence } from "../core/instrument_evidence.ts";
import type { FundRef } from "./look_through_refresh_controller.ts";

export interface LookThroughInputs {
  readonly funds: readonly FundRef[];
  readonly retained: readonly Snapshot[];
  readonly classifications: readonly InstrumentEvidence[];
}

/** The inputs with their lists copied (`List.copyOf`), so later changes to the arguments do not reach them. */
export function lookThroughInputs(
  funds: readonly FundRef[],
  retained: readonly Snapshot[],
  classifications: readonly InstrumentEvidence[],
): LookThroughInputs {
  if (funds == null || retained == null || classifications == null) throw new TypeError("null");
  return {
    funds: Object.freeze([...funds]),
    retained: Object.freeze([...retained]),
    classifications: Object.freeze([...classifications]),
  };
}
