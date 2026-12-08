// Port of io.portfoliolens.provider.EulerpoolFundCompositionProvider: source adapter for the public Eulerpool OpenAPI
// holdings schema (https://api.eulerpool.com/api/1/documentation/yaml). The endpoint describes top holdings, not
// validated NAV or economic exposure. No classification or company identity is inferred from labels, ISINs or
// nullable assetType strings.
//
// Lookup prefers the ISIN namespace, then eulerpool:symbol. Credentials are resolved per call and account, never
// configured on a shared instance. A provider built without credentials is deliberately unconfigured. The key reaches
// the transport only as the authorization value; no response body, header, exception text or key is put into a result,
// an error or the text form of a value.
//
// Parity notes: the transport is injected (the job passes `transport(fetchGet(userAgent))`; the Java default download
// is not ported). Thread interruption has no equivalent, so the Java CANCELLED outcome of an interrupted request is not
// produced. A Retry-After of more seconds than a date can hold gives no retry time (Java: up to year 1000000000).
import { type CompanyProfile, companyProfile } from "../core/company_profile.ts";
import { countryOfName } from "../core/company_attributes.ts";
import {
  type Completeness,
  type CompositionProvenance,
  type CompositionResult,
  compositionResult,
  type Constituent,
  type Denominator,
  type ExposureBasis,
  type FundComposition,
  type ProviderAccount,
} from "../core/composition.ts";
import type { CompositionInstrument } from "../core/composition_instrument.ts";
import {
  type CompositionPersistencePolicy,
  compositionPersistencePolicy,
} from "../core/composition_persistence_policy.ts";
import { type Clock, instantText, parseDate, parseHttpDate, parseInstant, plusSeconds } from "../core/dates.ts";
import { Dec } from "../core/decimal.ts";
import { EnrichmentFailure } from "../core/composition_refresh_coordinator.ts";
import type { CompanyEnrichmentCache } from "../core/company_enrichment_cache.ts";
import {
  type Identifier,
  identifier,
  type InstrumentEvidence,
  instrumentEvidence,
  ISIN,
  provenance,
} from "../core/instrument_evidence.ts";
import type { AssetType } from "../core/instrument_kind.ts";
import { type Entry, type RevenueSplit, revenueSplitOf } from "../core/revenue_split.ts";
import { header, type HttpGet } from "../http/http_get.ts";
import { IoError } from "../http/io_error.ts";
import type { FundCompositionProvider } from "./fund_composition_provider.ts";
import {
  equalsIgnoreCase,
  field,
  isObject,
  javaTrim,
  number,
  optionalNumber,
  optionalText,
  parseStrict,
  plainString,
  text,
} from "./provider_json.ts";

export const ID = "EULERPOOL";
export const SYMBOL = "eulerpool:symbol";
/** Worst-case requests of one classification: profile, search and bond list. Most instruments need one. */
export const CLASSIFICATION_REQUEST_COST = 3;
/** Longest descriptive profile value kept; the company cache stores at most 1024 characters. */
export const MAX_PROFILE_TEXT = 256;

const BASE = "https://api.eulerpool.com/api/1/";
const KEY = /^[A-Za-z0-9._~+/-]+=*$/;
const PATH_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const ISIN_FORMAT = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

/** The key of an account, null where there is none. Throws where the store cannot be read. */
export type CredentialAccess = (account: ProviderAccount) => Promise<string | null>;

/** A GET with an authorization value. Implementations must not log credentials or follow redirects. */
export type Transport = (url: URL, authorization: string) => Promise<EulerpoolResponse>;

/** The answer of the provider. Its text and JSON forms show the status only, never the body or the Retry-After value. */
export interface EulerpoolResponse {
  readonly status: number;
  readonly body: string | null;
  readonly retryAfter: string | null;
  toString(): string;
  toJSON(): { status: number };
}

export function eulerpoolResponse(status: number, body: string | null, retryAfter: string | null = null) {
  const response: EulerpoolResponse = {
    status,
    body,
    retryAfter,
    toString: () => `Eulerpool response [status=${status}]`,
    toJSON: () => ({ status }),
  };
  return response;
}

/** Adapts a GET to this provider's {@link Transport}; error bodies are dropped, they may reflect credentials. */
export function transport(http: HttpGet): Transport {
  return async (url, authorization) => {
    const response = await http(url, { "Authorization": authorization, "Accept": "application/json" });
    return eulerpoolResponse(
      response.status,
      response.status === 200 ? response.body : null,
      header(response, "Retry-After"),
    );
  };
}

