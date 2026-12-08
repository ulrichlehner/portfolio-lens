// Port of io.portfoliolens.page.LookThroughGrouping: the ways to group the companies of the Breakdown and the
// classifications behind them: Lens's own region table, the GICS sectors and English country names (see
// classifications.ts).
import type { CompanyAttributes } from "../core/company_attributes.ts";
import { APAC, EMEA, GREATER_CHINA, LATAM, type Member, memberKey } from "../core/revenue_split.ts";
import * as Classifications from "./classifications.ts";
import * as Texts from "./texts.ts";

/** Attribute that the Breakdown groups its companies by. */
export type Grouping = "COMPANY" | "COUNTRY" | "REGION" | "SECTOR" | "INDUSTRY" | "CURRENCY" | "REVENUE_REGION";

/** The groupings in the order of the Java enum. */
export const GROUPINGS: readonly Grouping[] = [
  "COMPANY",
  "COUNTRY",
  "REGION",
  "SECTOR",
  "INDUSTRY",
  "CURRENCY",
  "REVENUE_REGION",
];

export function groupingLabel(grouping: Grouping): string {
  switch (grouping) {
    case "COMPANY":
      return Texts.LookThroughGroupingCompany;
    case "COUNTRY":
      return Texts.LookThroughGroupingCountry;
    case "REGION":
      return Texts.LookThroughGroupingRegion;
    case "SECTOR":
      return Texts.LookThroughGroupingSector;
    case "INDUSTRY":
      return Texts.LookThroughGroupingIndustry;
    case "CURRENCY":
      return Texts.LookThroughGroupingCurrency;
    case "REVENUE_REGION":
      return Texts.LookThroughGroupingRevenueRegion;
  }
}

/** One group of a grouping: a stable code for the row key and the label to display. */
export interface Group {
  readonly code: string;
  readonly label: string;
}

/** Provider sector names that differ from the GICS names, in lower case. */
const SECTOR_ALIASES: ReadonlyMap<string, string> = new Map([
  ["technology", "45"],
  ["healthcare", "35"],
  ["financial services", "40"],
  ["financials", "40"],
  ["consumer cyclical", "25"],
  ["consumer defensive", "30"],
  ["basic materials", "15"],
]);

const SECTORS_BY_NAME = Classifications.sectorsByName();

/** Whether the grouping needs the company attributes. */
export const usesAttributes = (grouping: Grouping) => grouping !== "COMPANY";

/** Java's `String.trim`: removes the characters up to U+0020 from both ends. */
// deno-lint-ignore no-control-regex
const trim = (text: string) => text.replace(/^[\u0000- ]+|[\u0000- ]+$/g, "");

export class LookThroughGrouping {
  /** The group of a company with the given attributes, or null when the attribute is unknown or has no entry in the classification. */
  groupOf(grouping: Grouping, attributes: CompanyAttributes): Group | null {
    switch (grouping) {
      case "COMPANY":
        return null;
      case "COUNTRY":
        return attributes.country == null ? null : this.country(attributes.country.value);
      case "REGION": {
        const region = attributes.country == null ? null : Classifications.region(attributes.country.value);
        return region == null ? null : { code: region.code, label: region.name };
      }
      case "SECTOR":
        return attributes.sector == null ? null : this.sector(attributes.sector.value);
      case "INDUSTRY": {
        const name = attributes.industry?.value;
        return name == null ? null : { code: name.toLowerCase(), label: name };
      }
      case "CURRENCY": {
        const code = attributes.currency?.value;
        return code == null ? null : { code, label: code };
      }
      // split over several groups, see revenueGroup
      case "REVENUE_REGION":
        return null;
    }
  }

  /** The country with its English name. */
  country(code: string): Group {
    return { code, label: Classifications.countryName(code) };
  }

  /** The group of a revenue member: a country, a region, one of the revenue-only regions, or the remainder. */
  revenueGroup(member: Member): Group {
    const code = member.code;
    switch (member.kind) {
      case "COUNTRY":
        return this.country(code);
      case "REGION": {
        let label: string;
        switch (code) {
          case EMEA:
            label = Texts.LookThroughRegionEmea;
            break;
          case APAC:
            label = Texts.LookThroughRegionApac;
            break;
          case LATAM:
            label = Texts.LookThroughRegionLatam;
            break;
          case GREATER_CHINA:
            label = Texts.LookThroughRegionGreaterChina;
            break;
          default:
            label = Classifications.revenueRegionName(code) ?? code;
        }
        return { code: memberKey(member), label };
      }
      case "OTHER":
        return { code: memberKey(member), label: Texts.LookThroughRegionOther };
    }
  }

  /** The GICS sector when the provider name equals its English name (or a known alias); otherwise the name as delivered. */
  sector(name: string): Group {
    const normalized = trim(name).toLowerCase();
    let sector = SECTORS_BY_NAME.get(normalized) ?? null;
    if (sector == null) {
      const code = SECTOR_ALIASES.get(normalized);
      if (code != null) sector = Classifications.SECTORS.find((s) => s.code === code) ?? null;
    }
    return sector != null
      ? { code: sector.code, label: sector.name }
      : { code: "name:" + normalized, label: trim(name) };
  }
}
