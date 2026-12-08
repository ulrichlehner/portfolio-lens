// The vectors are fixed test data: the Java code wrote them and is gone (it was removed from the repository), so they
// are not regenerated. A change of the port that changes the output must change the port back, not the vectors.
// The script of the classic page and the four sections (Overview, Performance, Strategy, Review) on synthetic inputs
// against what the Java classes write: the SHA-256 and the length of every text must be equal, so the page comes out
// byte for byte like Java's. The inputs are those of test/support/section_fixtures.ts, the mirror of SectionFixtures.java.
// The part of the script that belongs to the guide (GuideScript, phase 6c) is pinned there.
import { assertEquals } from "@std/assert";
import { LAYOUT } from "../../src/page/script.ts";
import { JS as PERFORMANCE_JS } from "../../src/page/performance_script.ts";
import { JS as VIEW_JS } from "../../src/page/view_script.ts";
import { JS_WITHOUT_GUIDE } from "../../src/page/script.ts";
import { CASES, render } from "../support/section_fixtures.ts";

interface Digest {
  readonly sha256: string;
  readonly length: number;
}

interface SectionVectors {
  readonly script: Record<"layout" | "view" | "performance" | "guide" | "whole" | "withoutGuide", Digest>;
  readonly sections: Record<string, Digest>;
}

const VECTORS: SectionVectors = JSON.parse(
  Deno.readTextFileSync(new URL("../data/java_page_vectors.json", import.meta.url)),
);

async function digest(text: string): Promise<Digest> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return {
    sha256: [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join(""),
    length: text.length,
  };
}

Deno.test("the script parts are the Java text blocks", async () => {
  assertEquals(await digest(LAYOUT), VECTORS.script.layout);
  assertEquals(await digest(VIEW_JS), VECTORS.script.view);
  assertEquals(await digest(PERFORMANCE_JS), VECTORS.script.performance);
  assertEquals(await digest(JS_WITHOUT_GUIDE), VECTORS.script.withoutGuide);
  assertEquals(VECTORS.script.whole.length, VECTORS.script.withoutGuide.length + VECTORS.script.guide.length);
});

const SECTIONS = ["overview", "performance", "strategy", "review"] as const;

Deno.test("the four sections are the Java HTML on every synthetic input", async () => {
  const keys = new Set(Object.keys(VECTORS.sections));
  assertEquals(keys.size, CASES.length * SECTIONS.length);
  for (const c of CASES) {
    const out = await render(c);
    for (const section of SECTIONS) {
      const key = `${c.name}.${section}`;
      keys.delete(key);
      assertEquals(await digest(out[section]), VECTORS.sections[key], key);
    }
  }
  assertEquals([...keys], []);
});