export interface EulerpoolOptions {
  /** Without credentials the provider answers AUTHENTICATION_FAILED and makes no request. */
  readonly credentials?: CredentialAccess;
  readonly transport?: Transport;
  readonly clock?: Clock;
  /** The user's per-account confirmation that the plan allows local storage. */
  readonly localStorageConfirmed?: (account: ProviderAccount) => boolean;
}

/** What classification shares with enrichment (see {@link EulerpoolFundCompositionProvider.classify}). */
export interface ClassifyOptions {
  /** The shared profile cache, or null for none. */
  readonly profiles: CompanyEnrichmentCache | null;
  readonly profileFirst: boolean;
  /** Counts the provider requests made, so a caller can release the unused part of its budget reservation. */
  readonly requests: { count: number };
}

const isBlank = (value: string | null | undefined) => value == null || value.trim() === "";

/** The time a Retry-After header names, as seconds or as a date; null when absent or malformed. */
export function retryAfter(headerValue: string | null, clock: Clock): string | null {
  if (headerValue == null) return null;
  const value = javaTrim(headerValue);
  if (/^[0-9]+$/.test(value)) {
    const at = BigInt(value) > 9223372036854775807n ? null : plusSeconds(clock(), Number(value));
    return at == null ? null : instantText(at);
  }
  const at = parseHttpDate(value);
  return at == null ? null : instantText(at);
}

const failure = (status: CompositionResult["status"]) => compositionResult(status, null);

function checkAccount(account: ProviderAccount) {
  if (account.providerId !== ID) throw new RangeError("account of another provider");
}

/** The ID of a row is the ISIN, else the symbol; repeated rows of one security must agree. */
function inconsistentDuplicate(
  isin: string,
  nominal: Dec,
  percent: Dec,
  nominalBy: Map<string, Dec>,
  weightBy: Map<string, Dec>,
): boolean {
  const previousNominal = nominalBy.get(isin);
  const previousWeight = weightBy.get(isin);
  if (previousNominal === undefined) nominalBy.set(isin, nominal);
  if (previousWeight === undefined) weightBy.set(isin, percent);
  return previousNominal !== undefined && previousWeight !== undefined && previousNominal.eq(nominal) &&
    !previousWeight.eq(percent);
}

/** A status that answers for this instrument alone that the provider has no data: no content or a client error. */
const answeredWithout = (status: number) => status === 204 || (status >= 400 && status < 500 && status !== 408);

const NOT_CONFIGURED: CredentialAccess = () => Promise.resolve(null);
const NO_TRANSPORT: Transport = () => Promise.reject(new IoError("no transport configured"));

export class EulerpoolFundCompositionProvider implements FundCompositionProvider {
  readonly #credentials: CredentialAccess;
  readonly #transport: Transport;
  readonly #clock: Clock;
  readonly #localStorageConfirmed: (account: ProviderAccount) => boolean;

  constructor(options: EulerpoolOptions = {}) {
    this.#credentials = options.credentials ?? NOT_CONFIGURED;
    this.#transport = options.transport ?? NO_TRANSPORT;
    this.#clock = options.clock ?? (() => new Date());
    this.#localStorageConfirmed = options.localStorageConfirmed ?? (() => false);
  }

  getId(): string {
    return ID;
  }

