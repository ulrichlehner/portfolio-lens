#!/bin/sh
# Drops credential helpers that VS Code left in the login volume (agent-home) and that only work while VS Code is
# attached: a git helper that runs /tmp/vscode-remote-containers-<id>.js, and a Docker "credsStore" named
# dev-containers-<id>. In another editor (Zed) or ./agent, git pull then printed "Cannot find module" and asked for
# a GitHub username, and every image pull failed with "error getting credentials". VS Code adds fresh ones when it
# attaches. Runs at each dev container start (devcontainer.json postStartCommand). Never fails the start.
#
#   sh .agents/scripts/drop-stale-editor-helpers.sh
git config --global --get-regexp '^credential\..*helper$' 2>/dev/null | while read -r key value; do
  file="$(printf '%s\n' "$value" | grep -o '/tmp/vscode-remote-containers-[A-Za-z0-9-]*\.js' | head -n 1)"
  [ -n "$file" ] && [ ! -e "$file" ] || continue
  git config --global --fixed-value --unset-all "$key" "$value" && echo "Removed a stale VS Code git credential helper"
done
cfg="$HOME/.docker/config.json"
store="$(sed -n 's/.*"credsStore"[[:space:]]*:[[:space:]]*"\(dev-containers-[A-Za-z0-9-]*\)".*/\1/p' "$cfg" 2>/dev/null | head -n 1)"
if [ -n "$store" ] && ! command -v "docker-credential-$store" >/dev/null 2>&1; then
  sed -i '/"credsStore"[[:space:]]*:[[:space:]]*"dev-containers-/d' "$cfg" \
    && sed -i -e ':a' -e 'N' -e '$!ba' -e 's/,\([[:space:]]*}\)/\1/g' "$cfg" \
    && echo "Removed a stale VS Code Docker credential helper"
fi
exit 0
