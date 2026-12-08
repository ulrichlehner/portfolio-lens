// Port of io.portfoliolens.job.LensConfig: the configuration of one run (design D5): environment variables, optionally
// a properties file named on the command line (the environment wins), and secrets either directly or from a file named
// by the `_FILE` variant. Error messages name settings, never values.
//
// The environment is a map that the caller gives (`Deno.env` is read only at the edge). Differences from the Java class,
// all in how values are represented: the URL and the paths are texts, the run timeout is in seconds, an absent value is
// null. A `Settings` hides its secrets: `JSON.stringify`, string conversion and the console show the non-secret summary.
import { BetSettings } from "../core/bet_settings.ts";
import { Dec } from "../core/decimal.ts";
import { io, isFile } from "../core/file_io.ts";
import { isValid as isIsin } from "../core/isin.ts";
import { type Limits } from "../core/risk_budget.ts";
import { isValid as isCredential } from "../provider/composition_credentials.ts";
import { javaTrim } from "../provider/provider_json.ts";
import { validateBaseUrl } from "../source/pp_client.ts";
import { parseDuration } from "./java_duration.ts";
import { parseProperties } from "./java_properties.ts";

export const PP_URL = "LENS_PP_URL";
export const PP_TOKEN = "LENS_PP_TOKEN";
export const PP_FILE = "LENS_PP_FILE";
export const REPORTING_CURRENCY = "LENS_REPORTING_CURRENCY";
export const EULERPOOL_API_KEY = "LENS_EULERPOOL_API_KEY";
export const LOCAL_STORAGE_CONFIRMED = "LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED";
export const BENCHMARK = "LENS_BENCHMARK";
/** The benchmark without `LENS_BENCHMARK`: a broad world equity ETF that reinvests its dividends. */
export const DEFAULT_BENCHMARK = "IE00BK5BQT80";
/** The value of `LENS_BENCHMARK` that turns the benchmark off. */
export const NO_BENCHMARK = "none";
export const GOLD = "LENS_GOLD";
/** Gold without `LENS_GOLD`: Xetra-Gold, physically backed, in EUR (change lead-chart-and-gold, D2). */
export const DEFAULT_GOLD = "DE000A0S9GB0";
export const REGISTER_LOOKUP = "LENS_REGISTER_LOOKUP";
export const REQUEST_BUDGET = "LENS_REQUEST_BUDGET";
export const RUN_TIMEOUT = "LENS_RUN_TIMEOUT";
export const CACHE_DIR = "LENS_CACHE_DIR";
export const OUTPUT_DIR = "LENS_OUTPUT_DIR";
/** A percentage from 0 to 100; without it the rate is inferred from the bookings (change after-tax-comparison). */
export const TAX_RATE = "LENS_TAX_RATE";
/** Optional limits of the risk budget in percent, above 0 and at most 100, without defaults (change risk-budget). */
export const LIMIT_DRAWDOWN = "LENS_LIMIT_DRAWDOWN";
export const LIMIT_TRACKING_ERROR = "LENS_LIMIT_TRACKING_ERROR";
export const LIMIT_COMPANY = "LENS_LIMIT_COMPANY";
/** The ISINs of the core instruments, comma-separated (change add-bet-scoreboard). */
export const CORE = "LENS_CORE";
/** Named bets as `name=ISIN+ISIN` entries separated by semicolons (change add-bet-scoreboard). */
export const BETS = "LENS_BETS";
export const FILE_SUFFIX = "_FILE";

/** The exact setting to add when a provider key is configured without the confirmation. */
export const CONFIRMATION_HINT = LOCAL_STORAGE_CONFIRMED + "=true";

const MAX_SECRET_BYTES = 8192;
const DEFAULT_URL = "http://127.0.0.1:5712";
const ISIN_HINT = "an ISIN is 12 characters with a valid check digit";

