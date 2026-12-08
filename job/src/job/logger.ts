// The log of the job, as java.util.logging writes it: a record is handed to the handlers only where the level of the
// logger allows it. The command (`main.ts`) installs the handler that writes a line to the error output; a test installs
// one that keeps the messages. A handler gets the message and the level name, which the Java tests prefix to the message.

/** The levels of java.util.logging.Level, by their names. */
export const LEVELS = {
  ALL: -2147483648,
  FINEST: 300,
  FINER: 400,
  FINE: 500,
  CONFIG: 700,
  INFO: 800,
  WARNING: 900,
  SEVERE: 1000,
  OFF: 2147483647,
} as const;

export type LogLevel = keyof typeof LEVELS;

/** Level.parse: a level name, or an integer; anything else is an IllegalArgumentException (a RangeError here). */
export function parseLevel(name: string): LogLevel {
  const trimmed = name.trim();
  if (Object.hasOwn(LEVELS, trimmed)) return trimmed as LogLevel;
  if (/^[+-]?\d+$/.test(trimmed)) {
    const value = Number(trimmed);
    const named = (Object.keys(LEVELS) as LogLevel[]).find((key) => LEVELS[key] === value);
    // a level of another number has no name here: it counts as the next named level above it
    if (named != null) return named;
    return (Object.keys(LEVELS) as LogLevel[]).find((key) => LEVELS[key] >= value) ?? "OFF";
  }
  throw new RangeError("Bad level");
}

export type Handler = (message: string, level: LogLevel) => void;

export class Logger {
  level: LogLevel = "INFO";
  readonly #handlers: Handler[] = [];

  addHandler(handler: Handler): void {
    this.#handlers.push(handler);
  }

  removeHandler(handler: Handler): void {
    const index = this.#handlers.indexOf(handler);
    if (index >= 0) this.#handlers.splice(index, 1);
  }

  /** Logger.isLoggable(level). */
  isLoggable(level: LogLevel): boolean {
    return LEVELS[level] >= LEVELS[this.level] && this.level !== "OFF";
  }

  /** Logger.isLoggable(Level.FINE). */
  isFine(): boolean {
    return this.isLoggable("FINE");
  }

  log(level: LogLevel, message: string): void {
    if (!this.isLoggable(level)) return;
    for (const handler of [...this.#handlers]) handler(message, level);
  }

  /** Logger.severe. */
  severe(message: string): void {
    this.log("SEVERE", message);
  }

  /** Logger.warning: the message goes to the handlers unless the level is above WARNING. */
  warning(message: string): void {
    this.log("WARNING", message);
  }

  /** Logger.info. */
  info(message: string): void {
    this.log("INFO", message);
  }

  /** Logger.fine: the message goes to the handlers where the level is FINE or lower. */
  fine(message: string): void {
    this.log("FINE", message);
  }
}

/** The logger of the job: `io.portfoliolens` and everything below it. */
export const logger = new Logger();
