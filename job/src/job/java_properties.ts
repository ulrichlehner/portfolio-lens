// java.util.Properties.load for the configuration file named by --config: lines of `key=value`, `key:value` or
// `key value`, `#` and `!` comment lines, a backslash at the end of a line continues it, and the escapes `\t \n \r \f
// \uXXXX`; any other escaped character stands for itself. The text is what an UTF-8 reader gave.

const BLANK = new Set([" ", "\t", "\f"]);

const skipBlanks = (text: string) => {
  let start = 0;
  while (start < text.length && BLANK.has(text[start])) start++;
  return text.substring(start);
};

/** The characters after the escapes of a key or a value are resolved; a RangeError (IllegalArgumentException) for a malformed `\u`. */
function unescape(text: string): string {
  let out = "";
  for (let index = 0; index < text.length; index++) {
    const c = text[index];
    if (c !== "\\") {
      out += c;
      continue;
    }
    const next = text[++index];
    if (next === "u") {
      const digits = text.substring(index + 1, index + 5);
      if (!/^[0-9a-fA-F]{4}$/.test(digits)) throw new RangeError("Malformed \\uxxxx encoding.");
      out += String.fromCharCode(parseInt(digits, 16));
      index += 4;
    } else if (next === "t") out += "\t";
    else if (next === "r") out += "\r";
    else if (next === "n") out += "\n";
    else if (next === "f") out += "\f";
    else if (next !== undefined) out += next;
  }
  return out;
}

/** The logical lines of a text: comments and empty lines left out, continued lines joined. */
function logicalLines(text: string): string[] {
  const out: string[] = [];
  let current: string | null = null;
  for (const natural of text.split(/\r\n|\r|\n/)) {
    const line = skipBlanks(natural);
    if (current == null && (line === "" || line.startsWith("#") || line.startsWith("!"))) continue;
    let trailing = 0;
    while (trailing < line.length && line[line.length - 1 - trailing] === "\\") trailing++;
    if (trailing % 2 === 1) {
      current = (current ?? "") + line.substring(0, line.length - 1);
      continue;
    }
    out.push((current ?? "") + line);
    current = null;
  }
  if (current != null && current !== "") out.push(current);
  return out;
}

/** The properties of a text; a later line with the same key wins. A RangeError where a `\u` escape is malformed. */
export function parseProperties(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of logicalLines(text)) {
    let keyEnd = 0;
    let valueStart = line.length;
    let separated = false;
    let escaped = false;
    while (keyEnd < line.length) {
      const c = line[keyEnd];
      if ((c === "=" || c === ":") && !escaped) {
        valueStart = keyEnd + 1;
        separated = true;
        break;
      }
      if (BLANK.has(c) && !escaped) {
        valueStart = keyEnd + 1;
        break;
      }
      escaped = c === "\\" ? !escaped : false;
      keyEnd++;
    }
    while (valueStart < line.length) {
      const c = line[valueStart];
      if (!BLANK.has(c)) {
        if (!separated && (c === "=" || c === ":")) separated = true;
        else break;
      }
      valueStart++;
    }
    out.set(unescape(line.substring(0, keyEnd)), unescape(line.substring(valueStart)));
  }
  return out;
}