/**
 * The warning of a key without the confirmation. Java: `LensRun.unconfirmedWarning()`; it depends on this class only, so
 * that the status file can use it without the run (part 5c).
 */
export function unconfirmedWarning(): string {
  return "an Eulerpool API key is configured, but " + LOCAL_STORAGE_CONFIRMED +
    " is not true: no provider data is requested or used. Set " + CONFIRMATION_HINT +
    " if your Eulerpool plan allows storing its data locally.";
}

/** A problem of one setting; `toString` is `setting: message`. */
export class ConfigError {
  constructor(readonly setting: string, readonly message: string) {}

  toString(): string {
    return `${this.setting}: ${this.message}`;
  }
}

/** The values of a `Settings`; the secrets are the token and the key. */
export interface SettingsFields {
  readonly ppUrl: string;
  readonly ppToken: string | null;
  readonly ppFile: string | null;
  readonly reportingCurrency: string | null;
  readonly eulerpoolKey: string | null;
  readonly localStorageConfirmed: boolean;
  readonly registerLookup: boolean;
  readonly requestBudget: number;
  /** In seconds. */
  readonly runTimeout: number;
  readonly cacheDir: string;
  readonly outputDir: string | null;
  readonly benchmark: string | null;
  /** A fraction, null where the rate is inferred. */
  readonly taxRate: Dec | null;
  readonly gold: string | null;
  readonly limits: Limits;
  /** `Limits.toString()` of the Java record, which the fingerprint holds: the scale of a limit is part of it. */
  readonly limitsText: string;
  readonly bets: BetSettings;
}

export class Settings {
  readonly ppUrl: string;
  readonly ppFile: string | null;
  readonly reportingCurrency: string | null;
  readonly localStorageConfirmed: boolean;
  readonly registerLookup: boolean;
  readonly requestBudget: number;
  readonly runTimeout: number;
  readonly cacheDir: string;
  readonly outputDir: string | null;
  readonly benchmark: string | null;
  readonly taxRate: Dec | null;
  readonly gold: string | null;
  readonly limits: Limits;
  readonly bets: BetSettings;
  readonly #limitsText: string;
  // private fields and getters: not enumerable, so a copy or a JSON text of the settings has no secret
  readonly #ppToken: string | null;
  readonly #eulerpoolKey: string | null;

  constructor(fields: SettingsFields) {
    this.ppUrl = fields.ppUrl;
    this.#ppToken = fields.ppToken;
    this.ppFile = fields.ppFile;
    this.reportingCurrency = fields.reportingCurrency;
    this.#eulerpoolKey = fields.eulerpoolKey;
    this.localStorageConfirmed = fields.localStorageConfirmed;
    this.registerLookup = fields.registerLookup;
    this.requestBudget = fields.requestBudget;
    this.runTimeout = fields.runTimeout;
    this.cacheDir = fields.cacheDir;
    this.outputDir = fields.outputDir;
    this.benchmark = fields.benchmark;
    this.taxRate = fields.taxRate;
    this.gold = fields.gold;
    this.limits = fields.limits;
    this.#limitsText = fields.limitsText;
    this.bets = fields.bets;
  }

  get ppToken(): string | null {
    return this.#ppToken;
  }

  get eulerpoolKey(): string | null {
    return this.#eulerpoolKey;
  }

  /** A key is set but the confirmation is not: provider data is not used (design D6). */
  unconfirmedKey(): boolean {
    return this.#eulerpoolKey != null && !this.localStorageConfirmed;
  }

  /** Provider requests are allowed: key and confirmation. */
  providerEnabled(): boolean {
    return this.#eulerpoolKey != null && this.localStorageConfirmed;
  }

  /** The benchmark is the default one. */
  defaultBenchmark(): boolean {
    return this.benchmark === DEFAULT_BENCHMARK;
  }

