// Port of io.portfoliolens.job.FundCostCache: the running costs (TER) of funds and of the benchmark from the provider's
// fund profile, by ISIN, in one versioned file of the cache directory (change strategy-check, spec "Fund running
// costs"). An entry is asked again at most every REFRESH_DAYS days; an entry without a TER records that the provider
// gave none. A file of another version or a broken file is deleted and rebuilt.
//
// The file is the Java file: `{"version":1,"funds":{"<isin>":{"ter":0.0022,"fetched":".."},..}}`. Parity: Java writes
// the funds in the order of the HashMap that it is given, which `hashMapOrder` reproduces for a map whose entries were
// put in the order of this map.
import { join } from "node:path";
import { daysBetween } from "../core/dates.ts";
import { bigDecimalString, type Dec } from "../core/decimal.ts";
import { isFile } from "../core/file_io.ts";
import * as AtomicFiles from "./atomic_files.ts";
import { asBigDecimal, asDate, asInt, asObject, get, parseObject, quote } from "./gson.ts";
import { hashMapOrder } from "../core/java_hash_map.ts";

export const FILE = "fund-costs.json";
const VERSION = 1;
export const REFRESH_DAYS = 30;

/** A TER as a fraction, null when the provider gave none, and the day it was asked. */
export interface Entry {
  readonly ter: Dec | null;
  readonly fetched: string;
}

export const fresh = (entry: Entry, today: string) => daysBetween(entry.fetched, today) < REFRESH_DAYS;

export class FundCostCache {
  readonly #file: string;

  constructor(directory: string) {
    this.#file = join(directory, FILE);
  }

  load(): Map<string, Entry> {
    const out = new Map<string, Entry>();
    if (!isFile(this.#file)) return out;
    try {
      const root = parseObject(new TextDecoder("utf-8", { ignoreBOM: true }).decode(Deno.readFileSync(this.#file)));
      if (asInt(get(root, "version")) !== VERSION) throw new RangeError("version");
      const funds = asObject(get(root, "funds"));
      for (const isin of Object.keys(funds)) {
        const o = asObject(funds[isin]);
        const ter = get(o, "ter");
        out.set(isin, {
          ter: ter === undefined || ter === null ? null : asBigDecimal(ter),
          fetched: asDate(get(o, "fetched")),
        });
      }
      return out;
    } catch {
      this.delete();
      return new Map();
    }
  }

  /** An IoError where the file cannot be written. */
  store(entries: ReadonlyMap<string, Entry>): void {
    const funds = hashMapOrder([...entries.keys()]).map((isin) => {
      const entry = entries.get(isin)!;
      const ter = entry.ter == null ? "" : `"ter":${bigDecimalString(entry.ter)},`;
      return `${quote(isin)}:{${ter}"fetched":${quote(entry.fetched)}}`;
    });
    const text = `{"version":${VERSION},"funds":{${funds.join(",")}}}`;
    AtomicFiles.write(this.#file, new TextEncoder().encode(text));
  }

  delete(): void {
    try {
      Deno.removeSync(this.#file);
    } catch {
      // the next store replaces it
    }
  }
}
