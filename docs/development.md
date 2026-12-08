# Development

Requirements on the host: git and Docker. No Deno or Node.js: everything runs in a container.

```bash
scripts/dev.sh            # list of commands
scripts/dev.sh test       # the job's tests (builds the new page first)
scripts/dev.sh web test   # the new page: check, test, build or demo
scripts/dev.sh job check  # the job: format, lint, types (see below)
scripts/openspec list     # OpenSpec changes
```

Or open the folder in VS Code and choose "Dev Containers: Reopen in Container" (needs Docker or
Podman). The dev image starts from the agent-playbook image and adds Deno and socat
([`.devcontainer/Dockerfile`](../.devcontainer/Dockerfile)); put every new dev tool there. The rules for
contributors and AI agents are in [AGENTS.md](../AGENTS.md). New features are planned with
[OpenSpec](https://openspec.dev) in [`openspec/`](../openspec/) before code is written: tell the
agent what you want to change, and it plans the change with you.
The new page lives in [`web/`](../web/) (Svelte, TypeScript, Vite). `scripts/dev.sh web build` writes one HTML
file with every script, style and font inside; the release build compiles it into the executable, and each run fills in the page
data and writes it as `index.html`, with the classic page beside it as `lens-classic.html`. Without that build the
job writes the classic page as `index.html`.
`scripts/dev.sh web demo` builds `web/build/demo.html` from synthetic data. Browser tests (Playwright, phone and desktop, light and
dark, axe-core) run in CI.
`./agent` runs an agent in the playbook sandbox. The sandbox has no Docker access, so `scripts/dev.sh`
works only in the dev container or on the host.

## The job

The job is TypeScript on Deno, in [`job/`](../job/) ([ADR 0002](adr/0002-port-job-to-deno-module-by-module.md)).
It was ported from Java, one module at a time; the Java code is removed. Releases ship it as one `deno compile`
executable per platform.

```bash
scripts/dev.sh job check        # format, lint, type check
scripts/dev.sh test             # the new page build, then the tests on recorded fixtures (job test)
scripts/dev.sh test <filter>    # only the tests whose name contains the filter, e.g. PageDataTest
scripts/dev.sh job coverage     # line coverage against the frozen Java baseline (after a test run)
scripts/dev.sh job up-to-date   # generated page data types and the test map are current
scripts/dev.sh package          # compile the executable of this machine to dist/portfolio-lens
```

The release workflow builds the executables with `deno task compile --target <triple> --version <version> --output
<path>` in `job/`, after `npm run build --prefix web`. The executable carries the new page and the version, and has
the permissions of `deno task lens`. CI ("TypeScript job") runs check, up-to-date, test and coverage, the third-party
check and the tests of the scripts in `scripts/*.test.sh`.

- `src/` mirrors the former Java packages. A ported file is listed in `test/port.json` with the Java classes it replaces.
- A ported test keeps its Java name, `Deno.test("<JavaTestClass>.<method>", ...)`. [`job/test/MAP.md`](../job/test/MAP.md)
  is the frozen list of every former Java test and its port; `scripts/dev.sh job map` checks that each one still
  has its test. The classic page's guide is checked by the `GuidePageTest.*` tests.
- The page data types in `src/data/page_data.ts` are generated from the schema `job/schema/page-data/schema-1.json`
  (`scripts/dev.sh job types`); the new page checks its own types against them.
- Test data under `job/test/data/` is fixed: the recorded HTTP exchanges and caches of synthetic runs (`recorded/`),
  the golden page data of three synthetic portfolios (`golden/`, also read by the new page's tests), fixtures
  (`fixtures/`), and the vectors that the Java code wrote (`java_*_vectors.json`). Nothing regenerates them, since the
  Java code is gone. `job/src/core/countries.ts` is a frozen copy of the JDK's country names.
- `job/test/coverage-baseline.json` holds the Java line coverage per class (JaCoCo, frozen); each ported file must
  reach it (`scripts/dev.sh job coverage`).

## Running against Portfolio Performance on this machine

PP on the host accepts only loopback requests. `scripts/dev.sh check` and `scripts/dev.sh run`
start a forwarder inside the container (`.devcontainer/pp-forward.sh`, socat) that listens on the
container's `127.0.0.1:5712` and connects to `host.docker.internal:5712`, so Lens keeps talking to
`http://127.0.0.1:5712`. With Docker Desktop on macOS this reaches PP on the Mac's loopback. If it
does not work, enable host networking in Docker Desktop and run the container with
`--network host`.

1. Copy [`docs/lens.env.example`](lens.env.example) to `scratch/lens.env` (gitignored).
2. Put the PP token into `scratch/pp-token` and, if you use Eulerpool, the key into
   `scratch/eulerpool-key`.
3. Start PP with the file open, then check the configuration and make a run:

```bash
scripts/dev.sh check
```

```bash
scripts/dev.sh run
```

The page is written to `scratch/out/index.html`; `scripts/dev.sh page` opens it in the browser on
the Mac. In a dev container terminal it serves the page on `localhost:8765` (loopback only) and
opens it through VS Code. In the Claude desktop app, the `lens-page` entry of
`.claude/launch.json` serves it in the browser pane with `scripts/dev.sh serve`. The cache lives in the Docker volume
`portfolio-lens-cache` (`scripts/dev.sh purge` removes it). Options after the command go to Lens,
for example `scripts/dev.sh run --config <file>`.

VS Code (*Run Task*) and Zed (*task: spawn*) have the same commands as tasks: "Test: unit", "Test: all" (also the script tests), "Build",
"Lens check", "Lens run", "Lens run and open the page" and "Open the page" work in a window on the
Mac and in the dev container. "Lens run (debug)" and "Lens check (debug)" (VS Code *Run and Debug*,
Zed F4) start Lens in the Deno debugger and work only in the dev container; they keep their cache in
`scratch/cache`. "Tests (debug)" attaches to the tests: first run `deno test --inspect-wait --allow-all test/`
in `job/` in a dev container terminal.

A fresh PP workspace has no exchange rates until its first ECB download; until then PP converts
foreign currencies 1:1, and Lens marks those holdings as missing conversion instead of using the
values.
