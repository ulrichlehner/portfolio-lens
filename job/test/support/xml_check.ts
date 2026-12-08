// A check that a text is well-formed XML, for the SVG of the page (the Java tests parse it with a DocumentBuilder; Deno has
// no XML parser). It checks what a parser rejects in the page's markup: tags that do not nest, attributes without a quoted
// value or repeated, a `<` or a bare `&` in a value or in the text, an entity that XML does not define (`&nbsp;`), and
// anything but one root element.

const PREDEFINED = new Set(["amp", "lt", "gt", "quot", "apos"]);
const NAME = "[A-Za-z_][\\w.:-]*";
const ATTRIBUTE = new RegExp(
  `\\s+(${NAME})\\s*=\\s*("([^"<&]|&(?:[a-z]+|#\\d+|#x[0-9a-fA-F]+);)*"|'([^'<&]|&(?:[a-z]+|#\\d+|#x[0-9a-fA-F]+);)*')`,
  "y",
);

function checkText(text: string): void {
  if (text.includes("<")) throw new Error("'<' in text");
  for (const match of text.matchAll(/&([^;\s]*);?/g)) {
    const entity = match[1];
    const closed = match[0].endsWith(";");
    if (!closed) throw new Error("bare '&' in text: " + match[0]);
    if (!(PREDEFINED.has(entity) || /^#\d+$/.test(entity) || /^#x[0-9a-fA-F]+$/.test(entity))) {
      throw new Error("undefined entity &" + entity + ";");
    }
  }
}

/** Throws where the text is not one well-formed XML element. */
export function assertWellFormed(xml: string): void {
  const stack: string[] = [];
  let roots = 0;
  let at = 0;
  while (at < xml.length) {
    const open = xml.indexOf("<", at);
    const text = xml.substring(at, open < 0 ? xml.length : open);
    if (text.trim() !== "" && stack.length === 0) throw new Error("text outside the root element");
    checkText(text);
    if (open < 0) break;
    if (xml.startsWith("<!--", open)) {
      const end = xml.indexOf("-->", open);
      if (end < 0) throw new Error("unterminated comment");
      at = end + 3;
      continue;
    }
    if (xml.startsWith("</", open)) {
      const match = new RegExp(`^</(${NAME})\\s*>`).exec(xml.substring(open, open + 200));
      if (match == null) throw new Error("bad closing tag at " + open);
      if (stack.pop() !== match[1]) throw new Error("tags do not nest at " + match[1]);
      at = open + match[0].length;
      continue;
    }
    const tag = new RegExp(`<(${NAME})`, "y");
    tag.lastIndex = open;
    const name = tag.exec(xml);
    if (name == null) throw new Error("bad tag at " + open + ": " + xml.substring(open, open + 40));
    let position = tag.lastIndex;
    const seen = new Set<string>();
    for (;;) {
      ATTRIBUTE.lastIndex = position;
      const attribute = ATTRIBUTE.exec(xml);
      if (attribute == null) break;
      if (seen.has(attribute[1])) throw new Error("repeated attribute " + attribute[1]);
      seen.add(attribute[1]);
      position = ATTRIBUTE.lastIndex;
    }
    const rest = /^\s*(\/?)>/.exec(xml.substring(position, position + 20));
    if (rest == null) {
      throw new Error(
        "bad attribute in <" + name[1] + "> at " + position + ": " + xml.substring(position, position + 60),
      );
    }
    if (stack.length === 0) roots++;
    if (rest[1] === "") stack.push(name[1]);
    at = position + rest[0].length;
  }
  if (stack.length > 0) throw new Error("unclosed element " + stack[stack.length - 1]);
  if (roots !== 1) throw new Error("not one root element: " + roots);
}
