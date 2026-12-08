// The exit statuses are public interface: a host that runs the job tells a wait from a failure by them.
import { assertEquals } from "@std/assert";
import * as ExitStatus from "../../src/job/exit_status.ts";
import { PpException, type PpExceptionKind } from "../../src/source/pp_exception.ts";

Deno.test("exit status: the values are the BSD sysexits of the Java job", () => {
  assertEquals(
    [
      ExitStatus.OK,
      ExitStatus.CONFIG,
      ExitStatus.UNAVAILABLE,
      ExitStatus.SOFTWARE,
      ExitStatus.CANT_CREATE,
      ExitStatus.TEMPFAIL,
    ],
    [0, 64, 69, 70, 73, 75],
  );
});

Deno.test("exit status: a file that is not open is a wait, every other failure of PP is unavailable", () => {
  const kinds: PpExceptionKind[] = [
    "UNREACHABLE",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "FILE_NOT_OPEN",
    "AMBIGUOUS_ALIAS",
    "FILE_SELECTION",
    "INCOMPATIBLE",
    "MALFORMED",
    "HTTP_ERROR",
  ];
  for (const kind of kinds) {
    assertEquals(ExitStatus.of(new PpException(kind, "synthetic")), kind === "FILE_NOT_OPEN" ? 75 : 69, kind);
  }
});
