// Assertions on decimals: equal by value, like BigDecimal.compareTo, with the values in the message.
import { AssertionError } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";

export function assertDec(actual: Dec | null | undefined, expected: string | number, message = ""): void {
  if (actual == null || !actual.eq(new Dec(expected))) {
    throw new AssertionError(
      `expected ${expected}, found ${actual?.toString() ?? actual}${message ? `: ${message}` : ""}`,
    );
  }
}
