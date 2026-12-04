---
id: 0004
title: Dev container and editors
check: test -f .devcontainer/Dockerfile && sh .agents/scripts/editor-check.sh
---

# 0004 Dev container and editors

Every dev tool lives in `.devcontainer/Dockerfile`, which builds FROM the playbook image. VS Code and Zed share tasks and launch configs (ADR 0035 upstream).

## Do

1. If `.devcontainer/devcontainer.json` still builds `../.agents/sandbox`, replace it with `kit/.devcontainer/devcontainer.json` from the playbook repo. The installer creates only missing files. Keep project settings such as ports and extensions.
2. If `.devcontainer/Dockerfile` is missing, run the installer once on this branch. Move every tool the project needs on the host (runtimes, compilers, linters, CLIs) into it. Do not change its `FROM` line; updates set the tag.
3. Add the project's build, test and run commands as tasks in `.vscode/tasks.json` and `.zed/tasks.json`, and its debug setups in `.vscode/launch.json` and `.zed/debug.json`. Use the same names in both editors.
4. Run `./agent rebuild`, then the project's checks with `./agent sh -c '<check command>'`.

## Check

`.devcontainer/Dockerfile` exists and `editor-check.sh` passes.

## In the PR

One line: dev container and editor configs, and the tools moved off the host. Note that editors need Docker or Podman.
