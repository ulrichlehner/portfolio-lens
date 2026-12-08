// Port of RunStateAttemptsTest: the composition attempts in the run state, written and read again, also from an earlier
// release.
import { assertEquals } from "@std/assert";
import { providerAccount } from "../../src/core/composition.ts";
import { INSTANT_MIN } from "../../src/core/dates.ts";
import { ID } from "../../src/provider/eulerpool_fund_composition_provider.ts";
import { FILE, RunState } from "../../src/job/run_state.ts";
import { TempFolder } from "../support/temp_folder.ts";

const AT = "2026-07-20T08:00:00Z";
// LensRun.ACCOUNT of part 5c: the Eulerpool provider and the local account
const ACCOUNT = providerAccount(ID, "local");

Deno.test("RunStateAttemptsTest.testAttemptsAreReadAsWritten", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const attempts = [
    {
      identifiers: { ISIN: "XF0000000001" },
      attemptedAt: AT,
      retryAt: INSTANT_MIN,
      noComposition: false,
      composition: true,
    },
    {
      identifiers: { ISIN: "XS0000000002" },
      attemptedAt: AT,
      retryAt: INSTANT_MIN,
      noComposition: true,
      composition: false,
    },
  ];
  const state = RunState.empty();
  state.attempts = attempts;
  state.write(directory, ACCOUNT);
  assertEquals(RunState.read(directory, ACCOUNT)!.attempts, attempts);
});

Deno.test("RunStateAttemptsTest.testAttemptOfAnEarlierReleaseHasNoComposition", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const state = RunState.empty();
  state.attempts = [
    {
      identifiers: { ISIN: "XF0000000001" },
      attemptedAt: AT,
      retryAt: INSTANT_MIN,
      noComposition: false,
      composition: true,
    },
  ];
  state.write(directory, ACCOUNT);
  // an earlier release wrote no "composition" field
  const file = `${directory}/${FILE}`;
  Deno.writeTextFileSync(file, Deno.readTextFileSync(file).replace(/,\s*"composition"\s*:\s*true/g, ""));
  assertEquals(RunState.read(directory, ACCOUNT)!.attempts, [
    {
      identifiers: { ISIN: "XF0000000001" },
      attemptedAt: AT,
      retryAt: INSTANT_MIN,
      noComposition: false,
      composition: false,
    },
  ]);
});
