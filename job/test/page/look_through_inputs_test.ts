// LookThroughInputs has no Java test of its own: the lists are copied, so that later changes do not reach them.
import { assertEquals, assertThrows } from "@std/assert";
import { lookThroughInputs } from "../../src/page/look_through_inputs.ts";
import type { FundRef } from "../../src/page/look_through_refresh_controller.ts";

Deno.test("lookThroughInputs copies its lists", () => {
  const funds: FundRef[] = [];
  const inputs = lookThroughInputs(funds, [], []);
  funds.push({} as FundRef);
  assertEquals(inputs.funds.length, 0);
  assertEquals(inputs.retained, []);
  assertEquals(inputs.classifications, []);
  assertThrows(() => (inputs.funds as FundRef[]).push({} as FundRef), TypeError);
});

Deno.test("lookThroughInputs rejects a missing list", () => {
  assertThrows(() => lookThroughInputs(null as never, [], []), TypeError);
});
