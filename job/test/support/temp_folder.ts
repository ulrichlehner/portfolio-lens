// Port of io.portfoliolens.testing.TemporaryFolder: a temporary folder per test, deleted after it (`using`). The root is
// the real path, as the cache store rejects a directory that goes through a link.
export class TempFolder {
  readonly root = Deno.realPathSync(Deno.makeTempDirSync({ prefix: "lens-test" }));

  newFolder(): string {
    return Deno.realPathSync(Deno.makeTempDirSync({ dir: this.root, prefix: "folder" }));
  }

  [Symbol.dispose](): void {
    Deno.removeSync(this.root, { recursive: true });
  }
}

/** The number of entries of a directory; zero where it does not exist. */
export function countFiles(directory: string): number {
  try {
    return [...Deno.readDirSync(directory)].length;
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return 0;
    throw e;
  }
}

export function exists(path: string): boolean {
  try {
    Deno.lstatSync(path);
    return true;
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return false;
    throw e;
  }
}