  /** Non-secret settings that change the result, for the input fingerprint. */
  fingerprintPart(): string {
    return [
      this.ppUrl,
      this.ppFile ?? "",
      this.reportingCurrency ?? "",
      String(this.#eulerpoolKey != null),
      String(this.localStorageConfirmed),
      String(this.registerLookup),
      BigInt(this.requestBudget).toString(),
      this.benchmark ?? "",
      this.gold ?? "",
      this.#limitsText,
      this.bets.fingerprintPart(),
    ].join("|");
  }

  toString(): string {
    return `Settings[ppUrl=${this.ppUrl}, ppFile=${this.ppFile ?? ""}, key=${
      this.#eulerpoolKey != null ? "set" : "unset"
    }, localStorageConfirmed=${this.localStorageConfirmed}]`;
  }

  /** The summary, so that no JSON text of the settings has a secret. */
  toJSON(): string {
    return this.toString();
  }

  [Symbol.for("Deno.customInspect")](): string {
    return this.toString();
  }
}

export interface Result {
  readonly settings: Settings | null;
  readonly errors: readonly ConfigError[];
}

/** java.lang.Character.isWhitespace for a UTF-16 unit (what `String.isBlank` tests). */
function isJavaWhitespace(c: string): boolean {
  const code = c.charCodeAt(0);
  if (code === 0xA0 || code === 0x2007 || code === 0x202F) return false;
  return (code >= 0x1c && code <= 0x1f) || (/\s/.test(c) && code !== 0xFEFF);
}

const isBlank = (value: string) => [...value].every(isJavaWhitespace);

/** `Path.of(text)` on a Unix file system: repeated and trailing slashes are removed. */
function pathOf(text: string): string {
  if (text.includes("\0")) throw new RangeError("Nul character not allowed");
  const collapsed = text.replace(/\/+/g, "/");
  return collapsed.length > 1 && collapsed.endsWith("/") ? collapsed.slice(0, -1) : collapsed;
}

/** `base.resolve(name)` of a relative name on a Unix file system. */
function resolve(base: string, name: string): string {
  if (base === "") return name;
  return base === "/" ? "/" + name : `${base}/${name}`;
}

/** The scale and the digits of a `BigDecimal`, which a decimal does not keep. */
interface Scaled {
  readonly unscaled: bigint;
  readonly scale: number;
}

const BIG_DECIMAL = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;
const INT_MAX = 2147483647;

/** `new BigDecimal(text)`, null where that throws NumberFormatException. */
function bigDecimal(text: string): Scaled | null {
  const match = BIG_DECIMAL.exec(text);
  if (match == null) return null;
  const [, sign, integer, fraction = "", exponent = "0"] = match;
  if (integer === "" && fraction === "") return null;
  const scale = fraction.length - Number(exponent);
  if (!Number.isFinite(scale) || Math.abs(scale) > INT_MAX) return null;
  const unscaled = BigInt(integer + fraction);
  return { unscaled: sign === "-" ? -unscaled : unscaled, scale };
}

/** `BigDecimal.toString()` of a scaled decimal. */
function scaledText({ unscaled, scale }: Scaled): string {
  const digits = (unscaled < 0n ? -unscaled : unscaled).toString();
  const sign = unscaled < 0n ? "-" : "";
  if (scale === 0) return sign + digits;
  const adjusted = -scale + (digits.length - 1);
  if (scale > 0 && adjusted >= -6) {
    const padding = scale - digits.length;
    if (padding >= 0) return `${sign}0.${"0".repeat(padding)}${digits}`;
    return `${sign}${digits.substring(0, -padding)}.${digits.substring(-padding)}`;
  }
  const mantissa = digits.length > 1 ? `${digits[0]}.${digits.substring(1)}` : digits;
  return `${sign}${mantissa}${adjusted === 0 ? "" : `E${adjusted > 0 ? "+" : ""}${adjusted}`}`;
}

/** `movePointLeft(2)`: the percentage as a fraction; a negative scale becomes zero. */
function fractionOf(percent: Scaled): Scaled {
  const scale = percent.scale + 2;
  return scale < 0
    ? { unscaled: percent.unscaled * 10n ** BigInt(-scale), scale: 0 }
    : { unscaled: percent.unscaled, scale };
}

const decOf = ({ unscaled, scale }: Scaled) => new Dec(`${unscaled}E${-scale}`);

class Reader {
  readonly errors: ConfigError[];

