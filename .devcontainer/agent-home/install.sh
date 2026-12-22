#!/bin/sh
# Installs agent-start, the start step of this local feature (devcontainer-feature.json "entrypoint"). It runs as
# root at each start, also in Zed, which runs only features' start steps and ignores the image's own.
# 1. On a host whose user is not the image's uid (Linux), node takes the owner of the project folder, so the project
#    stays writable. This replaces the editor's updateRemoteUserUID, which is off: Zed remaps even on macOS, where
#    ./agent keeps 1000, and the shared login volume then flipped owners at each start.
# 2. agent-home-init hands the login volume to node.
set -eu
cat > /usr/local/bin/agent-start <<'SCRIPT'
#!/bin/sh
# agent-start: start step of the dev container (.devcontainer/agent-home). Runs as root; never fails the start.
ws="${AGENT_WORKSPACE:-}"
if [ "$(id -u)" = 0 ] && [ -n "$ws" ] && [ -d "$ws" ] && id node >/dev/null 2>&1; then
  wuid="$(stat -c %u "$ws")"; wgid="$(stat -c %g "$ws")"
  if [ "$wuid" != 0 ] && [ "$wuid" != "$(id -u node)" ] && ! su -s /bin/sh node -c "test -w '$ws'" 2>/dev/null; then
    agent-user "$wuid" "$wgid" >/dev/null 2>&1 || true
  fi
fi
[ -x /usr/local/bin/agent-home-init ] && /usr/local/bin/agent-home-init
exit 0
SCRIPT
chmod 755 /usr/local/bin/agent-start
