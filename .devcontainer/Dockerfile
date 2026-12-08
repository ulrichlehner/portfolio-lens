# Dev environment for Portfolio Lens (playbook ADR 0035). Used by the dev container, ./agent,
# scripts/dev.sh and scripts/openspec. The playbook image brings the agent tools, gh, gitleaks,
# git, ripgrep, zsh and Starship; this file adds what Lens needs. Playbook updates change only
# the tag of the first FROM line.
FROM ghcr.io/ulrichlehner/agent-playbook/devcontainer:0.48.0

USER root

# Deno for the job in job/.
COPY --from=denoland/deno:bin-2.9.8 /deno /usr/local/bin/deno

# socat forwards the container's 127.0.0.1:5712 to Portfolio Performance on the host
# (.devcontainer/pp-forward.sh).
RUN apt-get update \
    && apt-get install -y --no-install-recommends socat \
    && rm -rf /var/lib/apt/lists/*

# OpenSpec at the version the generated skills were made with. Keep in sync with the skills
# (openspec update after upgrading); the playbook image ships a newer one.
ARG OPENSPEC_VERSION=1.14.3
RUN npm install -g --no-fund --no-audit "@fission-ai/openspec@${OPENSPEC_VERSION}" && npm cache clean --force

# Keep the host user's ids, so files in the project keep their owner (./agent passes them).
ARG UID=1000
ARG GID=1000
RUN agent-user "$UID" "$GID"
USER node
