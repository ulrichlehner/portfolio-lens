// Port of io.portfoliolens.core.HeldInstrument: an instrument held in the analysed PP file. Identity is the PP
// uuid; identifier keys starting with "display:" are shown but never sent to a provider.
import type { CompositionInstrument } from "./composition_instrument.ts";

/** Prefix of identifier keys that are kept for display and never sent to a provider. */
export const DISPLAY_PREFIX = "display:";

export interface HeldInstrument {
  readonly uuid: string;
  readonly name: string;
  readonly currencyCode: string | null;
  readonly identifiers: Readonly<Record<string, string>>;
}

/** The instrument as a source row for classification and composition lookups. */
export function asCompositionInstrument(instrument: HeldInstrument): CompositionInstrument {
  const requestable = Object.fromEntries(
    Object.entries(instrument.identifiers).filter(([key]) => !key.startsWith(DISPLAY_PREFIX)),
  );
  return { label: instrument.name, identifiers: requestable };
}
