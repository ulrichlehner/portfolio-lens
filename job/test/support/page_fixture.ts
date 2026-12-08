// Port of PageFixture: a synthetic portfolio, look-through result and status rows for the page tests. The Java maps keyed
// by records are keyed by the uuid of a held instrument (owned), `instrumentKey` (resolutions) and `identifierKey`
// (compositions). Resolving is asynchronous, so the builders that resolve are too.
import {
  type Completeness,
  type CompositionStatus,
  type Constituent,
  type FundComposition,
  providerAccount,
} from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import { asCompositionInstrument, type HeldInstrument } from "../../src/core/held_instrument.ts";
import {
  identifier,
  instrumentEvidence,
  type InstrumentResolution,
  provenance as provenanceOf,
} from "../../src/core/instrument_evidence.ts";
import type { AssetType } from "../../src/core/instrument_kind.ts";
import { resolve } from "../../src/core/instrument_resolver.ts";
import { calculate } from "../../src/core/look_through_engine.ts";
import { identifierKey, instrumentKey, type LookThroughResult } from "../../src/core/look_through_result.ts";
import { type FundStatus, newFundFacts, present } from "../../src/page/look_through_data_status.ts";
import { LookThroughViewPresenter, type Model } from "../../src/page/look_through_view_presenter.ts";
import { SyntheticHoldings } from "./synthetic_holdings.ts";

export const SOURCE = providerAccount("synthetic", "test");
const RETRIEVED = "2026-01-16T12:00:00Z";
const VALUATION_DATE = "2026-01-15";
export const CLOCK = { now: () => new Date("2026-01-17T12:00:00Z"), zone: "UTC" };

export class PageFixture {
  readonly holdings = new SyntheticHoldings();
  readonly #owned = new Map<string, InstrumentResolution>();
  /** Resolutions by `instrumentKey` of the source instrument. */
  readonly resolutions = new Map<string, InstrumentResolution>();
  readonly #resolved = new Map<string, InstrumentResolution>();
  /** Compositions by `identifierKey` of the fund identity. */
  readonly compositions = new Map<string, FundComposition>();
  readonly unverified = new Map<string, FundComposition>();
  readonly instruments = new Map<string, CompositionInstrument>();
  readonly selected: HeldInstrument[] = [];

  async instrument(
    id: string,
    type: AssetType | null,
    company: string | null,
    label = `Synthetic ${id}`,
  ): Promise<CompositionInstrument> {
    const existing = this.instruments.get(id);
    if (existing != null) return existing;
    const instrument: CompositionInstrument = { label, identifiers: { "synthetic:instrument": id } };
    const provenance = provenanceOf(SOURCE, `record-${id}`, RETRIEVED);
    const evidence = instrumentEvidence(
      instrument.identifiers,
      { value: identifier("synthetic:instrument", id), provenance },
      type == null ? null : { value: type, provenance },
      company == null ? null : { value: identifier("synthetic:company", company), provenance },
    );
    const resolution = await resolve(instrument, [evidence], () => Promise.resolve([]), () => false);
    this.resolutions.set(instrumentKey(instrument), resolution);
    this.#resolved.set(id, resolution);
    this.instruments.set(id, instrument);
    return instrument;
  }

  async hold(
    id: string,
    name: string,
    type: AssetType | null,
    company: string | null,
    shares: number,
    price: number,
  ): Promise<HeldInstrument> {
    const security = this.holdings.hold(name, `SYNTH-${id}`, shares, price);
    await this.instrument(id, type, company);
    this.#owned.set(security.uuid, this.#resolved.get(id)!);
    this.selected.push(security);
    return security;
  }

  async holdWithoutPrice(
    id: string,
    name: string,
    type: AssetType | null,
    company: string | null,
    shares: number,
  ): Promise<HeldInstrument> {
    const security = this.holdings.holdWithoutPrice(name, `SYNTH-${id}`, shares);
    await this.instrument(id, type, company);
    this.#owned.set(security.uuid, this.#resolved.get(id)!);
    this.selected.push(security);
    return security;
  }

  row(instrument: CompositionInstrument, weight: string): Constituent {
    return { instrument, weight };
  }

