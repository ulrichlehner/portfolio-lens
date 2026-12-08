// A stand-in for io.portfoliolens.core.CompositionRequestBudget (ported in part 4b) for tests of the clients that use it:
// it admits units up to its capacity and remembers what the client recorded. Its rules (window, pauses after a rate
// limit, suspension after an authentication failure) belong to the budget's own tests.
import type { CompositionResult, ProviderAccount } from "../../src/core/composition.ts";
import type { RequestBudget } from "../../src/core/enrichment_ports.ts";

export class FakeBudget implements RequestBudget {
  used = 0;
  readonly recorded: CompositionResult[] = [];

  constructor(readonly capacity: number) {}

  acquirePermit(_account: ProviderAccount, units: number): boolean {
    if (this.used + units > this.capacity) return false;
    this.used += units;
    return true;
  }

  record(_account: ProviderAccount, result: CompositionResult): void {
    this.recorded.push(result);
  }
}
