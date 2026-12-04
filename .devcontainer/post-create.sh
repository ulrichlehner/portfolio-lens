#!/bin/sh
# Dev container setup, run once by VS Code after the container is created. Safe to run again.
# The shell (zsh, Starship, history) comes from the playbook image and .devcontainer/zshrc.local.
set -e

# OpenSpec completions: writes ~/.zsh/completions/_openspec and a marked block in ~/.zshrc.
openspec completion install zsh >/dev/null

# GitHub's host keys, so the first fetch over SSH does not stop at a prompt.
if ! grep -q '^github.com ' /etc/ssh/ssh_known_hosts 2>/dev/null; then
  mkdir -p /etc/ssh
  ssh-keyscan -t ed25519,ecdsa,rsa github.com 2>/dev/null >> /etc/ssh/ssh_known_hosts
fi

if ! gh auth status >/dev/null 2>&1; then
  echo "gh is not logged in yet: run 'gh auth login' once. The login is kept in the"
  echo "devcontainer-gh-config volume for every dev container on this machine."
fi
