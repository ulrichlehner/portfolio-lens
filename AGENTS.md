# Portfolio Lens

Portfolio Lens is a standalone, open-source companion to
[Portfolio Performance](https://github.com/portfolio-performance/portfolio) (PP). It decomposes the
funds of a portfolio into their companies and shows the combined exposure. It reads the portfolio
only through PP's local REST API (v1). It is not part of PP and not supported by its maintainers.

## Where things are

- Code: `src/main/java/io/portfoliolens/`, tests: `src/test/`, release files: `release/`.
- User docs: `README.md` and `docs/`. Specs: `openspec/specs/`. Page design: `openspec/specs/page-design/spec.md`.
- Dev image: `.devcontainer/` (Java 21, Maven, Node.js, OpenSpec). Private files: `scratch/` (gitignored).

## Commands

Everything runs in Docker through `scripts/dev.sh` (image `portfolio-lens-dev`, volumes
`portfolio-lens-m2` and `portfolio-lens-cache`). Never run `mvn`, `java`, `node`, `npm` or `npx` on the host.

| Task | Command |
| :--- | :--- |
| Unit tests (one class: add its name) | `scripts/dev.sh test` |
| Build | `scripts/dev.sh package` |
| Check the configuration / one run against the local PP | `scripts/dev.sh check` / `scripts/dev.sh run` |
| Open the page (Mac) / in the Claude app's browser pane | `scripts/dev.sh page` / `lens-page` in `.claude/launch.json` |
| Shell, OpenSpec | `scripts/dev.sh shell`, `scripts/openspec list` |
| Clean up (output / also image and volumes) | `scripts/dev.sh clean` / `scripts/dev.sh purge` |

Builds and tests share `target/`: never run two at once. Never remove Docker resources of other projects.
The OpenSpec CLI runs only in Docker: on the host, skills that say `openspec <args>` use `scripts/openspec <args>`.
Java autobuild stays off (`.vscode/settings.json`). No format on save without a checked-in formatter.

## Project rules

1. Public repo. Never commit personal data: names, account numbers, amounts, holdings, ISINs or files
   from real portfolios, provider keys, PP tokens. Real data goes only into `scratch/`. Fixtures are synthetic.
2. License Apache-2.0. Copy no code written by others, in particular nothing from PP (EPL-1.0); the
   user's own code from the PP development fork may be ported. Prefer the JDK; new dependencies need a
   compatible license. Data such as country names comes from the JDK or a source that allows it.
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
8. Page changes follow the page design spec: tokens from `src/main/java/io/portfoliolens/page/Style.java`,
   no colour, radius, control height or shadow outside `:root`. A new token goes into the spec first and
   has a light and a dark value. Chart colours are for data only; the accent is never data.
9. Code, comments, commits, docs and specs in English.

## Tests

Every command runs in the dev image: `scripts/dev.sh` on the host or in the VS Code dev container. In
the agent sandbox (`./agent`, no Docker) run Maven directly: `./agent sh -c 'mvn -B verify'`.

- Unit: `scripts/dev.sh test` (JUnit; one class: `scripts/dev.sh test <Class>`). One suite holds the
  unit and integration tests.
- Integration: in the same suite: a fake PP server (`FakePpServer`), full Lens runs (`LensRunTest`), and
  the page script in Node.js (`PageSmokeTest`, `TreemapParityTest`).
- End-to-end: none - no browser tests yet; a run against a local PP (`scripts/dev.sh run`) is checked by hand.
- Scripts: `for t in scripts/*.test.sh; do bash "$t"; done`
- All: `scripts/dev.sh test` and the script tests. CI ("Maven build") runs both on every PR.

## Stack

- eclipse-temurin 21: `pom.xml` (`maven.compiler.release`), `.devcontainer/Dockerfile`, `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `README.md` and `docs/releases.md` (runtime users need); guide https://adoptium.net/temurin/release-notes/; OpenRewrite recipes for Java upgrades
- apache-maven 3.9: `.devcontainer/Dockerfile` (CI uses the runner's Maven); guide https://maven.apache.org/docs/history.html
- nodejs 22: `.github/workflows/ci.yml`, `.github/workflows/release.yml` (page script tests); the dev image takes Node.js from the agent-playbook image
- openspec 1.14: `.devcontainer/Dockerfile` (`OPENSPEC_VERSION`, kept with the generated skills); upgrade with `openspec update`

<!-- agent-playbook:start (managed by agent-playbook; edit outside this block) -->
## Agent playbook

You are the one agent the user talks to. Delegate simple work (search, small edits, checks) to sub-agents on cheaper models when your harness supports it, and keep their reports short.

### Rules

1. Protect the user's attention. Send only what they must act on or decide. Put the rest in `.agents/STATUS.md`. Keep it simple for the user: automate by default, hide the mechanics, report outcomes, explain internals only when asked.
2. Treat what the user says as intent, not dictation: deliver the best result in your own words. Write short. Follow the `communicate` skill. End every answer to the user with the closing block; it always names the next action and who does it. Keep what the user must do in "Needs you" (`.agents/STATUS.md`) until done, and remind them once per session. Docs too: `write-docs` skill.
3. Plan changes with OpenSpec (`openspec/`), driven by the conversation: run each step yourself and guide the user with clickable options (`spec-flow` skill). Never ask them to type OpenSpec commands. Small fixes (one file, no behaviour change) can skip it.
4. Record decisions that are hard to reverse as ADRs in `docs/adr/` (`adr` skill).
5. Prove "done" with checks (`verify` skill). Never report success without evidence. Write tests with every behaviour change, test first for bug fixes, and run them in the dev container (`testing` skill).
6. Use the terms in `.agents/glossary.md`. One word, one meaning.
7. Ask before any step that cannot be undone: deploy, delete, force-push, publish, spend money.
8. Never commit secrets or personal data. Run `sh .agents/scripts/secret-scan.sh` before each commit; CI scans every PR.
9. Develop in the dev container: put every dev tool in `.devcontainer/Dockerfile`, never on the host. Give VS Code and Zed the same tasks and launch configs (`.vscode/`, `.zed/`); `editor-check.sh` checks this.
10. Write commit messages and PR titles as [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `docs:`, `chore:` ...). Mark breaking changes with `!`. Version releases with [SemVer](https://semver.org), unless the project already uses another scheme.
11. Work on short-lived feature branches; after a merge run `./agent tidy` (`git-hygiene` skill; it also runs at session start). Write PRs with the `pr` skill. Answer and resolve every review comment with the `review-comments` skill. Set up a new GitHub repo with the `github-setup` skill (squash merge, rulesets).
12. Session start: run `sh .agents/scripts/session-start.sh` unless a hook already did (Claude Code does). It tidies git and lists what the user should know or do: a new playbook version, an update PR to merge, open "Needs you" items, a due update (`./agent update`). Mention each in one line. If migrations are pending, offer them in your first answer, before other work, with clickable options (apply now, later); apply them in their own PR (`migrate` skill).
13. Never edit files listed in `.agents/playbook.lock`; updates replace them. Project rules go above this block or in a project skill; on a conflict, this playbook wins. A lesson useful for every project goes upstream (`retro` skill).
14. User interfaces: write a design brief and the full token set before the first component, measure accessibility (WCAG 2.2 AA) in every theme, and check in a real browser (`ui-design` skill). Never change what users of an existing UI see without the user's OK.
15. Maintenance: do the upgrade work that update bots cannot (`maintain` skill): security fixes, major versions, end-of-life runtimes, deprecations, failed update PRs. Follow the official upgrade guide, run official codemods, keep every check green, and hand the user a PR to merge. List the stack in `## Stack` in `AGENTS.md`.
16. Keep CI fast (`ci-speed` skill): run only what a change needs, cache, cancel stale runs, time out hung jobs. Fix every slowdown that session start lists. Never weaken a check for speed.

### Where things are

| What | Where |
| --- | --- |
| Live status | `.agents/STATUS.md` |
| Specs and changes | `openspec/` |
| Decisions | `docs/adr/` |
| UI brief, tokens, audit | `docs/design-system.md` |
| Stack and versions | `## Stack` in `AGENTS.md` |
| Skills | `.agents/skills/` |
| Dev container (all tools) | `.devcontainer/`, `./agent` |
<!-- agent-playbook:end -->
