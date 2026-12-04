# agent-playbook sandbox: every agent tool lives here, nothing on the host (ADR 0016).
# Used by ./agent (Apple container or Docker) and by .devcontainer/ (Codespaces, VS Code).
# Versions are pinned. The weekly self-update bumps them by PR.
# Docker official image via the AWS public mirror (no Docker Hub rate limits).
FROM public.ecr.aws/docker/library/node:22-bookworm-slim

ARG CLAUDE_CODE_VERSION=2.1.336
ARG CODEX_VERSION=0.174.0
ARG OPENCODE_VERSION=1.19.6
ARG OPENSPEC_VERSION=2.3.0
ARG GITLEAKS_VERSION=8.28.0
ARG UID=1000
ARG GID=1000

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates curl git gh jq less openssh-client ripgrep procps tini unzip \
 && rm -rf /var/lib/apt/lists/*

RUN npm install -g --no-fund --no-audit \
      "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
      "@openai/codex@${CODEX_VERSION}" \
      "opencode-ai@${OPENCODE_VERSION}" \
      "@fission-ai/openspec@${OPENSPEC_VERSION}" \
 && npm cache clean --force

# Secret scanner (ADR 0034), from its pinned release.
RUN set -eu; arch="$(dpkg --print-architecture)"; case "$arch" in amd64) arch=x64 ;; esac; \
    curl -fsSL "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_${arch}.tar.gz" \
      | tar -xz -C /usr/local/bin gitleaks

# Non-root user. The node image already has uid/gid 1000 as "node"; reuse or remap it.
RUN set -eu; \
    if [ "$(id -u node)" != "$UID" ] || [ "$(id -g node)" != "$GID" ]; then \
      groupmod -o -g "$GID" node && usermod -o -u "$UID" -g "$GID" node; \
    fi; \
    mkdir -p /work && chown "$UID:$GID" /work /home/node; \
    git config --system --add safe.directory /work

ENV OPENSPEC_TELEMETRY=0 \
    DISABLE_AUTOUPDATER=1 \
    SHELL=/bin/bash

USER node
WORKDIR /work
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["bash"]
