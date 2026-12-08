// Port of ClassificationsTest. The ISO country codes are those of core/countries.ts, generated from the JDK.
import { assert, assertEquals } from "@std/assert";
import { COUNTRIES } from "../../src/core/countries.ts";
import * as Classifications from "../../src/page/classifications.ts";
import { LookThroughGrouping } from "../../src/page/look_through_grouping.ts";

/** Territories without a region on purpose: Antarctica and uninhabited territories. */
const WITHOUT_REGION = new Set(["AQ", "BV", "HM", "IO", "TF", "GS", "CX", "CC"]);

Deno.test("ClassificationsTest.testEveryInhabitedIsoCountryHasARegion", () => {
  const missing = COUNTRIES.map(([code]) => code)
    .filter((code) => Classifications.region(code) == null && !WITHOUT_REGION.has(code)).sort();
  assertEquals(missing, []);
});

Deno.test("ClassificationsTest.testExamples", () => {
  assertEquals(Classifications.region("US"), Classifications.NORTH_AMERICA);
  assertEquals(Classifications.region("de"), Classifications.EUROPE);
  assertEquals(Classifications.region("BR"), Classifications.LATIN_AMERICA);
  assertEquals(Classifications.region("AE"), Classifications.MIDDLE_EAST);
  assertEquals(Classifications.region("ZZ"), null);
  assertEquals(Classifications.countryName("DE"), "Germany");
  assertEquals(Classifications.countryName("ZZ"), "ZZ");
  assertEquals(Classifications.revenueRegionName("R20"), "Americas");
});

Deno.test("ClassificationsTest.testElevenSectorsAndProviderAlias", () => {
  assertEquals(Classifications.SECTORS.length, 11);
  const grouping = new LookThroughGrouping();
  assertEquals(grouping.sector("Technology"), { code: "45", label: "Information Technology" });
  assertEquals(grouping.sector("health care"), { code: "35", label: "Health Care" });
  assert(grouping.sector("Invented sector").code.startsWith("name:"));
});
