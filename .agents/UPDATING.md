# After updating

Steps for the project's own content after a playbook update, newest first. Most releases need none.
Do the steps of every version newer than the one you came from, as their own commit on the update PR's branch: a step can need files the update adds. If the update is merged already, do them in a PR. Ask the user before a step marked BREAKING, and show a preview first.

## 0.51.0

- `.devcontainer/devcontainer.json`: if `"name"` is still `"dev"`, set it to the project's name (for example the repository name). Editors list the container by that name, so Zed's recent projects showed every project as "(dev)". New installs get the project's name.
- With the `github-setup` guide: add `.github/workflows/release-ready.yml` to `exclude-paths` in the `github-actions` block of `.github/dependabot.yml`.

## 0.50.5

- The `devcontainer` check now fails when `.devcontainer/devcontainer.json` lacks the Zed settings of 0.50.3. If it does, do that step below.

## 0.50.3

- `.devcontainer/devcontainer.json`, as in the playbook template: add `"--user=root"` to `"runArgs"`, set `"updateRemoteUserUID": false`, and add `sh .agents/scripts/drop-stale-editor-helpers.sh` to `"postStartCommand"` (join an existing command with `&&`). Zed ignores `containerUser` and remaps the uid even on macOS: without these, the login volume flips owners, the home is not writable, and Docker features fail. The update also replaces `.devcontainer/agent-home/`: on Linux it gives node the project folder's owner at start, which `updateRemoteUserUID` did before.

## 0.50.2

- `.devcontainer/devcontainer.json`: add `"features": { "./agent-home": {} }` (merge it into an existing `"features"` block), as in the playbook template. Without it, Zed starts the dev container with a login volume another user owns, and the first write to `~` fails with EACCES.

## 0.49.0

- With the `testing` guide: add this line to `## Tests` in `AGENTS.md`, above the commands: "Bug fix: test first. Write a test that fails because of the bug, run it alone and read the failure, then fix the code. Report both runs."
- `.agents/STATUS.md`, "Needs you": remove the line "Run the playbook installer once by hand to update the skipped workflow files." It was never a step for the user. Remove "In Codex, run /hooks once ..." too, unless the user works with Codex here.
- `.agents/STATUS.md`: drop items that are done (a merged PR, a setting that is applied), and set `Updated:`.
- `.github/dependabot.yml`, `github-actions` block: `exclude-paths` must name every playbook workflow, so Dependabot never edits a managed file. Add the missing ones of: `dependabot-automerge.yml`, `devcontainer.yml`, `playbook-check.yml`, `playbook-update.yml`, `pr-conflicts.yml`, `pr-dependencies.yml`, `pr-text.yml`, `review-replies.yml`, `secret-scan.yml` (each under `.github/workflows/`). Leave out a file the project does not have.

## 0.48.1

- `.devcontainer/devcontainer.json` with `"remoteUser": "node"` but no `"containerUser": "root"`: add that line, as in the playbook template. Without it the `devcontainer` check fails (the editor's home is not writable).

## 0.48.0

- Migrations are gone. Nothing to do: the update removes `.agents/migrations/`, the migration skill and the `migrated` line in `.agents/playbook.lock`.
- The GitHub setup is now a guide (`github-setup`). A project that already has its workflows keeps it as adopted: nothing to do.
- `playbook-check` now runs `sh .agents/scripts/docs-check.sh` on every PR. If it fails, shorten the README or the named sentences.
