// Port of io.portfoliolens.page.Html: the one escaping function of the page, which every value written into HTML or
// SVG goes through.

/** Escapes text for element content and quoted attribute values. */
export function escape(text: string | null): string {
  if (text == null) return "";
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    switch (c) {
      case "&":
        out += "&amp;";
        break;
      case "<":
        out += "&lt;";
        break;
      case ">":
        out += "&gt;";
        break;
      case '"':
        out += "&quot;";
        break;
      case "'":
        out += "&#39;";
        break;
      default:
        // control characters other than tab and line breaks are not valid in XML
        out += text.charCodeAt(i) < 0x20 && c !== "\t" && c !== "\n" && c !== "\r" ? " " : c;
    }
  }
  return out;
}

/** JSON for a `<script type="application/json">` block: no `</script>` can appear. */
export function scriptJson(json: string): string {
  return json.replaceAll("<", "\\u003c").replaceAll(">", "\\u003e").replaceAll("&", "\\u0026");
}

/**
 * An explanation that opens on click, tap or keyboard, laid over the page so nothing moves. In Java this is
 * `PageWriter.hint`; it lives here until the page writer is ported, so the chart classes need no page writer.
 */
export function hint(text: string): string {
  return `<details class="hint"><summary aria-label="Explanation">&#9432;</summary><p>${escape(text)}</p></details>`;
}
