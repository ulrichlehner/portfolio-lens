// Port of io.portfoliolens.job.StatusFile: `status.json` beside the page, for monitoring: when the page was generated,
// when the job last checked, the last failure and whether provider data is used. It holds no amounts, names, paths or
// secrets. The file is the Java file, written like Gson's pretty printer writes it; an existing file is read and its
// members are kept, so a member that a run does not set stays where it was.
//
// Narrow interfaces of the page (parts 5b and 5c): `ProviderState` is `PageInput.ProviderState`, `PerformanceStatus` the
// four values of `PerformanceInput` that the file holds. Parity: the existing file is read as strict JSON (Java's
// `JsonParser.parseString` is lenient), so a file that is not strict JSON is replaced, as a broken one is.
import { join } from "node:path";
import type { BenchmarkState } from "../core/benchmark_source.ts";
import { exhausted, type Usage } from "../core/composition_request_budget.ts";
import type { Period, PeriodKind } from "../core/performance_periods.ts";
import type { Result as SignalsResult } from "../core/review_signals.ts";
import { kindId } from "../core/signal_kind.ts";
import * as AtomicFiles from "./atomic_files.ts";
import { type Out, parseObject, prettyPrint, toOut } from "./gson.ts";
import { durationText } from "./java_duration.ts";
import { unconfirmedWarning } from "./lens_config.ts";

export const FILE = "status.json";

/** Whether provider data is used, and if not, why. */
export type ProviderState = "NO_KEY" | "UNCONFIRMED" | "ENABLED";

/** What the file holds of the performance part: the state, the reason for a failure, the periods and the warnings. */
export interface PerformanceStatus {
  readonly state: "OK" | "NO_TRADES" | "FAILED";
  readonly failure: string | null;
  readonly periods: readonly Pick<Period, "kind" | "available">[];
  readonly tradeWarnings: number;
}

/** `name().toLowerCase(Locale.ROOT).replace('_', '-')`. */
const id = (name: string) => name.toLowerCase().replaceAll("_", "-");

/** The identifier of a period in the file. */
export function periodId(kind: PeriodKind): string {
  switch (kind) {
    case "YEAR_TO_DATE":
      return "ytd";
    case "ONE_YEAR":
      return "1y";
    case "TWO_YEARS":
      return "2y";
    case "THREE_YEARS":
      return "3y";
    case "FIVE_YEARS":
      return "5y";
    case "TEN_YEARS":
      return "10y";
    case "SINCE_FIRST_TRADE":
      return "max";
  }
}

/** Why a benchmark is not usable; there is none for the states OK and NOT_CONFIGURED. */
const REASONS: Readonly<Record<Exclude<BenchmarkState, "OK" | "NOT_CONFIGURED">, string>> = {
  NO_KEY: "no provider key",
  NOT_CONFIRMED: "local storage not confirmed",
  UNKNOWN_CURRENCY: "unknown currency",
  UNAVAILABLE: "prices unavailable",
  STALE: "prices not current, cached prices used",
};

function prices(state: BenchmarkState, firstPriceDate: string | null, lastPriceDate: string | null): Map<string, Out> {
  const out = new Map<string, Out>();
  out.set("state", id(state));
  if (state !== "OK" && state !== "NOT_CONFIGURED") out.set("reason", REASONS[state]);
  if (firstPriceDate != null) out.set("firstPriceDate", firstPriceDate);
  if (lastPriceDate != null) out.set("lastPriceDate", lastPriceDate);
  return out;
}

/** One log line: the count per kind and the number of kinds not evaluated. */
export function signalsSummary(result: SignalsResult): string {
  let line = "signals:";
  let notEvaluated = 0;
  for (const kind of result.kinds) {
    line += ` ${kindId(kind.kind)} ${kind.signals.length}`;
    if (kind.reason != null) notEvaluated++;
  }
  return `${line}, ${notEvaluated} kinds not evaluated`;
}

export class StatusFile {
  readonly #json: Map<string, Out>;

  private constructor(json: Map<string, Out>) {
    this.#json = json;
  }