  getPersistencePolicy(account: ProviderAccount): CompositionPersistencePolicy {
    checkAccount(account);
    // The user's own confirmation; no maximum age is introduced.
    return compositionPersistencePolicy(account, this.#localStorageConfirmed(account) ? "PERMITTED" : "UNVERIFIED");
  }

  async getComposition(account: ProviderAccount, fund: CompositionInstrument): Promise<CompositionResult> {
    checkAccount(account);
    const first = fund.identifiers["ISIN"];
    const id = !isBlank(first) ? first : fund.identifiers[SYMBOL];
    // Restrict identifiers to one path segment, never a URL or query string.
    if (isBlank(id) || !PATH_SEGMENT.test(id)) return failure("UNSUPPORTED");
    try {
      const token = await this.#credentials(account);
      if (token == null || !KEY.test(token)) return failure("AUTHENTICATION_FAILED");
      const response = await this.#transport(new URL(`${BASE}etf/holdings/${id}`), `Bearer ${token}`);
      switch (response.status) {
        case 200:
          return this.#parse(account, fund, response.body);
        case 204:
        case 404:
          return failure("UNAVAILABLE");
        case 401:
          return failure("AUTHENTICATION_FAILED");
        case 402:
        case 403:
          return failure("ENTITLEMENT_FAILED");
        case 429:
          return compositionResult("RATE_LIMITED", null, retryAfter(response.retryAfter, this.#clock));
        default:
          return failure("FAILED");
      }
    } catch {
      // No response bodies, exception messages, headers or keys escape.
      return failure("FAILED");
    }
  }

  /**
   * Classification, optionally sharing company profiles with enrichment. Every equity/profile answer, also "not
   * found", goes into the profile cache, so enrichment does not request it again, and a cached answer replaces the
   * profile request. With `profileFirst`, an ISIN is classified from its profile first: a profile with a sector or
   * industry establishes an equity in one request. Search and the bond list follow only when the profile does not
   * decide. Profile and bond list are asked by ISIN only, since their answers can only match an ISIN.
   *
   * Throws an IoError where a request fails and an EnrichmentFailure where the account or the rate is the problem.
   */
  async classify(
    account: ProviderAccount,
    instrument: CompositionInstrument,
    options: ClassifyOptions = { profiles: null, profileFirst: false, requests: { count: 0 } },
  ): Promise<InstrumentEvidence | null> {
    checkAccount(account);
    const { profiles, profileFirst, requests } = options;
    const queries = this.#identifiers(instrument);
    if (queries.length === 0) return null;
    const token = await this.#credentials(account);
    if (token == null || !KEY.test(token)) throw new EnrichmentFailure(failure("AUTHENTICATION_FAILED"));
    const rawIsin = instrument.identifiers["ISIN"];
    const isin = rawIsin != null && queries.includes(javaTrim(rawIsin)) ? javaTrim(rawIsin) : null;

    if (profileFirst && isin != null) {
      const evidence = await this.#profileEvidence(account, instrument, isin, token, profiles, requests);
      if (evidence != null) return evidence;
    }
    // Exact ISIN or ticker evidence only. A result's ISIN is never used to replace the source identity: some
    // providers index a different listing.
    for (const query of queries) {
      const search = await this.#request(`${BASE}equity/search?q=${query}`, token, requests);
      if (search.status === 200) {
        const evidence = this.#parseSearch(account, instrument, search.body);
        if (evidence != null) return evidence;
      } else if (!answeredWithout(search.status)) throw new IoError("search failed");
    }
    if (isin == null) return null;
    if (!profileFirst) {
      const evidence = await this.#profileEvidence(account, instrument, isin, token, profiles, requests);
      if (evidence != null) return evidence;
    }
    const bonds = await this.#request(`${BASE}bonds/list?q=${isin}`, token, requests);
    if (bonds.status === 200 && this.#isBond(isin, bonds.body)) return this.#bondEvidence(account, instrument);
    if (bonds.status !== 200 && !answeredWithout(bonds.status)) throw new IoError("bond list failed");
    return null;
  }

  /** Equity evidence from the ISIN's profile: from the shared cache when it holds an answer, else from one request. */
  async #profileEvidence(
    account: ProviderAccount,
    instrument: CompositionInstrument,
    isin: string,
    token: string,
    profiles: CompanyEnrichmentCache | null,
    requests: { count: number },
  ): Promise<InstrumentEvidence | null> {
    // Only the ISIN form that enrichment requests shares its cache entry.
    const shared = profiles != null && ISIN_FORMAT.test(isin) ? profiles : null;
    const cached = shared == null ? null : shared.profile(account, isin);
    if (cached != null) {
      const value = cached.value;
      return value != null && (value.sector != null || value.industry != null)
        ? this.#buildEvidence(account, instrument, "stock", "equity/profile")
        : null;
    }
    // Captured before the request, so an answer arriving after a withdrawal of local storage is kept for the session
    // only.
    const generation = shared == null ? 0 : shared.generation(account);
    const response = await this.#request(`${BASE}equity/profile/${isin}`, token, requests);
    if (response.status === 204 || response.status === 404) {
      shared?.putProfile(account, isin, null, generation);
      return null;
    }
    // Another client error is no profile for this instrument, but not a shared answer for enrichment.
    if (answeredWithout(response.status)) return null;
    if (response.status !== 200) throw new IoError("profile failed");
    if (shared != null) {
      let parsed: CompanyProfile | null = null;
      try {
        parsed = this.#parseCompanyProfile(isin, response.body);
      } catch (e) {
        // A malformed profile is not shared; enrichment asks for it itself.
        if (!(e instanceof IoError)) throw e;
      }
      if (parsed != null) shared.putProfile(account, isin, parsed, generation);
    }
    return this.#parseProfile(account, instrument, response.body);
  }

  async #request(url: string, token: string, requests: { count: number }): Promise<EulerpoolResponse> {
    requests.count++;
    return await this.#classificationResponse(url, token);
  }

  /**
   * Descriptive company profile of an ISIN from equity/profile: country, currency, sector, industry and market
   * capitalization (in millions). Null when the provider has no profile. A malformed answer, or one for another ISIN,
   * fails with an IoError instead of counting as "no profile".
   */
  async profile(account: ProviderAccount, isin: string): Promise<CompanyProfile | null> {
    checkAccount(account);
    if (!ISIN_FORMAT.test(isin)) throw new RangeError("not an ISIN");
    const token = await this.#credentials(account);
    if (token == null || !KEY.test(token)) throw new EnrichmentFailure(failure("AUTHENTICATION_FAILED"));
    const response = await this.#classificationResponse(`${BASE}equity/profile/${isin}`, token);
    if (response.status === 204 || response.status === 404) return null;
    if (response.status !== 200) throw new IoError("profile failed");
    return this.#parseCompanyProfile(isin, response.body);
  }

  #parseCompanyProfile(isin: string, body: string | null): CompanyProfile {
    if (isBlank(body)) throw new IoError("empty profile");
    try {
      const json = parseStrict(body!);
      if (!isObject(json)) throw new IoError("not a profile");
      if (!equalsIgnoreCase(isin, text(json, "isin") ?? "")) throw new IoError("profile of another ISIN");
      // Country names that do not map to an ISO code stay unknown. A descriptive field of an unexpected type is
      // unknown too: it must not make the whole answer fail, which would ask for the same answer again in every run.
      const countryName = optionalText(json, "country");
      const country = countryName == null ? null : countryOfName(countryName);
      const currencyText = optionalText(json, "currency");
      const currency = currencyText != null && /^[A-Z]{3}$/.test(javaTrim(currencyText))
        ? javaTrim(currencyText)
        : null;
      // Overlong values stay unknown as well, so that the cache can always store the profile.
      const descriptive = (name: string) => {
        const value = optionalText(json, name);
        const trimmed = value == null ? null : javaTrim(value);
        return trimmed != null && trimmed !== "" && trimmed.length <= MAX_PROFILE_TEXT ? trimmed : null;
      };
      const capitalization = optionalNumber(json, "mcap");
      const marketCap = capitalization != null && !new Dec(capitalization.text).isNegative() &&
          plainString(capitalization.text, 0).length <= MAX_PROFILE_TEXT
        ? new Dec(capitalization.text)
        : null;
      return companyProfile(
        isin,
        country,
        currency,
        descriptive("sector"),
        descriptive("industry"),
        marketCap,
        instantText(this.#clock()),
      );
    } catch {
      // No response bodies or exception messages escape.
      throw new IoError("malformed profile");
    }
  }

  /**
   * Latest reported revenue by geography of an ISIN from equity/regions, normalized and reduced to percentages. Only
   * entries of the newest period on a geographical axis count; if several geographical axes exist for it, the one with
   * the most entries. Null when the provider has none. A malformed answer fails with an IoError.
   */
  async revenueRegions(account: ProviderAccount, isin: string): Promise<RevenueSplit | null> {
    checkAccount(account);
    if (!ISIN_FORMAT.test(isin)) throw new RangeError("not an ISIN");
    const token = await this.#credentials(account);
    if (token == null || !KEY.test(token)) throw new EnrichmentFailure(failure("AUTHENTICATION_FAILED"));
    const response = await this.#classificationResponse(`${BASE}equity/regions/${isin}`, token);
    if (response.status === 204 || response.status === 404) return null;
    if (response.status !== 200) throw new IoError("regions failed");
    return this.#parseRevenueRegions(isin, response.body);
  }

  #parseRevenueRegions(isin: string, body: string | null): RevenueSplit | null {
    if (isBlank(body)) throw new IoError("empty regions");
    try {
      const json = parseStrict(body!);
      if (!Array.isArray(json)) throw new IoError("not a list");
      const periods = new Map<string, Map<string, Entry[]>>();
      for (const element of json) {
        if (!isObject(element)) throw new IoError("not a row");
        const period = parseDate(text(element, "period")!);
        if (period == null) throw new IoError("not a date");
        const axis = text(element, "axis") ?? "";
        const percentage = number(element, "percentage");
        const entry: Entry = {
          label: text(element, "label") ?? "",
          member: text(element, "member") ?? "",
          percentage: percentage == null ? null : new Dec(percentage.text),
        };
        if (axis.toLowerCase().includes("geograph")) {
          const axes = periods.get(period) ?? new Map<string, Entry[]>();
          periods.set(period, axes);
          axes.set(axis, [...(axes.get(axis) ?? []), entry]);
        }
      }
      // The newest period that has usable entries on a geographical axis.
      for (const period of [...periods.keys()].sort().reverse()) {
        let best: Entry[] | null = null;
        for (const axis of [...periods.get(period)!.keys()].sort()) {
          const entries = periods.get(period)!.get(axis)!;
          if (best == null || entries.length > best.length) best = entries;
        }
        const split = revenueSplitOf(isin, period, best!, instantText(this.#clock()));
        if (split != null) return split;
      }
      return null;
    } catch {
      // No response bodies or exception messages escape.
      throw new IoError("malformed regions");
    }
  }

  #identifiers(instrument: CompositionInstrument): string[] {
    const result: string[] = [];
    const isin = instrument.identifiers["ISIN"];
    if (!isBlank(isin)) result.push(javaTrim(isin));
    const symbol = instrument.identifiers[SYMBOL];
    if (result.length === 0 && !isBlank(symbol)) result.push(javaTrim(symbol));
    return result.filter((value) => PATH_SEGMENT.test(value));
  }

  async #classificationResponse(url: string, token: string): Promise<EulerpoolResponse> {
    const response = await this.#transport(new URL(url), `Bearer ${token}`);
    const status = response.status === 401
      ? "AUTHENTICATION_FAILED"
      : response.status === 402 || response.status === 403
      ? "ENTITLEMENT_FAILED"
      : response.status === 429
      ? "RATE_LIMITED"
      : null;
    if (status != null) {
      throw new EnrichmentFailure(
        compositionResult(
          status,
          null,
          status === "RATE_LIMITED" ? retryAfter(response.retryAfter, this.#clock) : null,
        ),
      );
    }
    return response;
  }

  #parseSearch(
    account: ProviderAccount,
    instrument: CompositionInstrument,
    body: string | null,
  ): InstrumentEvidence | null {
    if (isBlank(body)) return null;
    try {
      const json = parseStrict(body!);
      if (!isObject(json)) return null;
      const results = field(json, "results");
      if (!Array.isArray(results)) return null;
      const isin = instrument.identifiers["ISIN"];
      const symbol = instrument.identifiers[SYMBOL];
      let match: InstrumentEvidence | null = null;
      for (const row of results) {
        if (!isObject(row)) continue;
        const resultIsin = text(row, "isin");
        const resultTicker = text(row, "ticker");
        const type = text(row, "type");
        if (type == null) continue;
        const exact = !isBlank(isin)
          ? equalsIgnoreCase(isin, resultIsin)
          : symbol != null && equalsIgnoreCase(symbol, resultTicker);
        if (exact) {
          const candidate = this.#buildEvidence(account, instrument, type, "equity/search");
          if (match != null && match.classification?.value !== (candidate?.classification?.value ?? null)) return null;
          match = candidate;
        }
      }
      return match;
    } catch {
      return null;
    }
  }

  #parseProfile(
    account: ProviderAccount,
    instrument: CompositionInstrument,
    body: string | null,
  ): InstrumentEvidence | null {
    if (isBlank(body)) return null;
    try {
      const json = parseStrict(body!);
      if (!isObject(json)) return null;
      const sector = optionalText(json, "sector") ?? "";
      const industry = optionalText(json, "industry") ?? "";
      const isin = instrument.identifiers["ISIN"];
      if (isin == null || !equalsIgnoreCase(isin, text(json, "isin") ?? "")) return null;
      if (isBlank(sector) && isBlank(industry)) return null;
      return this.#buildEvidence(account, instrument, "stock", "equity/profile");
    } catch {
      return null;
    }
  }

