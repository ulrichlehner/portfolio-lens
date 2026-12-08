// Port of IsinTest.
import { assertEquals } from "@std/assert";
import { isValid } from "../../src/core/isin.ts";

Deno.test("IsinTest.testPublicIsinsAreValid", () => {
  for (const isin of ["IE00B4L5Y983", "IE00BK5BQT80", "US0378331005", "DE0007164600"]) {
    assertEquals(isValid(isin), true, isin);
  }
});

Deno.test("IsinTest.testMalformedOrWrongCheckDigit", () => {
  for (const isin of ["ACWI", "IE00B4L5Y98" + "4", "ie00b4l5y983", "", null]) {
    assertEquals(isValid(isin), false, String(isin));
  }
});
