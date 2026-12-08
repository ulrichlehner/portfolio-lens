// Tests of the port's own scripts: schema types, coverage baseline and check, test map.
import { assertEquals, assertStringIncludes, assertThrows } from "@std/assert";
import { typeOf } from "../../scripts/schema-types.ts";
import { baseline } from "../../scripts/coverage-baseline.ts";
import { lcov, problems } from "../../scripts/coverage-check.ts";
import { javaTests, tsTests } from "../../scripts/test-map.ts";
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

Deno.test("coverage baseline sums nested classes into their outer class", () => {
  const csv = [
    "GROUP,PACKAGE,CLASS,INSTRUCTION_MISSED,INSTRUCTION_COVERED,BRANCH_MISSED,BRANCH_COVERED,LINE_MISSED,LINE_COVERED",
    "g,io.x,A,0,0,0,0,2,8",
    "g,io.x,A.Inner,0,0,0,0,0,5",
    "g,io.x,B,0,0,0,0,1,0",
  ].join("\n");
  assertEquals(baseline(csv), { "io.x.A": { covered: 13, total: 15 }, "io.x.B": { covered: 0, total: 1 } });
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

Deno.test("test map finds Java test methods and ported test names", () => {
  const java = `
    @Test
    public void testOne() {}
    @ParameterizedTest
    @ValueSource(strings = {"a"})
    void two(String s) {}
    public void helper() {}`;
  assertEquals(javaTests(java), ["testOne", "two"]);
  assertEquals(tsTests('Deno.test("IsinTest.testOne", () => {});\nDeno.test("helper", () => {});'), [
    "IsinTest.testOne",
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
