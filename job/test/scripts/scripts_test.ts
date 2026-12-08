// Tests of the port's own scripts: schema types, coverage check, test map.
import { assertEquals, assertStringIncludes, assertThrows } from "@std/assert";
import { typeOf } from "../../scripts/schema-types.ts";
import { lcov, problems } from "../../scripts/coverage-check.ts";
import { problems as mapProblems, rows, tsTests } from "../../scripts/test-map.ts";
import { parse, PERMISSIONS, withVersion } from "../../scripts/compile.ts";

Deno.test("schema types: scalars, nullables, enums, arrays and objects", () => {
  assertEquals(typeOf({ type: "integer" }), "number");
  assertEquals(typeOf({ type: ["string", "null"] }), "string | null");
  assertEquals(typeOf({ enum: ["a", "b"] }), '"a" | "b"');
  assertEquals(typeOf({ type: "array" }), "unknown[]");
  assertEquals(typeOf({}), "unknown");
  const object = typeOf({
    type: "object",
    required: ["a"],
    properties: { a: { type: "boolean" }, "b-c": { type: "array", items: { type: "number" } } },
    additionalProperties: false,
  });
  assertEquals(object, '{\n  a: boolean;\n  "b-c"?: Array<number>;\n}');
  assertStringIncludes(typeOf({ type: "object" }), "[key: string]: unknown;");
});

Deno.test("coverage check compares each ported file with its Java classes", () => {
  const measured = lcov("SF:/r/src/a.ts\nLH:9\nLF:10\nend_of_record\nSF:file:///r/src/b.ts\nLH:1\nLF:2\n", "/r/");
  assertEquals(measured, { "src/a.ts": { covered: 9, total: 10 }, "src/b.ts": { covered: 1, total: 2 } });
  const base = { "j.A": { covered: 8, total: 10 }, "j.B": { covered: 3, total: 4 } };
  assertEquals(problems({ "src/a.ts": ["j.A"], "src/t.ts": [] }, base, measured, ["src/a.ts", "src/t.ts"]), []);
  assertEquals(problems({ "src/b.ts": ["j.B"], "src/c.ts": ["j.C"] }, base, measured, ["src/b.ts", "src/d.ts"]), [
    "src/d.ts: not in test/port.json",
    "src/b.ts: 50.0% of lines covered, Java j.B 75.0%",
    "src/c.ts: no Java baseline for j.C",
    "src/c.ts: no coverage measured (is it tested?)",
  ]);
});

Deno.test("test map reads the frozen record and finds the ported test names", () => {
  const map = [
    "# Test map",
    "## io.x.IsinTest",
    "| Java test | TypeScript |",
    "| --- | --- |",
    "| testOne | test/a_test.ts |",
    "| testTwo | test/b_test.ts |",
    "## io.x.JavaVectorsTest",
    "| Java test | TypeScript |",
    "| --- | --- |",
    "| textVectorsAreCurrent | none: generator of the Java vectors |",
    "| other | none: generator of the Java vectors |",
  ].join("\n");
  const listed = rows(map);
  assertEquals(listed.map((row) => row.name), [
    "IsinTest.testOne",
    "IsinTest.testTwo",
    "JavaVectorsTest.textVectorsAreCurrent",
    "JavaVectorsTest.other",
  ]);
  assertEquals(tsTests('Deno.test("IsinTest.testOne", () => {});\nDeno.test("helper", () => {});'), [
    "IsinTest.testOne",
  ]);
  assertEquals(mapProblems(listed, new Map([["test/a_test.ts", ["IsinTest.testOne"]]])), [
    "IsinTest.testTwo: not found in test/b_test.ts",
    "JavaVectorsTest.other: no TypeScript test and not a generator",
  ]);
});

Deno.test("compile: arguments, version line and permissions of the lens task", async () => {
  assertEquals(parse(["--target", "t", "--version", "2.0.0-rc.1", "--output", "/tmp/x"]), {
    target: "t",
    version: "2.0.0-rc.1",
    output: "/tmp/x",
  });
  assertThrows(() => parse(["--target", "t", "--version", "1.0.0"]), RangeError, "Missing --output");
  assertThrows(() => parse(["--bogus", "x"]), RangeError, "Unexpected argument");
  assertThrows(() => parse(["--target", "t", "--version", '1"; x', "--output", "o"]), RangeError, "Not a version");
  assertEquals(
    withVersion('a\nexport const VERSION = "dev";\nb', "2.0.0"),
    'a\nexport const VERSION = "2.0.0";\nb',
  );
  assertThrows(() => withVersion("nothing", "2.0.0"), Error, "no default VERSION");
  const lens = JSON.parse(await Deno.readTextFile(new URL("../../deno.json", import.meta.url))).tasks.lens as string;
  for (const flag of PERMISSIONS.filter((f) => f !== "--no-prompt")) assertStringIncludes(lens, flag);
});
