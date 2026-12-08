// Port of io.portfoliolens.job.CountingHttpGet: counts the provider and register requests of a run by type and outcome
// for the log. At FINE it also logs one line per request with type, outcome, HTTP status and the ISIN it asked for; it
// never logs URLs, other query values or headers.
//
// Java's `HttpGet` is a function here, so the counter is a class with a `get` function. The FINE log goes to a `Logger`
// (java.util.logging in Java); a failure is named by its Java class for the line of the log (`IOException` for an IoError).
import type { HttpGet, HttpResponse } from "../http/http_get.ts";
import { IoError } from "../http/io_error.ts";
import { type Logger, logger as defaultLogger } from "./logger.ts";

export type Type = "COMPOSITION" | "PROFILE" | "SEARCH" | "REVENUE" | "REGISTER" | "OTHER";
export type Outcome = "FOUND" | "NOT_FOUND" | "FAILED";

/** The types in the order of the Java enum: the order of the summary. */
const TYPES: readonly Type[] = ["COMPOSITION", "PROFILE", "SEARCH", "REVENUE", "REGISTER", "OTHER"];
const LABELS: Readonly<Record<Type, string>> = {
  COMPOSITION: "fund composition",
  PROFILE: "company profile",
  SEARCH: "classification search",
  REVENUE: "revenue split",
  REGISTER: "GLEIF register",
  OTHER: "other",
};
const OUTCOMES: readonly Outcome[] = ["FOUND", "NOT_FOUND", "FAILED"];
const ISIN = /[A-Z]{2}[A-Z0-9]{9}[0-9]/;

/** The path as `URI.getPath` gives it: with the escapes resolved. */
function decodedPath(url: URL): string {
  try {
    return decodeURIComponent(url.pathname);
  } catch {
    return url.pathname;
  }
}

export function type(url: URL): Type {
  const path = decodedPath(url);
  const host = url.hostname;
  if (host === "gleif.org" || host.endsWith(".gleif.org")) return "REGISTER";
  if (path.includes("/etf/holdings/")) return "COMPOSITION";
  if (path.includes("/equity/profile/")) return "PROFILE";
  if (path.includes("/equity/search") || path.includes("/bonds/list")) return "SEARCH";
  if (path.includes("/equity/regions/")) return "REVENUE";
  return "OTHER";
}

/** An answer that carries no data counts as not found, even with status 200. */
export function outcome(response: HttpResponse): Outcome {
  const status = response.status;
  if (status === 204 || status === 404) return "NOT_FOUND";
  if (status !== 200) return "FAILED";
  const body = response.body.replaceAll(" ", "");
  if (body === "" || body === "[]" || body.includes('"count":0,') || body.includes('"total":0')) return "NOT_FOUND";
  return "FOUND";
}

/** The ISIN a request names, or "-"; nothing else of the URL. */
export function isin(url: URL): string {
  return ISIN.exec(`${url.pathname}?${url.search.substring(1)}`)?.[0] ?? "-";
}

/** What `getClass().getSimpleName()` of a failure says in the log. */
function className(e: unknown): string {
  if (e instanceof IoError) return "IOException";
  return e instanceof Error ? e.name : "Error";
}

export class CountingHttpGet {
  readonly #delegate: HttpGet;
  readonly #logger: Logger;
  #count = 0;
  readonly #counts = new Map<Type, number[]>();

  constructor(delegate: HttpGet, logger: Logger = defaultLogger) {
    this.#delegate = delegate;
    this.#logger = logger;
  }

  readonly get: HttpGet = async (url, headers) => {
    this.#count++;
    const kind = type(url);
    try {
      const response = await this.#delegate(url, headers);
      const result = outcome(response);
      this.#add(kind, result);
      if (this.#logger.isFine()) {
        this.#logger.fine(
          `request ${LABELS[kind]} ${isin(url)}: ${
            result.toLowerCase().replaceAll("_", " ")
          } (HTTP ${response.status})`,
        );
      }
      return response;
    } catch (e) {
      this.#add(kind, "FAILED");
      if (this.#logger.isFine()) this.#logger.fine(`request ${LABELS[kind]} ${isin(url)}: failed (${className(e)})`);
      throw e;
    }
  };

  #add(kind: Type, result: Outcome): void {
    const values = this.#counts.get(kind) ?? [0, 0, 0];
    values[OUTCOMES.indexOf(result)]++;
    this.#counts.set(kind, values);
  }

  count(): number {
    return this.#count;
  }

  /** One line, for example "company profile 120 (found 110, not found 8, failed 2)". */
  summary(): string {
    if (this.#counts.size === 0) return "no provider or register requests";
    const parts = TYPES.filter((kind) => this.#counts.has(kind)).map((kind) => {
      const [found, notFound, failed] = this.#counts.get(kind)!;
      return `${LABELS[kind]} ${found + notFound + failed} (found ${found}, not found ${notFound}, failed ${failed})`;
    });
    return `requests: ${parts.join("; ")}`;
  }
}
