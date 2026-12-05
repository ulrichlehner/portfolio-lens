---
name: dev-tooling
description: Optional guide. Put every dev tool of the project in the dev container, and give VS Code and Zed the same tasks and debug configs. Use when the guide is adopted or chosen, when you add a tool, build, test or run command, and when a tool is missing on the host.
---

# Dev tooling

Nothing is installed on the host. Every dev tool runs in the dev container, and both editors offer the same commands (ADR 0035). This is a guide: it applies only when the project adopted it (`guides` skill).

## Rules

1. Put every dev tool (runtimes, compilers, linters, CLIs) in `.devcontainer/Dockerfile`. Never on the host. Do not change its `FROM` line; playbook updates set the tag.
2. Run commands in the container: `./agent sh -c '<command>'`. After a change to the Dockerfile: `./agent rebuild`.
3. Give VS Code and Zed the same commands: tasks in `.vscode/tasks.json` and `.zed/tasks.json`, debug configs in `.vscode/launch.json` and `.zed/debug.json`, with the same names. `sh .agents/scripts/editor-check.sh` compares them.
4. Each task calls one script or command. Add build, test and run tasks for the stack.

## Adopt

1. If `.devcontainer/devcontainer.json` still builds `../.agents/sandbox`, replace it with the playbook's `kit/.devcontainer/devcontainer.json`. Keep project settings such as ports and extensions.
2. Copy the editor templates that are missing from `.agents/skills/dev-tooling/templates/` (`vscode/` to `.vscode/`, `zed/` to `.zed/`). Never overwrite a project file.
3. Move every tool the project needs on the host into `.devcontainer/Dockerfile`.
4. Add the project's build, test and run commands as tasks, and its debug setups, in both editors.
5. Run `./agent rebuild`, then the project's checks in the container. The guide's check: `.devcontainer/Dockerfile` and both task files exist, and `editor-check.sh` passes.

In the PR: one line on the tools moved off the host and the editor configs. Note that editors need Docker or Podman.
