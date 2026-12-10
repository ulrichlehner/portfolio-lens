// The highest price per held instrument across runs (change add-action-plan, design D3a): `highs.json` in the cache
// directory, by PP's instrument id, with the price per share in the reporting currency and its day. It holds no
// shares, values or names. An unreadable file counts as empty, so a run never fails on it.
import { join } from "node:path";
import type { PricePoint } from "../core/positions.ts";
import * as AtomicFiles from "./atomic_files.ts";

export const FILE = "highs.json";
const VERSION = 1;

export function read(cacheDir: string): Map<string, PricePoint> {
  const out = new Map<string, PricePoint>();
  let text: string;
  try {
    text = Deno.readTextFileSync(join(cacheDir, FILE));
  } catch {
    return out;
  }
  try {
    const json = JSON.parse(text);
    if (json?.version !== VERSION || typeof json.highs !== "object" || json.highs == null) return out;
    for (const [uuid, point] of Object.entries(json.highs as Record<string, unknown>)) {
      const p = point as { date?: unknown; price?: unknown };
      if (typeof p?.date === "string" && typeof p.price === "number" && Number.isFinite(p.price)) {
        out.set(uuid, { date: p.date, price: p.price });
      }
    }
  } catch {
    return new Map();
  }
  return out;
}

/** Writes the highs; false when the file could not be written. */
export function write(cacheDir: string, highs: ReadonlyMap<string, PricePoint>): boolean {
  const sorted = [...highs.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const body = { version: VERSION, highs: Object.fromEntries(sorted) };
  try {
    AtomicFiles.write(join(cacheDir, FILE), new TextEncoder().encode(JSON.stringify(body, null, 2) + "\n"));
    return true;
  } catch {
    return false;
  }
}
