/**
 * Test helper: the visible text of page markup, for assertions on what a reader sees.
 *
 * Removes tags until none are left, so markup that forms a new tag once an inner tag is gone
 * cannot survive. Each removed tag becomes `by`.
 */
export function stripTags(html: string, by = ""): string {
  let text = html;
  for (;;) {
    const next = text.replace(/<[^>]*>/g, by);
    if (next === text) return text;
    text = next;
  }
}

/** Removes every element matched by `element` until none is left, in any letter case. */
export function removeElements(html: string, element: RegExp): string {
  const pattern = new RegExp(element.source, element.flags.includes("i") ? element.flags : element.flags + "i");
  let text = html;
  for (;;) {
    const next = text.replace(pattern, "");
    if (next === text) return text;
    text = next;
  }
}

/** The page without its scripts. */
export const withoutScripts = (html: string): string => removeElements(html, /<script\b[\s\S]*?<\/script[^>]*>/gi);

/** The page without its styles. */
export const withoutStyles = (html: string): string => removeElements(html, /<style\b[\s\S]*?<\/style[^>]*>/gi);
