# Development

Requirements on the host: git and Docker. No Java or Maven: everything runs in a container.

```bash
scripts/dev.sh            # list of commands
scripts/dev.sh test       # unit and integration tests
scripts/dev.sh web test   # the new page: check, test, build or demo
scripts/dev.sh job test   # the TypeScript port of the job
scripts/openspec list     # OpenSpec changes
```

Or open the folder in VS Code and choose "Dev Containers: Reopen in Container" (needs Docker or
Podman). The dev image starts from the agent-playbook image and adds Java 21, Maven, Deno and socat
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

## TypeScript port of the job

The job is moving from Java to TypeScript on Deno, one module at a time
([ADR 0002](adr/0002-port-job-to-deno-module-by-module.md)). Releases ship the TypeScript job as one
`deno compile` executable per platform. The Java code stays in the repository only as the reference, until it is
removed. The port lives in [`job/`](../job/):

```bash
scripts/dev.sh job check        # format, lint, type check
scripts/dev.sh job test         # tests on recorded fixtures
scripts/dev.sh job coverage     # line coverage against the Java baseline
scripts/dev.sh job up-to-date   # generated page data types and test map are current
```

The release workflow builds the executables with `deno task compile --target <triple> --version <version> --output
<path>` in `job/`, after `npm run build --prefix web`. The executable carries the new page and the version, and has
the permissions of `deno task lens`.

- `src/` mirrors the Java packages. A ported file is listed in `test/port.json` with the Java classes it replaces.
- A ported test keeps its Java name, `Deno.test("<JavaTestClass>.<method>", ...)`. `scripts/dev.sh job map`
  updates [`job/test/MAP.md`](../job/test/MAP.md), the list of every Java test and its port.
- The page data types in `src/data/page_data.ts` are generated from the schema (`scripts/dev.sh job types`); the
  new page checks its own types against them.
- The Java golden tests record their HTTP exchanges in `src/test/resources/recorded/` (rewritten with
  `-Dlens.golden.update=true`); `test/harness/` replays them and compares the output with the golden files.
- `scripts/dev.sh test` writes the Java coverage (JaCoCo) to `target/site/jacoco/`; `scripts/dev.sh job baseline`
  turns it into `test/coverage-baseline.json`, the bar each ported file must reach.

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
Zed F4) start Lens in the Java debugger and work only in the dev container; they keep their cache in
`scratch/cache`. "Tests (debug)" attaches to the tests: first run `mvn -B -Dmaven.surefire.debug test`
in a dev container terminal.

A fresh PP workspace has no exchange rates until its first ECB download; until then PP converts
foreign currencies 1:1, and Lens marks those holdings as missing conversion instead of using the
values.