  /** The current status, or an empty one when the file is missing or unreadable. */
  static read(outputDir: string): StatusFile {
    try {
      const bytes = Deno.readFileSync(join(outputDir, FILE));
      const root = parseObject(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes));
      return new StatusFile(toOut(root) as Map<string, Out>);
    } catch {
      // a missing or a broken status file is replaced
      return new StatusFile(new Map());
    }
  }

  #common(checkedAt: string, provider: ProviderState): void {
    this.#json.set("lastCheckedAt", checkedAt);
    this.#json.set("providerData", id(provider));
    if (provider === "UNCONFIRMED") this.#json.set("warning", unconfirmedWarning());
    else this.#json.delete("warning");
  }

  checked(at: string, provider: ProviderState): void {
    this.#common(at, provider);
    this.#json.set("result", "skipped");
    this.#json.delete("error");
  }

  written(
    startedAt: string,
    generatedAt: string,
    provider: ProviderState,
    pendingLookups: number,
    nextAttempt: string | null,
  ): void {
    this.#common(startedAt, provider);
    this.#json.set("result", "written");
    this.#json.set("generatedAt", generatedAt);
    this.#json.set("lastSuccessAt", generatedAt);
    this.#json.set("pendingLookups", pendingLookups);
    if (nextAttempt != null) this.#json.set("nextAttemptAt", nextAttempt);
    else this.#json.delete("nextAttemptAt");
    this.#json.delete("error");
  }

  budget(usage: Usage): void {
    const budget = new Map<string, Out>();
    budget.set("usedUnits", usage.used);
    budget.set("capacityUnits", usage.capacity);
    budget.set("window", durationText(usage.windowSeconds));
    budget.set("exhausted", exhausted(usage));
    if (usage.oldestExpiresAt != null) budget.set("nextUnitsFreeAt", usage.oldestExpiresAt);
    this.#json.set("budget", budget);
  }

  /** The state and the available periods of the performance part; no figures, names or identifiers. */
  performance(input: PerformanceStatus): void {
    const performance = new Map<string, Out>();
    performance.set("state", id(input.state));
    if (input.failure != null) performance.set("reason", input.failure);
    performance.set(
      "periods",
      input.periods.filter((period) => period.available).map((period) => periodId(period.kind)),
    );
    performance.set("tradeWarnings", input.tradeWarnings);
    this.#json.set("performance", performance);
  }

  /**
   * The benchmark state, the reason when it is not usable and the oldest and newest price day (change comparison-start,
   * D6); never the ISIN.
   */
  benchmark(state: BenchmarkState, firstPriceDate: string | null, lastPriceDate: string | null): void {
    this.#json.set("benchmark", prices(state, firstPriceDate, lastPriceDate));
  }

  /** Gold like the benchmark: state, reason, oldest and newest price day, never the ISIN (change lead-chart-and-gold). */
  gold(state: BenchmarkState, firstPriceDate: string | null, lastPriceDate: string | null): void {
    this.#json.set("gold", prices(state, firstPriceDate, lastPriceDate));
  }

  /**
   * The state and, per signal kind, whether it was evaluated, the reason when not and the number of signals that fired;
   * no names, identifiers, amounts or returns. A skipped run does not call this, so the last values stay.
   */
  signals(result: SignalsResult): void {
    const kinds = new Map<string, Out>();
    for (const kind of result.kinds) {
      const entry = new Map<string, Out>();
      entry.set("evaluated", kind.reason == null);
      if (kind.reason != null) entry.set("reason", id(kind.reason));
      entry.set("count", kind.signals.length);
      kinds.set(kindId(kind.kind), entry);
    }
    this.#json.set("signals", new Map<string, Out>([["state", "ok"], ["kinds", kinds]]));
  }

  failed(at: string, message: string, provider: ProviderState): void {
    this.#common(at, provider);
    this.#json.set("result", "failed");
    this.#json.set("error", message);
    this.#json.set("lastFailureAt", at);
  }

  /** A member as text, null where it is not there; a TypeError where it is no value (Java: IllegalStateException). */
  get(name: string): string | null {
    if (!this.#json.has(name)) return null;
    const value = this.#json.get(name)!;
    if (value === null || typeof value === "object" && !("text" in value)) throw new TypeError("not a primitive");
    return typeof value === "object" ? value.text : String(value);
  }

  /** An IoError where the file cannot be written. */
  write(outputDir: string): void {
    AtomicFiles.write(join(outputDir, FILE), new TextEncoder().encode(prettyPrint(this.#json)));
  }
}
