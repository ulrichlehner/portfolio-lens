// Generates the page data types from the JSON schema (src/main/resources/page-data/schema-1.json) into
// job/src/data/page_data.ts, which job/ and web/ both use. With --check it fails when the file is out of date.

type Schema = {
  type?: string | string[];
  enum?: unknown[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  additionalProperties?: boolean | Schema;
  description?: string;
  title?: string;
};

const SCHEMA = new URL("../../src/main/resources/page-data/schema-1.json", import.meta.url);
const OUTPUT = new URL("../src/data/page_data.ts", import.meta.url);

/** The TypeScript type for one schema node. */
export function typeOf(node: Schema, indent = ""): string {
  if (node.enum) return node.enum.map((v) => JSON.stringify(v)).join(" | ");
  const types = node.type === undefined ? [] : Array.isArray(node.type) ? node.type : [node.type];
  if (types.length === 0) return "unknown";
  return types.map((t) => single(t, node, indent)).join(" | ");
}

function single(type: string, node: Schema, indent: string): string {
  switch (type) {
    case "string":
      return "string";
    case "integer":
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    case "null":
      return "null";
    case "array":
      return node.items ? `Array<${typeOf(node.items, indent)}>` : "unknown[]";
    case "object":
      return object(node, indent);
    default:
      throw new Error(`unsupported schema type ${type}`);
  }
}

function object(node: Schema, indent: string): string {
  const inner = indent + "  ";
  const required = new Set(node.required ?? []);
  const lines: string[] = [];
  for (const [name, child] of Object.entries(node.properties ?? {})) {
    if (child.description) lines.push(`${inner}/** ${child.description.replaceAll("*/", "* /")} */`);
    const key = /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);
    lines.push(`${inner}${key}${required.has(name) ? "" : "?"}: ${typeOf(child, inner)};`);
  }
  for (const name of required) {
    if (!(name in (node.properties ?? {}))) lines.push(`${inner}${name}: unknown;`);
  }
  const extra = node.additionalProperties;
  if (extra !== false) {
    const value = typeof extra === "object" ? typeOf(extra, inner) : "unknown";
    lines.push(`${inner}[key: string]: ${value === "unknown" ? "unknown" : `${value} | unknown`};`);
  }
  return lines.length === 0 ? "Record<string, never>" : `{\n${lines.join("\n")}\n${indent}}`;
}

/** The whole generated module. */
export function generate(schema: Schema): string {
  return [
    "// Generated from src/main/resources/page-data/schema-1.json by job/scripts/schema-types.ts. Do not edit.",
    "// Regenerate: deno task types",
    "",
    `/** ${schema.title ?? "Page data"} */`,
    `export type PageData = ${typeOf(schema)};`,
    "",
  ].join("\n");
}

if (import.meta.main) {
  const text = generate(JSON.parse(await Deno.readTextFile(SCHEMA)));
  const formatted = await format(text);
  if (Deno.args.includes("--check")) {
    const current = await Deno.readTextFile(OUTPUT).catch(() => "");
    if (current !== formatted) {
      console.error("job/src/data/page_data.ts is out of date: run deno task types");
      Deno.exit(1);
    }
  } else {
    await Deno.writeTextFile(OUTPUT, formatted);
  }
}

async function format(text: string): Promise<string> {
  const command = new Deno.Command(Deno.execPath(), {
    args: ["fmt", "--config", new URL("../deno.json", import.meta.url).pathname, "--ext", "ts", "-"],
    stdin: "piped",
    stdout: "piped",
  });
  const child = command.spawn();
  const writer = child.stdin.getWriter();
  await writer.write(new TextEncoder().encode(text));
  await writer.close();
  const { code, stdout } = await child.output();
  if (code !== 0) throw new Error("deno fmt failed");
  return new TextDecoder().decode(stdout);
}
