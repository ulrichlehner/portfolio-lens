// Port of io.portfoliolens.core.BetSplit: the split of the instruments of a period into the core and the bets (change
// add-bet-scoreboard, design D1, D2). A fund is core when it shares at least half of its weight with the benchmark's
// composition; the benchmark fund itself is core; every other instrument is a bet. LENS_CORE replaces the measure by a
// list, LENS_BETS only groups bets. Pure calculation, no I/O.
import type { BetSettings } from "./bet_settings.ts";
import { Dec } from "./decimal.ts";
import type { FundOverlap } from "./fund_overlap.ts";
import { ISIN } from "./instrument_evidence.ts";

/** The share of its weight a fund must have in common with the benchmark to be core. */
export const CORE_OVERLAP = new Dec("0.5");

/** The row key of the core. */
export const CORE_KEY = "core";

/**
 * An instrument of the period; `fund` when the provider classification says it is a fund, so that a missing
 * composition means it could not be compared.
 */
export interface Candidate {
  readonly uuid: string;
  readonly name: string;
  readonly isin: string | null;
  readonly fund: boolean;
}

export type Side = "CORE" | "BET";

/**
 * Where an instrument went: `key` the row it belongs to (the core, a named bet or the instrument itself), `label` the
 * name of that row (empty for the core), `overlap` its share in common with the benchmark when measured, `uncompared`
 * a fund that could not be compared with the benchmark's holdings, and so is a bet.
 */
export interface Assignment {
  readonly side: Side;
  readonly key: string;
  readonly label: string;
  readonly overlap: Dec | null;
  readonly uncompared: boolean;
}

/**
 * `byUuid` the assignment of each instrument; `benchmarkMissing` when the split needed the benchmark's composition and
 * it was not available; `coreNamed` when the core is the list of LENS_CORE, not the measure.
 */
export interface Split {
  readonly byUuid: ReadonlyMap<string, Assignment>;
  readonly benchmarkMissing: boolean;
  readonly coreNamed: boolean;
}

/** The number of funds that could not be compared with the benchmark's holdings. */
export const uncomparedCount = (split: Split) => [...split.byUuid.values()].filter((a) => a.uncompared).length;

const core = (overlap: Dec | null = null): Assignment => ({
  side: "CORE",
  key: CORE_KEY,
  label: "",
  overlap,
  uncompared: false,
});

/**
 * `overlaps` holds the shared weight with the benchmark's composition per held fund by ISIN, as a fraction; null when
 * the benchmark's composition is not available. A fund without an entry has no composition. Not used when the settings
 * name the core.
 */
export function betSplit(
  candidates: readonly Candidate[],
  settings: BetSettings,
  benchmark: string | null,
  overlaps: ReadonlyMap<string, Dec> | null,
): Split {
  const out = new Map<string, Assignment>();
  for (const c of candidates) {
    const group = c.isin == null ? null : settings.groupOf(c.isin);
    const own: Assignment = { side: "BET", key: "i:" + c.uuid, label: c.name, overlap: null, uncompared: false };
    if (group != null) {
      // a grouped instrument is a bet, whatever its composition says
      out.set(c.uuid, { side: "BET", key: "g:" + group, label: group, overlap: null, uncompared: false });
    } else if (settings.core != null) {
      out.set(c.uuid, c.isin != null && settings.core.has(c.isin) ? core() : own);
    } else if (c.isin != null && benchmark === c.isin) {
      out.set(c.uuid, core());
    } else if (!c.fund) {
      out.set(c.uuid, own);
    } else {
      const overlap = overlaps == null || c.isin == null ? null : overlaps.get(c.isin) ?? null;
      if (overlap == null) out.set(c.uuid, { ...own, uncompared: true });
      else out.set(c.uuid, overlap.gte(CORE_OVERLAP) ? core(overlap) : { ...own, overlap });
    }
  }
  return { byUuid: out, benchmarkMissing: settings.core == null && overlaps == null, coreNamed: settings.core != null };
}

/**
 * The shared weight of each decomposed fund with the benchmark fund, by ISIN. The benchmark fund is one of the funds of
 * the overlap, held by an extra position that carries `benchmarkUuid`; null when it is not among them, which means its
 * composition was not usable.
 */
export function overlaps(overlap: FundOverlap, benchmarkUuid: string): ReadonlyMap<string, Dec> | null {
  const funds = overlap.funds;
  let at = -1;
  for (let i = 0; i < funds.length; i++) if (funds[i].security.uuid === benchmarkUuid) at = i;
  if (at < 0) return null;
  const out = new Map<string, Dec>();
  for (let i = 0; i < funds.length; i++) {
    // a fund whose companies could not be identified has no overlap to show: it counts as not compared
    if (i === at || overlap.withoutCompanies(funds[i].security)) continue;
    const isin = funds[i].security.identifiers[ISIN];
    if (isin != null) {
      const known = out.get(isin);
      const value = overlap.pair(at, i).overlap;
      out.set(isin, known == null ? value : Dec.max(known, value));
    }
  }
  return out;
}
