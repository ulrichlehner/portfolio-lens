#!/usr/bin/env bash
# Runs Portfolio Lens builds and tests in Docker. Nothing is installed on the host.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# Tagged with the hash of the Dockerfile: a changed Dockerfile builds a new image.
IMAGE="portfolio-lens-dev:$( (sha256sum "$ROOT/.devcontainer/Dockerfile" 2>/dev/null || shasum -a 256 "$ROOT/.devcontainer/Dockerfile") | cut -c1-12)"
# The image runs as the user "node"; these containers run as root, as before, so the volumes
# (/deno-dir and /cache, created by root) stay writable.
AS_ROOT=(-u root -e HOME=/root)
# Deno's downloads (DENO_DIR).
VOLUME=portfolio-lens-deno
CACHE_VOLUME=portfolio-lens-cache
# The new page's packages live in a volume, so the host keeps no Linux-only binaries in web/node_modules.
WEB_VOLUME=portfolio-lens-web-modules

usage() {
    cat <<EOF
Usage: scripts/dev.sh <command>

  test [filter]      build the new page, then the job's tests (deno task test), optionally
                     only the tests whose name contains the filter, e.g. PageDataTest
  package            build the new page and compile the executable to dist/portfolio-lens
  web <task>         the new page in web/: check, test, build or demo (npm run <task>);
                     the browser tests (e2e) run in CI
  job <task>         the job in job/: check, test, coverage, types, map, compile or
                     up-to-date (deno task <task>)
  check [options]    build the new page, then check the configuration against Portfolio
                     Performance on this machine (lens check)
  run [options]      build the new page, then make one Lens run (lens run): writes the page
                     to scratch/out/index.html
                     Both read scratch/lens.env and keep the cache in the Docker
                     volume $CACHE_VOLUME; options go to Lens, e.g. --config <file>
  page               open scratch/out/index.html in the browser on the Mac; in the dev
                     container it is served on localhost:8765 and opened through VS Code
  serve              serve scratch/out on localhost:${PORT:-8765} until stopped; the Claude
                     app's browser pane starts it through .claude/launch.json
  shell              interactive shell in the container
  clean              delete the build output
  purge              clean, then remove the Docker image and volumes
EOF
}

image() {
    docker image inspect "$IMAGE" >/dev/null 2>&1 && return
    docker build -t "$IMAGE" "$ROOT/.devcontainer"
    # drop the images of older Dockerfiles: their tags are never used again (an image a container still uses stays)
    docker image ls portfolio-lens-dev --format '{{.Repository}}:{{.Tag}}' | grep -vx "$IMAGE" \
        | xargs -r docker image rm >/dev/null 2>&1 || true
}

# Runs a Deno task in job/; Deno keeps its downloads in a volume (DENO_DIR).
job_in_docker() {
    image
    docker run --rm "${AS_ROOT[@]}" -v "$VOLUME":/deno-dir -e DENO_DIR=/deno-dir -v "$ROOT":/src -w /src/job \
        "$IMAGE" deno task "$@"
}

# Runs npm in web/: installs the locked packages when the lock file changed, then the given task.
web_in_docker() {
    image
    docker run --rm "${AS_ROOT[@]}" -v "$WEB_VOLUME":/src/web/node_modules -v "$ROOT":/src -w /src/web "$IMAGE" sh -c \
        'cmp -s package-lock.json node_modules/.lens-lock || { npm ci --no-audit --no-fund && cp package-lock.json node_modules/.lens-lock; }; exec npm run "$@"' npm "$@"
}

