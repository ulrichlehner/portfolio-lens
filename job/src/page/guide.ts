// Port of io.portfoliolens.page.Guide: the page guide (change add-page-guide): the Guide button and its menu, the welcome
// card, the concepts, the "How to read" notes and the tour steps. The content is written here, so it is readable without
// scripts and testable; `guide_script.ts` only shows, moves and remembers it. The tour finds its elements by `#id` or by
// `[data-guide="..."]`, never by layout classes, so a test can check that every step has its element. `Guide.MARKS` and
// `Guide.markTerms` live in `guide_marks.ts`, which the page sections use without a cycle.
import type { Out } from "../job/gson.ts";
import { type Mark, MARKS, markTerms } from "./guide_marks.ts";
import * as GuideTexts from "./guide_texts.ts";
import { escape as e } from "./html.ts";
import type { Model } from "./look_through_view_presenter.ts";
import { format } from "./message_format.ts";

export { type Mark, MARKS, markTerms };

/** A concept: its id (the anchor `concept-<id>`), its name and its explanation. */
export interface Concept {
  readonly id: string;
  readonly name: string;
  readonly text: string;
}

/** A what's new entry: its id, the date it was added, its view (empty: the view stays), element, title and text. */
export interface News {
  readonly id: string;
  readonly added: string;
  readonly view: string;
  readonly target: string;
  readonly title: string;
  readonly text: string;
}

/** A tour step: its view (empty: the view stays), the selector of its element, its title and its text. */
export interface Step {
  readonly view: string;
  readonly target: string;
  readonly title: string;
  readonly text: string;
}

/** A date text that is a valid ISO date (`LocalDate.parse`). */
function parseDate(text: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text + "T00:00:00Z"))) {
    throw new RangeError("Text '" + text + "' could not be parsed");
  }
  return text;
}

export const NEWS: readonly News[] = GuideTexts.WhatsNew.map((n) => ({
  id: n[0],
  added: parseDate(n[1]),
  view: n[2],
  target: n[3],
  title: n[4],
  text: n[5],
}));

export const CONCEPTS: readonly Concept[] = GuideTexts.Concepts.map((c) => ({ id: c[0], name: c[1], text: c[2] }));

export const STEPS: readonly Step[] = GuideTexts.Steps.map((s) => ({
  view: s[0],
  target: s[1],
  title: s[2],
  text: s[3],
}));

/** The concept of an id; throws for an unknown id. */
export function concept(id: string): Concept {
  const found = CONCEPTS.find((c) => c.id === id);
  if (found == null) throw new Error("No such concept: " + id);
  return found;
}

const item = (action: string, label: string, hidden: boolean): string =>
  `<button type="button" role="menuitem" data-guide-action="${action}"${hidden ? " hidden" : ""}>${e(label)}</button>`;

/** The Guide button with its menu, in the top bar. It needs the script. */
export function button(): string {
  return '<div class="guide needs-js"><button type="button" id="guide-btn" class="guide-btn"' +
    ' aria-haspopup="true" aria-expanded="false" aria-controls="guide-menu">' +
    `<span aria-hidden="true">?</span> ${e(GuideTexts.Button)}</button>` +
    `<div id="guide-menu" class="guide-menu" role="menu" aria-label="${e(GuideTexts.MenuLabel)}" hidden>` +
    item("news", GuideTexts.MenuWhatsNew, true) + item("tour", GuideTexts.MenuTour, false) +
    item("resume", "", true) + item("restart", GuideTexts.MenuRestart, true) +
    item("concepts", GuideTexts.MenuConcepts, false) + item("howto", GuideTexts.MenuHowTo, false) +
    "</div></div>";
}

