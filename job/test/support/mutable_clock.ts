// Port of CompositionRequestBudgetTest.MutableClock: a clock that a test moves. `clock` is the function to give to the
// code under test. Java's Instant has nanoseconds; this clock stops at milliseconds, like the job's Clock.
import type { Clock } from "../../src/core/dates.ts";
import { instantText } from "../../src/core/dates.ts";

export class MutableClock {
  #millis: number;

  constructor(start = "2026-01-01T12:00:00Z") {
    this.#millis = Date.parse(start);
  }

  readonly clock: Clock = () => new Date(this.#millis);

  advanceSeconds(seconds: number): void {
    this.#millis += seconds * 1000;
  }

  advanceMillis(millis: number): void {
    this.#millis += millis;
  }

  set(instant: string): void {
    this.#millis = Date.parse(instant);
  }

  /** The current instant as Instant.toString writes it. */
  instant(): string {
    return instantText(new Date(this.#millis));
  }

  /** The instant, moved by the seconds. */
  plusSeconds(seconds: number): string {
    return instantText(new Date(this.#millis + seconds * 1000));
  }
}

export const HOUR = 3600;
export const DAY = 24 * HOUR;
