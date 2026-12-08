// Port of io.portfoliolens.page.Views: the views of the page in their order. One list serves the server (sections and
// top bar tabs) and the script (the valid values of `view` in the page address), so they cannot drift apart.
import * as Texts from "./texts.ts";

/** A view: the id of its section, which is also its address value, and its heading. */
export interface View {
  readonly id: string;
  readonly heading: string;
}

// The ids of the four sections (`OverviewSection.ID` and so on in Java); the sections reuse them when they are ported.
export const OVERVIEW_ID = "overview";
export const PERFORMANCE_ID = "performance";
export const STRATEGY_ID = "strategy";
export const REVIEW_ID = "review";

export const EXPOSURE = "exposure";
export const FUNDS = "funds";
export const QUALITY = "quality";

export const ALL: readonly View[] = [
  { id: OVERVIEW_ID, heading: Texts.OverviewHeading },
  { id: PERFORMANCE_ID, heading: Texts.PerformanceHeading },
  { id: STRATEGY_ID, heading: Texts.StrategyHeading },
  { id: REVIEW_ID, heading: Texts.ReviewHeading },
  { id: EXPOSURE, heading: "Breakdown" },
  { id: FUNDS, heading: "Funds" },
  { id: QUALITY, heading: "Data quality" },
];

/** The view ids as a JavaScript array literal. */
export function idsJs(): string {
  return "[" + ALL.map((v) => `'${v.id}'`).join(",") + "]";
}

/** The heading of a view; throws for an unknown id. */
export function heading(id: string): string {
  const view = ALL.find((v) => v.id === id);
  if (view == null) throw new Error("No such view: " + id);
  return view.heading;
}
