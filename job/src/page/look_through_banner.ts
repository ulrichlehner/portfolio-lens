// Port of io.portfoliolens.page.LookThroughBanner: selects the single banner of the look-through view. A key without the
// local storage confirmation wins over suspended provider access, which wins over a missing API key, which wins over an
// empty portfolio. A portfolio that holds only directly classified securities needs no composition and therefore gets no
// key banner. Banners describe states; the progress of a refresh is a reaction to a click and is shown inside the
// summary row instead, so it never moves the view.

export type BannerKind =
  /** A key is configured, but local storage is not confirmed: provider data is not used. */
  | "UNCONFIRMED"
  | "SUSPENDED"
  | "NO_KEY"
  | "EMPTY";

/** The kinds in the order of the Java enum. */
export const BANNER_KINDS: readonly BannerKind[] = ["UNCONFIRMED", "SUSPENDED", "NO_KEY", "EMPTY"];

/**
 * Facts the selection depends on. `keyConfigured`: an API key is stored for this session or securely; null while the
 * credential state is not known yet. `accessSuspended`: the provider rejected the key or its permission.
 * `needsCompositions`: the portfolio holds funds or positions that are not classified yet. `empty`: the portfolio has no
 * current holdings.
 */
export interface Facts {
  readonly keyConfigured: boolean | null;
  readonly accessSuspended: boolean;
  readonly needsCompositions: boolean;
  readonly empty: boolean;
  readonly unconfirmed: boolean;
}

export function select(facts: Facts): BannerKind | null {
  // A key without the local storage confirmation has no effect; this must not go unnoticed, so it wins over every other
  // state.
  if (facts.unconfirmed && facts.keyConfigured === true) return "UNCONFIRMED";

  // A rejected key is only reported while a key exists; without a key the missing key is the actual problem.
  const configured = facts.keyConfigured;
  if (facts.accessSuspended && configured !== false) return "SUSPENDED";

  if (configured === false && facts.needsCompositions) return "NO_KEY";

  if (facts.empty) return "EMPTY";

  return null;
}
