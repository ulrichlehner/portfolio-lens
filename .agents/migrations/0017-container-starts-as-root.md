---
id: 0017
title: Dev container starts as root, editors stay node
check: grep -q '"containerUser"[[:space:]]*:[[:space:]]*"root"' .devcontainer/devcontainer.json
---

# 0017 Dev container starts as root, editors stay node

The `docker-outside-of-docker` feature gives the user `node` the host's Docker socket in a start script that needs `sudo` or root. The playbook image has no `sudo`, so in VS Code the socket stayed closed. CI hid it, because the testing skill opened the socket with an extra `chmod` step. Now the container starts as root (`"containerUser": "root"`). Editors, terminals and `./agent` still run as `node`.

## Do

1. In `.devcontainer/devcontainer.json`, add `"containerUser": "root"` below `"remoteUser": "node"`.
2. Remove workarounds for the closed socket: a `--group-add` in `runArgs`, and a `chmod` of `/var/run/docker.sock` before `devcontainers/ci` in CI.
3. Start the container the way the editor does and run the checks (`verify` skill). If the project uses Docker from the container, run `docker ps` there too.

## Check

`devcontainer.json` sets `"containerUser": "root"`.

## In the PR

One line: the dev container starts as root, so the host's Docker works in VS Code and CI without workarounds.
