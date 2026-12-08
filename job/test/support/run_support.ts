// What the whole-run tests share (the Java tests repeat it in each class): the environment of a run with a fixed clock,
// the settings of a map, and a capture of the job's log, with the level of each line or without it.
import { instantText } from "../../src/core/dates.ts";
import type { HttpGet } from "../../src/http/http_get.ts";
import { type Environment, LensRun } from "../../src/job/lens_run.ts";
import { load, type Settings } from "../../src/job/lens_config.ts";
import { logger } from "../../src/job/logger.ts";

/** `new LensRun.Environment(http, Clock.fixed(now, zone), () -> {})`; `now` is Instant text. */
export function environment(http: HttpGet, now: string, zone = "Z"): Environment {
  return { http, clock: () => new Date(now), zone, registerPause: () => Promise.resolve() };
}

/** `LensConfig.load(env, Optional.empty(), temp, true).settings().orElseThrow()`. */
export function settingsOf(env: ReadonlyMap<string, string> | Record<string, string>, home: string): Settings {
  const map = env instanceof Map ? env : new Map(Object.entries(env));
  const loaded = load(map, null, home, true);
  if (loaded.settings == null) throw new Error("configuration: " + loaded.errors.join(", "));
  return loaded.settings;
}

/** One run: `new LensRun(settings, environment(...)).run()`. */
export function lensRun(
  env: Record<string, string>,
  home: string,
  http: HttpGet,
  now: string,
  zone = "Z",
) {
  return new LensRun(settingsOf(env, home), environment(http, now, zone)).run();
}

/** Keeps what the job logs; `withLevel` prefixes each message with its level, as the Java handlers of the tests do. */
export class LogCapture implements Disposable {
  readonly #lines: string[] = [];
  readonly #handler: (message: string, level: string) => void;

  constructor(withLevel = false) {
    this.#handler = (message, level) => this.#lines.push(withLevel ? `${level} ${message}` : message);
    logger.addHandler(this.#handler);
    logger.level = "INFO";
  }

  lines(): string[] {
    return [...this.#lines];
  }

  clear(): void {
    this.#lines.length = 0;
  }

  [Symbol.dispose](): void {
    logger.removeHandler(this.#handler);
    logger.level = "INFO";
  }
}

/** The instant of a `Instant.parse(text)` plus the minutes, as text. */
export function plusMinutes(instant: string, minutes: number): string {
  return instantText(new Date(Date.parse(instant) + minutes * 60_000));
}

export function plusHours(instant: string, hours: number): string {
  return instantText(new Date(Date.parse(instant) + hours * 3_600_000));
}

export const readText = (path: string) => Deno.readTextFileSync(path);