  /** A validated composition of a held fund. */
  composition(
    fundOrId: CompositionInstrument | string,
    rows: readonly Constituent[],
    completeness: Completeness = "UNKNOWN",
  ): void {
    const fund = typeof fundOrId === "string" ? this.instruments.get(fundOrId)! : fundOrId;
    this.compositions.set(identifierKey(this.resolutions.get(instrumentKey(fund))!.instrument!), {
      provenance: {
        source: SOURCE,
        fund,
        retrievedAt: RETRIEVED,
        providerRefreshedAt: null,
        holdingsEffectiveDate: null,
      },
      denominator: "TOTAL_FUND_NAV",
      exposureBasis: "PHYSICAL_HOLDINGS",
      completeness,
      constituents: [...rows],
    });
  }

  /** A composition whose weights are not validated. */
  unverifiedComposition(
    fundOrId: CompositionInstrument | string,
    rows: readonly Constituent[],
    completeness: Completeness = "UNKNOWN",
  ): void {
    const fund = typeof fundOrId === "string" ? this.instruments.get(fundOrId)! : fundOrId;
    this.unverified.set(identifierKey(this.resolutions.get(instrumentKey(fund))!.instrument!), {
      provenance: {
        source: SOURCE,
        fund,
        retrievedAt: RETRIEVED,
        providerRefreshedAt: null,
        holdingsEffectiveDate: null,
      },
      denominator: "UNKNOWN",
      exposureBasis: "UNKNOWN",
      completeness,
      constituents: [...rows],
    });
  }

  result(unverified: ReadonlyMap<string, FundComposition> = this.unverified): LookThroughResult {
    const valuation = this.holdings.valuation(VALUATION_DATE, this.selected);
    return calculate(valuation, this.#owned, this.resolutions, this.compositions, unverified);
  }

  model(result: LookThroughResult): Model {
    return new LookThroughViewPresenter().present(result);
  }
}

/** The instrument of a held security as the status rows reference it. */
export const statusInstrument = (security: HeldInstrument): CompositionInstrument => asCompositionInstrument(security);

function usable(fund: CompositionInstrument, ...weights: string[]): FundComposition {
  return {
    provenance: {
      source: SOURCE,
      fund,
      retrievedAt: RETRIEVED,
      providerRefreshedAt: null,
      holdingsEffectiveDate: null,
    },
    denominator: "TOTAL_FUND_NAV",
    exposureBasis: "PHYSICAL_HOLDINGS",
    completeness: "UNKNOWN",
    constituents: weights.map((weight, i) => ({
      instrument: { label: `Synthetic constituent ${i}`, identifiers: { "synthetic:instrument": `constituent-${i}` } },
      weight,
    })),
  };
}

function status(
  security: HeldInstrument,
  retained: FundComposition | null,
  attempt: CompositionStatus | null,
  preview: FundComposition | null = null,
): FundStatus {
  const global = {
    storeState: "SESSION_ONLY" as const,
    effectiveMode: { mode: "SESSION_ONLY" as const, reason: "POLICY_UNVERIFIED" as const },
  };
  const facts = newFundFacts(statusInstrument(security), SOURCE, retained, attempt, null, false, preview);
  return present(CLOCK, global, [facts]).funds[0];
}

/** A row with a usable composition. */
export const withData = (security: HeldInstrument): FundStatus =>
  status(security, usable(statusInstrument(security), "0.5", "0.5"), "RECEIVED");

/** A row whose provider has no composition. */
export const withoutComposition = (security: HeldInstrument): FundStatus => status(security, null, "UNAVAILABLE");

/** A row with a failed lookup and no data. */
export const failed = (security: HeldInstrument): FundStatus => status(security, null, "FAILED");

/** A row whose received composition was rejected, because its weights add up to more than one. */
export const rejected = (security: HeldInstrument): FundStatus =>
  status(security, null, "RECEIVED", usable(statusInstrument(security), "0.8", "0.8"));

/** A row of a security that was never answered. */
export const checking = (security: HeldInstrument): FundStatus => status(security, null, null);
