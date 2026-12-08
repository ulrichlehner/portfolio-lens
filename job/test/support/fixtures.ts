// Port of io.portfoliolens.testing.Fixtures: synthetic fixtures under job/test/data/fixtures/.
const FIXTURES = new URL("../data/fixtures/", import.meta.url);

/** The text of a fixture, e.g. "pp/holdings.json". */
export function readFixture(path: string): string {
  return Deno.readTextFileSync(new URL(path, FIXTURES));
}
