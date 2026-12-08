// Port of io.portfoliolens.core.InstrumentKind: the three groups of the contribution table. The kind comes from the
// provider classification; an instrument without a classification is OTHER.

export type InstrumentKind = "FUND" | "SHARE" | "OTHER";

export const INSTRUMENT_KINDS: readonly InstrumentKind[] = ["FUND", "SHARE", "OTHER"];

/** The asset types of the provider classification (CompositionValidationResult.AssetType). */
export type AssetType = "FUND" | "EQUITY" | "DEPOSITARY_RECEIPT" | "CASH" | "OTHER_NON_EQUITY";

export function instrumentKindOf(type: AssetType | null): InstrumentKind {
  switch (type) {
    case "FUND":
      return "FUND";
    case "EQUITY":
    case "DEPOSITARY_RECEIPT":
      return "SHARE";
    default:
      return "OTHER";
  }
}
