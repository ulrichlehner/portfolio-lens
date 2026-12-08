// LookThroughGrouping has no Java test class of its own; the groups of every grouping are covered here.
import { assertEquals } from "@std/assert";
import type { CompanyAttributes } from "../../src/core/company_attributes.ts";
import { identifier } from "../../src/core/instrument_evidence.ts";
import { member } from "../../src/core/revenue_split.ts";
import { groupingLabel, GROUPINGS, LookThroughGrouping, usesAttributes } from "../../src/page/look_through_grouping.ts";

const attribute = <T>(value: T) => ({ value, source: "PROVIDER" as const, retrievedAt: "2026-01-16T12:00:00Z" });
const attributes: CompanyAttributes = {
  identity: identifier("synthetic:company", "CO-A"),
  country: attribute("DE"),
  currency: attribute("EUR"),
  sector: attribute("Financials"),
  industry: attribute("Banks"),
  marketCapMillions: null,
};
const none: CompanyAttributes = {
  ...attributes,
  country: null,
  currency: null,
  sector: null,
  industry: null,
};

Deno.test("LookThroughGrouping: seven groupings, each with a label, all but the company one use attributes", () => {
  assertEquals(GROUPINGS.length, 7);
  assertEquals(new Set(GROUPINGS.map(groupingLabel)).size, 7);
  assertEquals(GROUPINGS.filter(usesAttributes).length, 6);
});

Deno.test("LookThroughGrouping.groupOf: the group of a company by attribute", () => {
  const grouping = new LookThroughGrouping();

  assertEquals(grouping.groupOf("COMPANY", attributes), null);
  assertEquals(grouping.groupOf("COUNTRY", attributes), { code: "DE", label: "Germany" });
  assertEquals(grouping.groupOf("REGION", attributes), { code: "europe", label: "Europe" });
  assertEquals(grouping.groupOf("SECTOR", attributes), { code: "40", label: "Financials" });
  assertEquals(grouping.groupOf("INDUSTRY", attributes), { code: "banks", label: "Banks" });
  assertEquals(grouping.groupOf("CURRENCY", attributes), { code: "EUR", label: "EUR" });
  assertEquals(grouping.groupOf("REVENUE_REGION", attributes), null);
  for (const kind of GROUPINGS) assertEquals(grouping.groupOf(kind, none), null);
  assertEquals(grouping.groupOf("REGION", { ...none, country: attribute("ZZ") }), null);
});

Deno.test("LookThroughGrouping.revenueGroup: countries, regions and the remainder", () => {
  const grouping = new LookThroughGrouping();

  assertEquals(grouping.revenueGroup(member("COUNTRY", "US")), { code: "US", label: "United States" });
  assertEquals(grouping.revenueGroup(member("REGION", "R10")).label, "Europe");
  for (const code of ["EMEA", "APAC", "LATAM", "GREATER_CHINA"]) {
    assertEquals(grouping.revenueGroup(member("REGION", code)).code, `region:${code}`);
  }
  assertEquals(grouping.revenueGroup(member("REGION", "R99")).label, "R99");
  assertEquals(grouping.revenueGroup(member("OTHER", "other")).code, "other:other");
});
