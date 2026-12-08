// Port of io.portfoliolens.provider.GleifCompanyRegister: looks up the legal entity records of ISINs in the public GLEIF
// register (https://api.gleif.org, no key, CC0 data). Requests contain only ISINs.
//
// A batch request filters by several ISINs at once, but its records do not say which requested ISIN they belong to.
// An empty batch answer is therefore definitive for all its ISINs; a batch of one ISIN is attributed directly.
// Otherwise the ISINs of the batch are looked up one by one. A single ISIN with more than one record is ambiguous and
// counts as "no record" rather than picking one. Requests are paced by a fixed pause; HTTP 429 stops the lookup with
// the server's retry time. The transport is injected (the job passes `transport(fetchGet(userAgent))`).
import { isCountryCode } from "../core/company_attributes.ts";
import { type Clock, instantText } from "../core/dates.ts";
import { type Register, REGISTER_BATCH, RegisterRateLimited } from "../core/company_enrichment_service.ts";
import { type RegisterRecord, registerRecord } from "../core/register_record.ts";
import { header, type HttpGet } from "../http/http_get.ts";
import { IoError } from "../http/io_error.ts";
import { retryAfter } from "./eulerpool_fund_composition_provider.ts";

/** The answer of the register: the body only of a 200, never of an error. */
export interface GleifResponse {
  readonly status: number;
  readonly body: string | null;
  readonly retryAfter: string | null;
}

/** A GET. Implementations must not follow redirects. */
export type GleifTransport = (url: URL) => Promise<GleifResponse>;

/** Waits between two requests; tests pass a no-op. */
export type Pause = () => Promise<void>;

/** One record of an answer, before it is attributed to an ISIN. */
interface Entry {
  readonly lei: string;
  readonly headquartersCountry: string | null;
  readonly legalCountry: string | null;
  readonly retrievedAt: string;
}

interface Page {
  readonly records: readonly Entry[];
  readonly total: number;
}

const ENDPOINT = "https://api.gleif.org/api/v1/lei-records";
const PAUSE_MS = 1100;
const ISIN_PATTERN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

type Json = null | boolean | string | number | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

const isObject = (value: unknown): value is JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** The member of an object, which must exist (it may be null). */
function member(parent: unknown, name: string): Json {
  if (!isObject(parent) || !Object.hasOwn(parent, name)) throw new IoError("malformed answer");
  return parent[name];
}

function string(value: Json | undefined): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new IoError("malformed answer");
  return value;
}

/** An unassigned or malformed code is unknown, not guessed. */
function country(entity: Json, address: string): string | null {
  if (!isObject(entity)) throw new IoError("malformed answer");
  const value = Object.hasOwn(entity, address) ? entity[address] : null;
  if (value === null) return null;
  if (!isObject(value)) throw new IoError("malformed answer");
  const code = string(Object.hasOwn(value, "country") ? value["country"] : null);
  return code != null && isCountryCode(code) ? code : null;
}

function attribute(isin: string, page: Page): RegisterRecord | null {
  if (page.total !== 1 || page.records.length !== 1) return null;
  const entry = page.records[0];
  return registerRecord(isin, entry.lei, entry.headquartersCountry, entry.legalCountry, entry.retrievedAt);
}

/** Adapts a GET to this register's transport; error bodies are not needed. */
export function transport(http: HttpGet): GleifTransport {
  return async (url) => {
    const response = await http(url, { "Accept": "application/vnd.api+json" });
    return {
      status: response.status,
      body: response.status === 200 ? response.body : null,
      retryAfter: header(response, "Retry-After"),
    };
  };
}

const sleep: Pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

export class GleifCompanyRegister implements Register {
  readonly #transport: GleifTransport;
  readonly #pause: Pause;
  readonly #clock: Clock;
  #requested = false;

  constructor(transport: GleifTransport, pause: Pause = sleep, clock: Clock = () => new Date()) {
    this.#transport = transport;
    this.#pause = pause;
    this.#clock = clock;
  }

  /** The record of each ISIN, null where there is none. Throws an IoError where the register cannot be used. */
  async lookup(isins: readonly string[]): Promise<Map<string, RegisterRecord | null>> {
    const distinct = [...new Set(isins)];
    const result = new Map<string, RegisterRecord | null>();
    if (distinct.length === 0) return result;
    if (distinct.length > REGISTER_BATCH || distinct.some((isin) => !ISIN_PATTERN.test(isin))) {
      throw new RangeError("not a list of ISINs");
    }
    const page = await this.#request(distinct);
    if (page.total === 0 && page.records.length === 0) {
      for (const isin of distinct) result.set(isin, null);
      return result;
    }
    if (distinct.length === 1) {
      result.set(distinct[0], attribute(distinct[0], page));
      return result;
    }
    // Records of a batch cannot be attributed to an ISIN.
    for (const isin of distinct) result.set(isin, attribute(isin, await this.#request([isin])));
    return result;
  }

  async #request(isins: readonly string[]): Promise<Page> {
    if (this.#requested) await this.#pause();
    this.#requested = true;
    // Brackets are percent-encoded; the ISINs are validated, so nothing else needs encoding.
    const url = new URL(`${ENDPOINT}?filter%5Bisin%5D=${isins.join(",")}&page%5Bsize%5D=${REGISTER_BATCH}`);
    const response = await this.#transport(url);
    switch (response.status) {
      case 200:
        return this.#parse(response.body);
      case 404:
        return { records: [], total: 0 };
      case 429:
        throw new RegisterRateLimited(retryAfter(response.retryAfter, this.#clock));
      default:
        throw new IoError("register request failed");
    }
  }

  #parse(body: string | null): Page {
    if (body == null || body.trim() === "") throw new IoError("empty answer");
    try {
      const root = JSON.parse(body) as Json;
      if (!isObject(root)) throw new IoError("malformed answer");
      const data = Object.hasOwn(root, "data") ? root["data"] : null;
      if (!Array.isArray(data)) throw new IoError("malformed answer");
      const total = member(member(member(root, "meta"), "pagination"), "total");
      const retrieved = instantText(this.#clock());
      const records: Entry[] = [];
      for (const element of data) {
        const attributes = member(element, "attributes");
        const lei = string(member(attributes, "lei"));
        if (lei == null || !/^[A-Z0-9]{20}$/.test(lei)) throw new IoError("malformed answer");
        const entity = member(attributes, "entity");
        records.push({
          lei,
          headquartersCountry: country(entity, "headquartersAddress"),
          legalCountry: country(entity, "legalAddress"),
          retrievedAt: retrieved,
        });
      }
      // the total must be a whole number (BigDecimal.longValueExact)
      if (typeof total !== "number" || !Number.isInteger(total)) throw new IoError("malformed answer");
      const count = total;
      if (count < records.length) throw new IoError("malformed answer");
      return { records, total: count };
    } catch {
      // No response bodies or exception messages escape.
      throw new IoError("malformed answer");
    }
  }
}