  constructor(private readonly values: ReadonlyMap<string, string>, errors: ConfigError[]) {
    this.errors = errors;
  }

  /** A value that is not blank. */
  text(name: string): string | null {
    const value = this.values.get(name);
    return value === undefined || isBlank(value) ? null : value;
  }

  bool(name: string, fallback: boolean): boolean {
    const value = this.values.get(name);
    if (value === undefined || value === "") return fallback;
    if (value === "true") return true;
    if (value === "false") return false;
    this.errors.push(new ConfigError(name, "must be true or false"));
    return fallback;
  }

  /** A secret from `NAME` or the file named by `NAME_FILE`, never both. */
  secret(name: string): string | null {
    const direct = this.text(name);
    const file = this.text(name + FILE_SUFFIX);
    if (direct != null && file != null) {
      this.errors.push(new ConfigError(name, `is set both directly and through ${name}${FILE_SUFFIX}; set only one`));
      return null;
    }
    if (direct != null) return direct;
    if (file == null) return null;
    try {
      const path = pathOf(file);
      if (!isFile(path) || io(() => Deno.statSync(path).size) > MAX_SECRET_BYTES) {
        throw new RangeError("not a small file");
      }
      let content = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
        io(() => Deno.readFileSync(path)),
      );
      // one trailing line break, as editors and secret mounts add it
      if (content.endsWith("\r\n")) content = content.substring(0, content.length - 2);
      else if (content.endsWith("\n")) content = content.substring(0, content.length - 1);
      return content === "" ? null : content;
    } catch {
      this.errors.push(new ConfigError(name + FILE_SUFFIX, "names a file that cannot be read"));
      return null;
    }
  }

  /** A limit as a fraction: a percentage above 0 and at most 100 with a decimal point, or null when not set. */
  limit(name: string): Scaled | null {
    const value = this.text(name);
    const trimmed = value == null ? "" : javaTrim(value);
    if (trimmed === "") return null;
    const percent = bigDecimal(trimmed);
    if (percent == null || percent.unscaled <= 0n || decOf(percent).gt(100)) {
      this.errors.push(
        new ConfigError(name, "must be a percentage above 0 and at most 100 with a decimal point, such as 12.5"),
      );
      return null;
    }
    return fractionOf(percent);
  }

  /** The core and the bet groups: an error names the setting, never the value. */
  bets(): BetSettings {
    let core: Set<string> | null = null;
    const coreText = this.text(CORE);
    if (coreText != null) {
      const isins = new Set<string>();
      let valid = true;
      for (const part of javaTrim(coreText).split(",")) {
        const isin = javaTrim(part);
        if (isin === "") continue;
        if (isIsin(isin)) isins.add(isin);
        else valid = false;
      }
      if (!valid || isins.size === 0) {
        this.errors.push(new ConfigError(CORE, `must be a comma-separated list of ISINs: ${ISIN_HINT}`));
      } else core = isins;
    }
    const groups = new Map<string, Set<string>>();
    const seen = new Set<string>();
    const betsText = this.text(BETS);
    let ok = true;
    if (betsText != null) {
      for (const entry of betsText.split(";")) {
        if (isBlank(entry)) continue;
        const at = entry.indexOf("=");
        const name = at < 0 ? "" : javaTrim(entry.substring(0, at));
        const members = new Set<string>();
        if (at < 0 || name === "") ok = false;
        else {
          for (const part of entry.substring(at + 1).split("+")) {
            const isin = javaTrim(part);
            if (!isIsin(isin)) ok = false;
            else if (seen.has(isin) && !members.has(isin)) ok = false;
            else {
              seen.add(isin);
              members.add(isin);
            }
          }
        }
        if (members.size === 0) ok = false;
        else {
          const group = groups.get(name) ?? new Set<string>();
          members.forEach((isin) => group.add(isin));
          groups.set(name, group);
        }
      }
    }
    if (!ok) {
      this.errors.push(
        new ConfigError(
          BETS,
          `must be name=ISIN+ISIN entries separated by semicolons, with a name, valid ISINs (${ISIN_HINT}) and every ISIN in one group only`,
        ),
      );
      groups.clear();
    } else if (core != null && [...core].some((isin) => [...groups.values()].some((group) => group.has(isin)))) {
      this.errors.push(
        new ConfigError(BETS, `names an instrument that ${CORE} names as core: an instrument is in one or the other`),
      );
      groups.clear();
    }
    return new BetSettings(core, groups);
  }
}