  #identity(instrument: CompositionInstrument): Identifier {
    const isin = instrument.identifiers["ISIN"];
    return !isBlank(isin) ? identifier(ISIN, javaTrim(isin)) : identifier(SYMBOL, instrument.identifiers[SYMBOL]);
  }

  #buildEvidence(
    account: ProviderAccount,
    instrument: CompositionInstrument,
    type: string,
    reference: string,
  ): InstrumentEvidence | null {
    let assetType: AssetType;
    switch (type.toLowerCase()) {
      case "stock":
      case "share":
      case "equity":
        assetType = "EQUITY";
        break;
      case "etf":
      case "fund":
      case "mutual fund":
      case "mutual_fund":
        assetType = "FUND";
        break;
      case "bond":
      case "fixed income":
      case "crypto":
      case "cryptocurrency":
        assetType = "OTHER_NON_EQUITY";
        break;
      default:
        return null;
    }
    const origin = provenance(account, reference, instantText(this.#clock()));
    const identity = this.#identity(instrument);
    return instrumentEvidence(
      { [identity.namespace]: identity.value },
      { value: identity, provenance: origin },
      { value: assetType, provenance: origin },
      assetType === "EQUITY" ? { value: identity, provenance: origin } : null,
    );
  }

  #bondEvidence(account: ProviderAccount, instrument: CompositionInstrument): InstrumentEvidence {
    const origin = provenance(account, "bonds/list", instantText(this.#clock()));
    const identity = this.#identity(instrument);
    return instrumentEvidence(
      { [identity.namespace]: identity.value },
      { value: identity, provenance: origin },
      { value: "OTHER_NON_EQUITY", provenance: origin },
      null,
    );
  }

  #isBond(query: string, body: string | null): boolean {
    if (isBlank(body)) return false;
    try {
      const json = parseStrict(body!);
      if (!isObject(json)) return false;
      const data = field(json, "data");
      if (!Array.isArray(data)) return false;
      return data.some((element) => isObject(element) && equalsIgnoreCase(query, text(element, "isin") ?? ""));
    } catch {
      return false;
    }
  }

  #parse(account: ProviderAccount, fund: CompositionInstrument, body: string | null): CompositionResult {
    if (isBlank(body)) return failure("MALFORMED_RESPONSE");
    try {
      const json = parseStrict(body!);
      if (!Array.isArray(json)) return failure("MALFORMED_RESPONSE");
      if (json.length === 0) return failure("UNAVAILABLE");

      const constituents: Constituent[] = [];
      const refreshTimes: (string | null)[] = [];
      // A provider answer that repeats one security with the same nominal amount but a different weight is internally
      // inconsistent. Observed in a bond fund whose response merged two vintages or share classes: identical ISIN and
      // share, different percent and value. Such rows must not be summed as if they were two legitimate positions.
      const nominalBy = new Map<string, Dec>();
      const weightBy = new Map<string, Dec>();
      for (const row of json) {
        if (!isObject(row)) return failure("MALFORMED_RESPONSE");
        const ids: Record<string, string> = {};
        for (const [name, namespace] of [["isin", "ISIN"], ["cusip", "CUSIP"], ["symbol", SYMBOL]] as const) {
          const value = text(row, name);
          if (value != null && value.trim() !== "") ids[namespace] = value;
        }
        // Validate known nullable fields without inventing classifications.
        text(row, "assetType");
        text(row, "etf_symbol");
        text(row, "logo");
        const nominal = number(row, "share");
        number(row, "value");
        const percent = number(row, "percent");
        if (
          ids["ISIN"] != null && nominal != null && percent != null &&
          inconsistentDuplicate(ids["ISIN"], new Dec(nominal.text), new Dec(percent.text), nominalBy, weightBy)
        ) return failure("MALFORMED_RESPONSE");
        constituents.push({
          instrument: { label: text(row, "name") ?? "", identifiers: ids },
          weight: percent == null ? null : plainString(percent.text, 2),
        });
        const updated = text(row, "updated_at");
        if (updated == null) refreshTimes.push(null);
        else {
          const instant = parseInstant(updated);
          if (instant == null) return failure("MALFORMED_RESPONSE");
          refreshTimes.push(instant);
        }
      }
      // A common refresh is representable; different or missing row vintages must not be collapsed into the newest
      // date or an invented date.
      const refresh = new Set(refreshTimes).size === 1 ? refreshTimes[0] : null;
      const origin: CompositionProvenance = {
        source: account,
        fund,
        retrievedAt: instantText(this.#clock()),
        providerRefreshedAt: refresh,
        holdingsEffectiveDate: null,
      };
      const denominator: Denominator = "UNKNOWN";
      const exposureBasis: ExposureBasis = "UNKNOWN";
      const completeness: Completeness = "UNKNOWN";
      const composition: FundComposition = {
        provenance: origin,
        denominator,
        exposureBasis,
        completeness,
        constituents,
      };
      return compositionResult("RECEIVED", composition);
    } catch {
      return failure("MALFORMED_RESPONSE");
    }
  }
}