/** The welcome card on the Overview, hidden until the script finds that the welcome was never answered. */
export function welcome(): string {
  return '<div id="guide-welcome" class="guide-welcome needs-js" role="region" aria-labelledby="guide-welcome-title"' +
    ` hidden><div><p id="guide-welcome-title" class="guide-welcome-title">${e(GuideTexts.WelcomeTitle)}` +
    `</p><p>${e(GuideTexts.WelcomeText)}</p></div><div class="guide-actions">` +
    `<button type="button" class="guide-primary" data-guide-action="start">${e(GuideTexts.WelcomeStart)}` +
    `</button><button type="button" data-guide-action="later">${e(GuideTexts.WelcomeLater)}` +
    "</button></div></div>";
}

/** The list of concepts below the views. Without scripts it is read in place; with them it feeds the panel. */
export function concepts(): string {
  let out = `<section id="concepts" class="concepts"><h2>${e(GuideTexts.ConceptsHeading)}</h2><p>${
    e(GuideTexts.ConceptsIntro)
  }</p><dl>`;
  for (const c of CONCEPTS) {
    out += `<div id="concept-${c.id}"><dt>${e(c.name)}</dt><dd>${e(c.text)}</dd></div>`;
  }
  return out + "</dl></section>\n";
}

/** A "How to read" note: the general text and, when the page has it, an example with the user's numbers. */
export function howTo(view: string, text: string, example: string | null): string {
  return `<details class="howto" data-howto="${view}"><summary>${e(GuideTexts.HowToSummary)}</summary><p>${e(text)}${
    example == null ? "" : ` <span class="howto-example">${e(GuideTexts.Example)}${e(example)}</span>`
  }</p></details>`;
}

/** Puts a note right after the first heading of a view section. */
export function afterHeading(section: string, note: string): string {
  let end = section.indexOf("</h2>");
  if (end < 0) return section;
  end += "</h2>".length;
  return section.substring(0, end) + note + section.substring(end);
}

/** "a", "a and b", "a, b and c". */
export function join(parts: readonly string[]): string {
  if (parts.length === 1) return parts[0];
  return parts.slice(0, parts.length - 1).join(", ") + " and " + parts[parts.length - 1];
}

/** The "How to read" example of the Breakdown view: the largest company, its share and where it comes from. */
export function exposureExample(company: Model): string | null {
  for (const row of company.rows) {
    if (row.kind === "COMPANY" && row.shareText != null) {
      const sources: string[] = [];
      for (const contribution of row.contributions) {
        const label = contribution.direct ? GuideTexts.HowToExposureDirect : contribution.label;
        if (!sources.includes(label)) sources.push(label);
        if (sources.length === 3) break;
      }
      if (sources.length === 0) return null;
      return format(GuideTexts.HowToExposureExample, row.label, row.shareText, join(sources));
    }
  }
  return null;
}

const object = (members: readonly (readonly [string, Out])[]): Map<string, Out> => new Map(members);

/** The tour steps for the embedded data. */
export function stepsJson(): Out[] {
  return STEPS.map((s) => object([["view", s.view], ["target", s.target], ["title", s.title], ["text", s.text]]));
}

/** The what's new entries for the embedded data; the script picks the ones the user has not seen. */
export function newsJson(): Out[] {
  return NEWS.map((n) =>
    object([
      ["id", n.id],
      ["added", n.added],
      ["view", n.view],
      ["target", n.target],
      ["title", n.title],
      ["text", n.text],
    ])
  );
}

/** The labels the script shows. */
export function labelsJson(): Map<string, Out> {
  return object([
    ["back", GuideTexts.Back],
    ["next", GuideTexts.Next],
    ["done", GuideTexts.Done],
    ["close", GuideTexts.Close],
    ["stepOf", GuideTexts.StepOf],
    ["resume", GuideTexts.MenuResume],
    ["concepts", GuideTexts.ConceptsHeading],
    ["whatsNew", GuideTexts.MenuWhatsNew],
    ["newCount", GuideTexts.WhatsNewCount],
    ["show", GuideTexts.WhatsNewShow],
    ["all", GuideTexts.WhatsNewAll],
    ["newMark", GuideTexts.NewMark],
    ["newMarkLabel", GuideTexts.NewMarkLabel],
  ]);
}