/**
 * Reads the configuration. `home` is used for the default cache directory; `requireOutput` says whether the output
 * directory is required (the run command writes a page). `environment` holds the variables of the process.
 */
export function load(
  environment: ReadonlyMap<string, string>,
  configFile: string | null,
  home: string,
  requireOutput: boolean,
): Result {
  const merged = new Map<string, string>();
  const errors: ConfigError[] = [];
  if (configFile != null) {
    try {
      const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(io(() => Deno.readFileSync(configFile)));
      for (const [name, value] of parseProperties(text)) merged.set(name, value);
    } catch {
      errors.push(new ConfigError("--config", "cannot read the configuration file"));
    }
  }
  for (const [name, value] of environment) {
    if (name.startsWith("LENS_") || name === "XDG_CACHE_HOME") merged.set(name, value);
  }
  const reader = new Reader(merged, errors);
  const settings = read(reader, home, requireOutput);
  return { settings: errors.length === 0 ? settings : null, errors };
}

function read(reader: Reader, home: string, requireOutput: boolean): Settings {
  const errors = reader.errors;
  const url = reader.text(PP_URL) ?? DEFAULT_URL;
  let ppUrl = DEFAULT_URL;
  try {
    ppUrl = validateBaseUrl(javaTrim(url));
  } catch (e) {
    errors.push(new ConfigError(PP_URL, e instanceof RangeError ? e.message : "is not a valid URL"));
  }

  const token = reader.secret(PP_TOKEN);
  if (token == null && !errors.some((e) => e.setting.startsWith(PP_TOKEN))) {
    errors.push(
      new ConfigError(
        PP_TOKEN,
        `is required: create a token in Portfolio Performance (Preferences > MCP Server & REST API > Add client) and set ${PP_TOKEN} or ${PP_TOKEN}${FILE_SUFFIX}`,
      ),
    );
  } else if (token != null && !isCredential(token)) {
    errors.push(new ConfigError(PP_TOKEN, "contains characters that a token cannot contain (for example spaces)"));
  }

  let key = reader.secret(EULERPOOL_API_KEY);
  if (key != null && !isCredential(key)) {
    errors.push(
      new ConfigError(
        EULERPOOL_API_KEY,
        "is not a valid key: it contains whitespace, a line break or another character a key cannot contain",
      ),
    );
    key = null;
  }

  const confirmed = reader.bool(LOCAL_STORAGE_CONFIRMED, false);
  const register = reader.bool(REGISTER_LOOKUP, true);

  let budget = 20000;
  const budgetText = reader.text(REQUEST_BUDGET);
  if (budgetText != null) {
    const trimmed = javaTrim(budgetText);
    const value = /^[+-]?\d+$/.test(trimmed) ? BigInt(trimmed) : null;
    if (value == null || value < 0n || value > (1n << 63n) - 1n) {
      errors.push(new ConfigError(REQUEST_BUDGET, "must be a whole number of request units, 0 or more"));
    } else budget = Number(value);
  }

  let timeout = 120;
  const timeoutText = reader.text(RUN_TIMEOUT);
  if (timeoutText != null) {
    const parsed = parseDuration(javaTrim(timeoutText));
    if (parsed == null || parsed <= 0) {
      errors.push(new ConfigError(RUN_TIMEOUT, "must be a positive ISO-8601 duration such as PT2M"));
    } else timeout = parsed;
  }

  const currencyText = reader.text(REPORTING_CURRENCY);
  const currency = currencyText == null ? null : javaTrim(currencyText);
  if (currency != null && !/^[A-Z]{3}$/.test(currency)) {
    errors.push(new ConfigError(REPORTING_CURRENCY, "must be a three-letter ISO 4217 code such as EUR"));
  }

  const cacheText = reader.text(CACHE_DIR);
  const xdg = reader.text("XDG_CACHE_HOME");
  const cacheDir = cacheText != null
    ? pathOf(cacheText)
    : resolve(xdg != null ? pathOf(xdg) : resolve(pathOf(home), ".cache"), "portfolio-lens");

  // without the setting the default applies; "none" turns the benchmark off
  const yardstick = (name: string, fallback: string): string | null => {
    const text = reader.text(name);
    const value = text == null ? fallback : javaTrim(text);
    if (value.toLowerCase() === NO_BENCHMARK) return null;
    if (!isIsin(value)) {
      errors.push(new ConfigError(name, "must be an ISIN: 12 characters with a valid check digit, or none"));
      return null;
    }
    return value;
  };
  const benchmark = yardstick(BENCHMARK, DEFAULT_BENCHMARK);
  // gold the same way: a default, "none" turns it off (change lead-chart-and-gold)
  const gold = yardstick(GOLD, DEFAULT_GOLD);

  let taxRate: Dec | null = null;
  const taxText = reader.text(TAX_RATE);
  const taxTrimmed = taxText == null ? "" : javaTrim(taxText);
  if (taxTrimmed !== "") {
    const percent = bigDecimal(taxTrimmed);
    if (percent == null || percent.unscaled < 0n || decOf(percent).gt(100)) {
      errors.push(new ConfigError(TAX_RATE, "must be a percentage from 0 to 100 with a decimal point, such as 26.375"));
    } else taxRate = decOf(fractionOf(percent));
  }
  const outputText = reader.text(OUTPUT_DIR);
  const outputDir = outputText == null ? null : pathOf(outputText);
  if (requireOutput && outputDir == null) {
    errors.push(new ConfigError(OUTPUT_DIR, "is required: the directory where index.html is written"));
  }
  const ppFileText = reader.text(PP_FILE);

  // the limits and then the bets, in this order: the errors are listed in it
  const drawdown = reader.limit(LIMIT_DRAWDOWN);
  const trackingError = reader.limit(LIMIT_TRACKING_ERROR);
  const company = reader.limit(LIMIT_COMPANY);
  const optional = (value: Scaled | null) => value == null ? "Optional.empty" : `Optional[${scaledText(value)}]`;
  return new Settings({
    ppUrl,
    ppToken: token,
    ppFile: ppFileText == null ? null : javaTrim(ppFileText),
    reportingCurrency: currency,
    eulerpoolKey: key,
    localStorageConfirmed: confirmed,
    registerLookup: register,
    requestBudget: budget,
    runTimeout: timeout,
    cacheDir,
    outputDir,
    benchmark,
    taxRate,
    gold,
    limits: {
      drawdown: drawdown == null ? null : decOf(drawdown),
      trackingError: trackingError == null ? null : decOf(trackingError),
      company: company == null ? null : decOf(company),
    },
    limitsText: `Limits[drawdown=${optional(drawdown)}, trackingError=${optional(trackingError)}, company=${
      optional(company)
    }]`,
    bets: reader.bets(),
  });
}
