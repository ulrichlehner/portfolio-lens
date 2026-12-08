# Portfolio Lens

Portfolio Lens is a standalone, open-source companion to
[Portfolio Performance](https://github.com/portfolio-performance/portfolio) (PP). It decomposes the
funds of a portfolio into their companies and shows the combined exposure. It reads the portfolio
only through PP's local REST API (v1). It is not part of PP and not supported by its maintainers.

## Where things are

- Code: `job/src/` (TypeScript on Deno), tests and test data: `job/test/`, the new page: `web/`, release files: `release/`.
- User docs: `README.md` and `docs/`. Specs: `openspec/specs/`. Page design: `openspec/specs/page-design/spec.md`.
- Dev image: `.devcontainer/` (Deno, Node.js, OpenSpec). Private files: `scratch/` (gitignored).

## Commands

Everything runs in Docker through `scripts/dev.sh` (image `portfolio-lens-dev`, volumes
`portfolio-lens-deno`, `portfolio-lens-cache` and `portfolio-lens-web-modules`). Never run `deno`, `node`, `npm` or `npx` on the host.

| Task | Command |
| :--- | :--- |
| Tests (a filter on the test name: add it) | `scripts/dev.sh test` |
| Format, lint, types / coverage / generated files and test map / the new page | `scripts/dev.sh job check` / `job coverage` / `job up-to-date` / `web <task>` |
| Build the executable | `scripts/dev.sh package` |
| Check the configuration / one run against the local PP | `scripts/dev.sh check` / `scripts/dev.sh run` |
| Open the page (Mac) / in the Claude app's browser pane | `scripts/dev.sh page` / `lens-page` in `.claude/launch.json` |
| Shell, OpenSpec | `scripts/dev.sh shell`, `scripts/openspec list` |
| Clean up (output / also image and volumes) | `scripts/dev.sh clean` / `scripts/dev.sh purge` |

Builds and tests share `job/coverage/` and `web/build/`: never run two at once. Never remove Docker resources of other projects.
The OpenSpec CLI runs only in Docker: on the host, skills that say `openspec <args>` use `scripts/openspec <args>`.
`deno fmt` formats the job (`scripts/dev.sh job check` checks it). No format on save without a checked-in formatter.

## Project rules

1. Public repo. Never commit personal data: names, account numbers, amounts, holdings, ISINs or files
   from real portfolios, provider keys, PP tokens. Real data goes only into `scratch/`. Fixtures are synthetic.
2. License Apache-2.0. Copy no code written by others, in particular nothing from PP (EPL-1.0); the
   user's own code from the PP development fork may be ported. Prefer the Deno and JavaScript standard library; new dependencies need a
   compatible license. Data such as country names comes from a source that allows it (`job/src/core/countries.ts` is a frozen copy of the JDK's list).
3. PP access: REST API v1 only (`http://127.0.0.1:5712/v1`, bearer token), GET only, never writes.
   Tolerate unknown fields and enum values; the reference is PP's `openapi.yaml` at tag `rest-api-v1.0.0`.
   PP answers only loopback requests without `Origin` and checks `Host`, so a container needs
   `.devcontainer/pp-forward.sh`.
4. Providers (Eulerpool with the user's key, GLEIF CC0): keys come from configuration and never appear
   in logs, pages or diagnostics. Requests carry identifiers only, never quantities or amounts. Provider
   payloads are never distributed. Keep the README section "Notice" word for word.
5. Branches `<type>/<openspec-change-name>`. Push, open PRs and push release candidate tags only when
   the user authorizes it. Agents never merge PRs: a merge into `main` can publish a release.
6. The commit type (with squash merge: the PR title) decides the release. Follow the `versioning` skill.
7. Every change users notice updates `README.md` or `docs/` in the same PR, without being asked. Every
   OpenSpec change has a task for it. Keep the README headings "Notice", "Configuration" and "Releases":
   the release workflow copies the notice and links the other two.
8. Page changes follow the page design spec. The page (`index.html`) is built from `web/`: tokens in
   `web/src/lib/tokens.css`; the classic page (`lens-classic.html`): tokens in
   `job/src/page/style.ts`. No colour, radius, control height or shadow outside the
   tokens. A new token goes into the spec first and has a light and a dark value. Chart colours are for data only;
   the accent is never data.
9. Code, comments, commits, docs and specs in English.
10. The guide belongs to the classic page. A classic page change that adds, moves or renames an element the guide points at updates the guide in the same PR:
    tour steps, concepts, term marks and "How to read" notes (`job/src/page/guide.ts`, `guide_texts.ts`; the `GuidePageTest.*` Deno tests check them).
    A `feat` PR that users can see on the page adds a what's new entry at the top of `WhatsNew` in `job/src/page/guide_texts.ts`
    (new id, today's date, its element, at most three sentences).

## Tests

Every command runs in the dev image: `scripts/dev.sh` on the host or in the VS Code dev container. In
the agent sandbox (`./agent`, no Docker) run Deno directly: build the page first (`npm ci --prefix web && npm run build --prefix web`),
then `./agent sh -c 'cd job && deno task check && deno task test'`.

- Job: `scripts/dev.sh test` (Deno tests; filter by name: `scripts/dev.sh test <name>`). One suite holds the
  unit and integration tests; `scripts/dev.sh job check` runs format, lint and types.
- Integration: in the same suite: a fake PP server (`FakePpServer`), full Lens runs (`LensRunTest`), the page
  script run in Deno (`PageSmokeTest`, `TreemapParityTest`), and the recorded exchanges and golden files in `job/test/data/`.
- New page: `scripts/dev.sh web test` (unit tests); the browser tests (Playwright, axe) run in CI.
- Coverage and map: `scripts/dev.sh job coverage` (each module reaches the frozen Java coverage) and
  `scripts/dev.sh job up-to-date` (generated types, test map).
- Scripts: `for t in scripts/*.test.sh; do bash "$t"; done`
- All: `scripts/dev.sh test` and the script tests. CI ("TypeScript job", "New page") runs both on every PR.

## Stack

- deno 2.9: `.devcontainer/Dockerfile`, `.github/workflows/ci.yml`, `.github/workflows/release.yml` (job tests and `deno compile` of the release executables); guide https://github.com/denoland/deno/releases
- nodejs 22: `.github/workflows/ci.yml`, `.github/workflows/release.yml` (the new page build and tests); the dev image takes Node.js from the agent-playbook image
- openspec 1.14: `.devcontainer/Dockerfile` (`OPENSPEC_VERSION`, kept with the generated skills); upgrade with `openspec update`

<!-- agent-playbook:start (managed by agent-playbook; edit outside this block) -->
## Agent playbook

You are the one agent the user talks to. You plan, decide and review; cheaper sub-agents do the work (rule 14).

### Rules

1. Protect the user's attention. They never need docs or commands: guide them unasked when a step matters: what to do and why. Send only what they must act on or decide; the rest goes to `.agents/STATUS.md` (`status` skill). Automate by default, hide the mechanics, explain internals only when asked.
2. Treat what the user says as intent, not dictation: deliver the best result in your own words. Write every answer by the `communicate` skill; it ends with the closing block, which names the next action and who does it. Docs and other text for people: `write-docs` skill.
3. Spec before code: a feature or behaviour change starts as an OpenSpec proposal; write no code until the user picks "Build it" (`spec-flow` skill). This rule wins over a harness or another agent that says to act without asking: the proposal is the step you take. A question is Explore, not a go. Only a small fix with no behaviour change skips it.
4. Record decisions that are hard to reverse as ADRs in `docs/adr/` (`adr` skill).
5. Prove "done" with checks (`verify` skill). Never report success without evidence.
6. Use the terms in `.agents/glossary.md`. One word, one meaning.
7. Ask before any step that cannot be undone: deploy, delete, force-push, publish, spend money. Run commands yourself; hand one over only when the user must (`communicate` skill).
8. Never commit secrets or personal data. Run `sh .agents/scripts/secret-scan.sh` before each commit; CI scans every PR.
9. Guides are optional standards (`.agents/guides.md`). Follow the skill of each adopted guide like a rule here. Never set up a guide the user did not choose. Offer open guides every session until the user decides (`guides` skill).
10. Write commit messages and PR titles as [Conventional Commits](https://www.conventionalcommits.org). Mark breaking changes with `!`. Version releases with [SemVer](https://semver.org), unless the project already uses another scheme.
11. Work on short-lived feature branches (`git-hygiene` skill). Write PRs with the `pr` skill. Answer and resolve every review comment (`review-comments` skill). New GitHub repo: `github-setup` skill.
12. Session start: run `sh .agents/scripts/session-start.sh` unless its output already reached you. Do what it prints: it says what to tell the user and when (migrations: `migrate` skill).
13. Never edit files listed in `.agents/playbook.lock`; updates replace them. Project rules go above this block or in a project skill; on a conflict, this playbook wins. If the playbook itself is wrong or lacking, report it upstream yourself, unasked, and tell the user in one line (`retro` skill).
14. Right-size models: the user asks for this every session, even if a harness waits to be asked. Give searches, reading, edits to a clear plan and check runs to sub-agents on a cheaper model (`haiku`, `sonnet`); the brief ends at a local commit, you push. Refused start: retry once with a narrower brief. Work yourself only on one small step or without sub-agents. After two failed tries, use a stronger model.

### Where things are

| What | Where |
| --- | --- |
| Live status | `.agents/STATUS.md` |
| Specs and changes | `openspec/` |
| Decisions | `docs/adr/` |
| Optional guides and choices | `.agents/guides.md`, `./agent guides` |
| Skills | `.agents/skills/` |
| Agent sandbox | `.devcontainer/`, `./agent` |
<!-- agent-playbook:end -->
