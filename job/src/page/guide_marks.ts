// The pure part of io.portfoliolens.page.Guide that the page sections use: the terms the page marks as links to their
// concept (`Guide.MARKS`) and `Guide.markTerms`, which the Overview and Performance sections apply to the periods they
// hand to the script as data. The rest of the guide (button, concepts, tour, what's new) is part 6c.
import * as Texts from "./texts.ts";

/**
 * A term to mark: the text before it, the term as written in the page, and the text after it. `all` marks the term in
 * every table (one per card); otherwise only its first place is marked.
 */
export interface Mark {
  readonly before: string;
  readonly term: string;
  readonly after: string;
  readonly concept: string;
  readonly all: boolean;
}

const mark = (before: string, term: string, after: string, concept: string, all: boolean): Mark => ({
  before,
  term,
  after,
  concept,
  all,
});

/** The terms the page marks: table headers once per table, headings and the lead card once. */
export const MARKS: readonly Mark[] = [
  mark(">", "Held directly", "</th>", "direct-indirect", true),
  mark(">", "Through funds", "</th>", "look-through", true),
  mark('title="Share of selected value">', "Share", "</th>", "exposure-share", true),
  mark(">", "vs benchmark", "</th>", "excess-return", true),
  mark(">", "Volatility", "</th>", "volatility", true),
  mark(">", "Max drawdown", "</th>", "drawdown", true),
  mark('title="Contribution">', "Contribution", "</th>", "contribution", true),
  mark(">", "Running costs vs benchmark", "</th>", "ter", true),
  mark(">", "Looked through", "</th>", "coverage", true),
  mark(">", "Composition date", "</th>", "composition-date", true),
  mark("<th>Your portfolio</th><th>", "Benchmark", "</th>", "benchmark", false),
  mark("<h3>", "Risk budget", "<", "risk-budget", false),
  mark('level-note">The ', "usual swing", " of this period", "usual-swing", false),
  mark("", `<abbr title="${Texts.PercentagePoints}">pp</abbr>`, "", "pp", false),
];

/** Marks the terms of `MARKS` as links to their concept. */
export function markTerms(html: string): string {
  let out = html;
  for (const m of MARKS) {
    const find = m.before + m.term + m.after;
    const replace =
      `${m.before}<a class="term" href="#concept-${m.concept}" data-concept="${m.concept}">${m.term}</a>${m.after}`;
    if (m.all) out = out.replaceAll(find, () => replace);
    // a term marked once stays the only one, also when the marks run again
    else if (!out.includes(`data-concept="${m.concept}"`)) {
      const at = out.indexOf(find);
      if (at >= 0) out = out.substring(0, at) + replace + out.substring(at + find.length);
    }
  }
  return out;
}
