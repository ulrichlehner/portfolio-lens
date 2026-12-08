// The log of the job at the level FINE that the Java code writes with java.util.logging: a record is handed to the
// handlers only where the level of the logger allows it. The command (part 5c) installs the handler that writes a line to
// the error output; a test installs one that keeps the messages.

export type LogLevel = "INFO" | "FINE";

export class Logger {
  level: LogLevel = "INFO";
  readonly #handlers: ((message: string) => void)[] = [];

  addHandler(handler: (message: string) => void): void {
    this.#handlers.push(handler);
  }

  removeHandler(handler: (message: string) => void): void {
    const index = this.#handlers.indexOf(handler);
    if (index >= 0) this.#handlers.splice(index, 1);
  }

  /** Logger.isLoggable(Level.FINE). */
  isFine(): boolean {
    return this.level === "FINE";
  }

  /** Logger.warning: the message always goes to the handlers. */
  warning(message: string): void {
    for (const handler of this.#handlers) handler(message);
  }

  /** Logger.fine: the message goes to the handlers where the level is FINE. */
  fine(message: string): void {
    if (this.isFine()) { for (const handler of this.#handlers) handler(message); }
  }
}

/** The logger of the job's classes that write at FINE. */
export const logger = new Logger();
