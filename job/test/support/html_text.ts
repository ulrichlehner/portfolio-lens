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
