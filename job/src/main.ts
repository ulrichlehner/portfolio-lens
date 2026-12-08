// Port of io.portfoliolens.job.Main: the command line of the job, `lens run` and `lens check`. The exit statuses, the
// arguments and the messages are those of the Java command. The command is `deno task lens <command> [--config <file>]`;
// the compiled executable (a later phase) takes the same arguments.
//
// Port notes. The standard output is an `Output` that the caller gives, so that a test reads what the command prints;
// `main` gives it the real one. `configureLogging` sets the level of the job's log (`LENS_LOG_LEVEL`, a java.util.logging
// level such as FINE; without it INFO) and `installConsoleHandler` writes one line per event to the error output. The
// JDK's own loggers (TLS, HTTP client) of the Java command have no counterpart here: the level applies to Lens only.
import * as LensConfig from "./job/lens_config.ts";
import { fetchGet } from "./http/http_get.ts";
import type { HttpGet } from "./http/http_get.ts";
import * as ExitStatus from "./job/exit_status.ts";
import {
  BENCHMARK,
  DEFAULT_BENCHMARK,
  LIMIT_COMPANY,
  LIMIT_DRAWDOWN,
  LIMIT_TRACKING_ERROR,
  load,
  LOCAL_STORAGE_CONFIRMED,
  NO_BENCHMARK,
  type Settings,
  TAX_RATE,
  unconfirmedWarning,
} from "./job/lens_config.ts";
import { type Environment, Failure, LensRun } from "./job/lens_run.ts";
import { LEVELS, logger, type LogLevel, parseLevel } from "./job/logger.ts";
import { major } from "./source/pp_model.ts";
import { PpClient } from "./source/pp_client.ts";
import { PpException } from "./source/pp_exception.ts";
import { userAgent, VERSION } from "./version.ts";
import type { Dec } from "./core/decimal.ts";

const USAGE = `Usage: lens <command> [--config <file>]

  run     read Portfolio Performance, update the breakdown and write index.html
  check   validate the configuration and PP access; no provider requests, no page

Configuration comes from LENS_* environment variables, optionally from a properties
file given with --config (the environment wins). See the README for all settings.
`;

/** Where the command prints: `System.out`. */
export interface Output {
  print(text: string): void;
}

const println = (out: Output, line: string) => out.print(line + "\n");

/** Runs a command and returns the exit status; separated from {@link main} for tests. */
export async function run(
  args: readonly string[],
  environment: ReadonlyMap<string, string>,
  home: string,
  out: Output,
  dependencies: Environment,
): Promise<number> {
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h" || args[0] === "help") {
    out.print(USAGE);
    return args.length === 0 ? ExitStatus.CONFIG : ExitStatus.OK;
  }
  const command = args[0];
  let configFile: string | null = null;
  for (let i = 1; i < args.length; i++) {
    if (args[i] === "--config" && i + 1 < args.length) configFile = args[++i];
    else {
      logger.severe("unknown argument; secrets are never accepted as arguments. " + USAGE);
      return ExitStatus.CONFIG;
    }
  }
  if (command !== "run" && command !== "check") {
    logger.severe(`unknown command ${command}\n${USAGE}`);
    return ExitStatus.CONFIG;
  }

  const loaded = load(environment, configFile, home, command === "run");
  if (loaded.settings == null) {
    for (const error of loaded.errors) logger.severe(`configuration: ${error}`);
    return ExitStatus.CONFIG;
  }
  const settings = loaded.settings;
  try {
    return command === "run" ? await runCommand(settings, dependencies) : await check(settings, dependencies, out);
  } catch (e) {
    if (!(e instanceof Error)) throw e;
    logger.severe(`unexpected error: ${e.name}`);
    return ExitStatus.SOFTWARE;
  }
}

async function runCommand(settings: Settings, dependencies: Environment): Promise<number> {
  logger.info(`Portfolio Lens ${VERSION} run started`);
  try {
    const result = await new LensRun(settings, dependencies).run();
    logger.info(`run finished: ${result.toLowerCase()}`);
    return ExitStatus.OK;
  } catch (e) {
    if (!(e instanceof Failure)) throw e;
    logger.severe(e.message);
    return e.exitStatus;
  }
}

async function check(settings: Settings, dependencies: Environment, out: Output): Promise<number> {
  let status = ExitStatus.OK;
  try {
    const client = new PpClient(settings.ppUrl, settings.ppToken!, dependencies.http);
    const version = await client.version();
    println(
      out,
      `Portfolio Performance REST API: ${version.apiVersion}${
        version.applicationVersion == null ? "" : ` (PP ${version.applicationVersion})`
      }`,
    );
    if (major(version) !== 1) {
      logger.severe("this Lens version needs REST API 1.x");
      status = ExitStatus.UNAVAILABLE;
    } else {
      const dummy = new LensRun(settings, {
        http: dependencies.http,
        clock: () => new Date(),
        zone: "UTC",
        registerPause: () => Promise.resolve(),
      });
      const file = dummy.selectFile(await client.files());
      println(out, `File: ${file.id}${file.alias == null ? "" : ` (alias ${file.alias})`}`);
    }
  } catch (e) {
    if (!(e instanceof PpException)) throw e;
    logger.severe(e.message);
    status = ExitStatus.of(e);
  }
  println(out, `Eulerpool API key: ${settings.eulerpoolKey != null ? "set" : "not set"}`);
  println(out, `${LOCAL_STORAGE_CONFIRMED}: ${settings.localStorageConfirmed}`);
  println(out, `Register lookups (GLEIF): ${settings.registerLookup ? "on" : "off"}`);
  reportBenchmark(settings, out);
  reportTaxRate(settings, out);
  reportLimits(settings, out);
  if (settings.unconfirmedKey()) {
    logger.severe(unconfirmedWarning());
    if (status === ExitStatus.OK) status = ExitStatus.CONFIG;
  }
  if (status === ExitStatus.OK) println(out, "check passed");
  return status;
}