cmd="${1:-}"
[ $# -gt 0 ] && shift

case "$cmd" in
    test)
        web_in_docker build
        if [ $# -gt 0 ]; then
            job_in_docker test --filter "$1"
        else
            job_in_docker test
        fi
        ;;
    package)
        web_in_docker build
        # the executable of this machine's Linux architecture, as a container builds it
        image
        mkdir -p "$ROOT/dist"
        docker run --rm "${AS_ROOT[@]}" -v "$VOLUME":/deno-dir -e DENO_DIR=/deno-dir -v "$ROOT":/src -w /src/job \
            "$IMAGE" sh -c 'case "$(uname -m)" in aarch64|arm64) t=aarch64-unknown-linux-gnu;; *) t=x86_64-unknown-linux-gnu;; esac
                exec deno task compile --target "$t" --version dev --output ../dist/portfolio-lens'
        ;;
    job)
        [ $# -gt 0 ] || { echo "Name a task: check, test, coverage, types, map, baseline or up-to-date" >&2; exit 1; }
        job_in_docker "$@"
        ;;
    web)
        [ $# -gt 0 ] || { echo "Name a task: check, test, build or demo" >&2; exit 1; }
        web_in_docker "$@"
        ;;
    check|run)
        web_in_docker build >/dev/null
        image
        env_file=()
        [ -f "$ROOT/scratch/lens.env" ] && env_file=(--env-file "$ROOT/scratch/lens.env")
        mkdir -p "$ROOT/scratch/out"
        tty=()
        [ -t 0 ] && [ -t 1 ] && tty=(-it)
        # PP only answers loopback requests: pp-forward.sh listens on the container's
        # 127.0.0.1:5712 and forwards to the host, so Lens keeps a loopback Host header.
        docker run --rm "${AS_ROOT[@]}" ${tty[@]+"${tty[@]}"} ${env_file[@]+"${env_file[@]}"} \
            -v "$CACHE_VOLUME":/cache -v "$VOLUME":/deno-dir -e DENO_DIR=/deno-dir -v "$ROOT":/src -w /src \
            -e LENS_CACHE_DIR=/cache -e LENS_OUTPUT_DIR=/src/scratch/out \
            "$IMAGE" sh -c '.devcontainer/pp-forward.sh & sleep 0.3; exec deno run --config job/deno.json --allow-env=LENS_*,HOME,USERPROFILE,XDG_CACHE_HOME --allow-net --allow-read --allow-write job/src/main.ts "$@"' lens "$cmd" "$@"
        ;;
    page)
        page="$ROOT/scratch/out/index.html"
        [ -f "$page" ] || { echo "No page yet: run scripts/dev.sh run first" >&2; exit 1; }
        if command -v open >/dev/null 2>&1; then
            open "$page"
        elif [ -n "${BROWSER:-}" ]; then
            # Dev container: VS Code sets BROWSER to a helper that opens a link on the Mac. It
            # does not open file:// links there, but it forwards a localhost port, so the page
            # is served inside the container (loopback only) and opened through that port.
            port="${LENS_PAGE_PORT:-8765}"
            url="http://127.0.0.1:$port/index.html"
            if ! curl -fs -o /dev/null "$url"; then
                nohup deno run --allow-net --allow-read "$ROOT/scripts/serve-page.ts" "$ROOT/scratch/out" "$port" 127.0.0.1 >/tmp/lens-page.log 2>&1 &
                for _ in 1 2 3 4 5 6 7 8 9 10; do curl -fs -o /dev/null "$url" && break; sleep 0.5; done
                curl -fs -o /dev/null "$url" || { echo "Could not serve the page, see /tmp/lens-page.log" >&2; exit 1; }
            fi
            "$BROWSER" "http://localhost:$port/index.html"
        else
            echo "Open $page in a browser"
        fi
        ;;
    serve)
        # The image name carries the Dockerfile's hash, so the launch entry cannot name it itself.
        [ -f "$ROOT/scratch/out/index.html" ] || { echo "No page yet: run scripts/dev.sh run first" >&2; exit 1; }
        image
        port="${PORT:-8765}"
        docker rm -f lens-page >/dev/null 2>&1 || true
        exec docker run --rm --name lens-page -p "127.0.0.1:$port:8765" -v "$ROOT/scratch/out":/page:ro \
            -v "$ROOT/scripts":/scripts:ro "$IMAGE" deno run --allow-net --allow-read /scripts/serve-page.ts /page 8765 0.0.0.0
        ;;
    shell)
        image
        tty=()
        [ -t 0 ] && [ -t 1 ] && tty=(-it)
        docker run --rm "${AS_ROOT[@]}" ${tty[@]+"${tty[@]}"} -v "$VOLUME":/deno-dir -e DENO_DIR=/deno-dir -v "$ROOT":/src -w /src "$IMAGE" bash
        ;;
    clean)
        # target/ is the output of the former Maven build
        rm -rf "$ROOT/dist" "$ROOT/job/coverage" "$ROOT/web/build" "$ROOT/target"
        ;;
    purge)
        rm -rf "$ROOT/dist" "$ROOT/job/coverage" "$ROOT/web/build" "$ROOT/target"
        for id in $(docker image ls -q portfolio-lens-dev | sort -u); do docker image rm -f "$id" >/dev/null || true; done
        docker volume rm "$VOLUME" 2>/dev/null || true
        docker volume rm "$CACHE_VOLUME" 2>/dev/null || true
        docker volume rm "$WEB_VOLUME" 2>/dev/null || true
        docker volume rm portfolio-lens-m2 2>/dev/null || true # the Maven cache of the former Java build
        ;;
    ""|-h|--help|help)
        usage
        ;;
    *)
        echo "Unknown command: $cmd" >&2
        usage >&2
        exit 1
        ;;
esac
