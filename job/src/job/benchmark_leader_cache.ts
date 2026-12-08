// Port of io.portfoliolens.job.BenchmarkLeaderCache: the largest constituent of the benchmark fund's composition, by
// ISIN, in one versioned file of the cache directory (change risk-budget, design D4). Only this derived name and weight
// is kept, never the composition. An entry is asked again at most every REFRESH_DAYS days; an entry without a
// constituent records that the provider had no usable composition. A file of another version or a broken file is
// deleted and rebuilt.
//
// The file is the Java file: `{"version":1,"isin":..,"name":..,"weight":0.048,"fetched":".."}`, name and weight only
// where there is a leader.
import { join } from "node:path";
import { daysBetween } from "../core/dates.ts";
import { bigDecimalString } from "../core/decimal.ts";
import type { Company } from "../core/risk_budget.ts";
import { isFile } from "../core/file_io.ts";
import * as AtomicFiles from "./atomic_files.ts";
import { asBigDecimal, asDate, asInt, asString, get, parseObject, quote } from "./gson.ts";

export const FILE = "benchmark-leader.json";
const VERSION = 1;
export const REFRESH_DAYS = 30;

/** The benchmark's largest constituent, null when none was usable, and the day it was asked. */
export interface Entry {
  readonly isin: string;
  readonly leader: Company | null;
  readonly fetched: string;
}

export const fresh = (entry: Entry, benchmark: string, today: string) =>
  entry.isin === benchmark && daysBetween(entry.fetched, today) < REFRESH_DAYS;

export class BenchmarkLeaderCache {
  readonly #file: string;

  constructor(directory: string) {
    this.#file = join(directory, FILE);
  }

  load(): Entry | null {
    if (!isFile(this.#file)) return null;
    try {
      const root = parseObject(new TextDecoder("utf-8", { ignoreBOM: true }).decode(Deno.readFileSync(this.#file)));
      if (asInt(get(root, "version")) !== VERSION) throw new RangeError("version");
      const leader = get(root, "name") !== undefined
        ? { name: asString(get(root, "name")), share: asBigDecimal(get(root, "weight")) }
        : null;
      return { isin: asString(get(root, "isin")), leader, fetched: asDate(get(root, "fetched")) };
    } catch {
      this.delete();
      return null;
    }
  }

  /** An IoError where the file cannot be written. */
  store(entry: Entry): void {
    const leader = entry.leader == null
      ? ""
      : `,"name":${quote(entry.leader.name)},"weight":${bigDecimalString(entry.leader.share)}`;
    const text = `{"version":${VERSION},"isin":${quote(entry.isin)}${leader},"fetched":${quote(entry.fetched)}}`;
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