/** Where the tax rate of the comparison after taxes comes from; never the portfolio's values. */
function reportTaxRate(settings: Settings, out: Output): void {
  println(
    out,
    settings.taxRate != null
      ? `Tax rate: set with ${TAX_RATE}`
      : `Tax rate: inferred from the bookings (set ${TAX_RATE} to override)`,
  );
}

/** The limits of the risk budget that are set, with their values, and those that are not (change risk-budget). */
function reportLimits(settings: Settings, out: Output): void {
  const limits = settings.limits;
  println(
    out,
    `Risk limits: ${limit("drawdown", LIMIT_DRAWDOWN, limits.drawdown)}, ${
      limit("tracking error", LIMIT_TRACKING_ERROR, limits.trackingError)
    }, ${limit("company", LIMIT_COMPANY, limits.company)}`,
  );
}

function limit(name: string, setting: string, value: Dec | null): string {
  // movePointRight(2).stripTrailingZeros().toPlainString(): a Dec writes no trailing zeros
  return value != null ? `${name} ${value.mul(100).toFixed()}%` : `${name} not set (${setting})`;
}

/** Whether a benchmark is configured and usable; no provider request (the ISIN is validated on load). */
function reportBenchmark(settings: Settings, out: Output): void {
  if (settings.benchmark == null) {
    println(out, `Benchmark: turned off with ${BENCHMARK}=${NO_BENCHMARK}`);
    return;
  }
  println(
    out,
    settings.defaultBenchmark() ? `Benchmark: default ${DEFAULT_BENCHMARK}` : "Benchmark: configured, ISIN well-formed",
  );
  if (settings.eulerpoolKey == null || !settings.localStorageConfirmed) {
    println(
      out,
      `The benchmark needs a provider key and ${LOCAL_STORAGE_CONFIRMED}=true; without both it is not used.`,
    );
  }
}

/**
 * Sets the level of the job's log. `levelName` is a JDK logging level such as FINE; null means INFO. A name that is no
 * level is a RangeError, as `Level.parse` throws.
 */
export function configureLogging(levelName: string | null): void {
  const level: LogLevel = levelName == null ? "INFO" : parseLevel(levelName);
  logger.level = level;
}

const two = (n: number) => String(n).padStart(2, "0");

/** `DateTimeFormatter.ISO_OFFSET_DATE_TIME` in the zone of the system: `2026-07-20T10:00:00.123+02:00`. */
export function isoOffset(date: Date): string {
  const offset = -date.getTimezoneOffset();
  const zone = offset === 0
    ? "Z"
    : `${offset < 0 ? "-" : "+"}${two(Math.floor(Math.abs(offset) / 60))}:${two(Math.abs(offset) % 60)}`;
  const millis = date.getMilliseconds();
  const fraction = millis === 0 ? "" : "." + String(millis).padStart(3, "0").replace(/0+$/, "");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${
    two(date.getMinutes())
  }:${two(date.getSeconds())}${fraction}${zone}`;
}

/** One line per event: the time, the level and the message. */
export const formatLine = (date: Date, level: LogLevel, message: string) => `${isoOffset(date)} ${level} ${message}\n`;

/** Writes one line per event on standard error, without stack traces of provider payloads. */
export function installConsoleHandler(
  write: (text: string) => void = (text) => Deno.stderr.writeSync(new TextEncoder().encode(text)),
): void {
  logger.addHandler((message, level) => {
    // the handler of the Java command takes INFO and above, and the level below INFO that is configured
    if (LEVELS[level] >= Math.min(LEVELS[logger.level], LEVELS.INFO)) write(formatLine(new Date(), level, message));
  });
}

const sleep = (millis: number) => new Promise<void>((resolve) => setTimeout(resolve, millis));

/**
 * The settings of the real environment: every name the configuration knows, with its `_FILE` form, and the cache
 * location. Only these are read, so that the command runs with `--allow-env=LENS_*,HOME,USERPROFILE,XDG_CACHE_HOME`
 * and no other variable is exposed to it (the Java command reads the whole environment and uses `LENS_*` only).
 */
export function realEnvironment(): Map<string, string> {
  const names = Object.values(LensConfig).filter((v): v is string => typeof v === "string" && /^LENS_[A-Z_]+$/.test(v));
  const out = new Map<string, string>();
  for (const name of [...names, ...names.map((n) => n + LensConfig.FILE_SUFFIX), "XDG_CACHE_HOME"]) {
    const value = Deno.env.get(name);
    if (value !== undefined) out.set(name, value);
  }
  return out;
}

/** The command with the real environment; the exit status. */
export async function main(args: readonly string[]): Promise<number> {
  configureLogging(Deno.env.get("LENS_LOG_LEVEL") ?? null);
  installConsoleHandler();
  const http: HttpGet = fetchGet(userAgent());
  const home = Deno.env.get("HOME") ?? Deno.env.get("USERPROFILE") ?? "";
  const stdout = new TextEncoder();
  return await run(
    args,
    realEnvironment(),
    home,
    { print: (text) => Deno.stdout.writeSync(stdout.encode(text)) },
    {
      http,
      clock: () => new Date(),
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      registerPause: () => sleep(1100),
    },
  );
}

if (import.meta.main) Deno.exit(await main(Deno.args));
