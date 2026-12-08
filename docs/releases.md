# Releases

A release follows a merge into `main` that contains a feature, a fix or a breaking change. Releases
are published on the GitHub releases page of this repository; the latest release there is the newest
final release. A version such as `X.Y.Z-rc.N` is a prerelease for testing an integration. Each
release has two files:

- `portfolio-lens-<version>.tar.gz`
- `portfolio-lens-<version>.tar.gz.sha256`

Verify and unpack (Linux; on macOS use `shasum -a 256 -c`):

```bash
sha256sum -c portfolio-lens-<version>.tar.gz.sha256
tar -xzf portfolio-lens-<version>.tar.gz
```

The archive has one directory `portfolio-lens-<version>/` with `portfolio-lens.jar`, `lib/` (the
runtime library), `LICENSE` and `NOTICE` (the notice in the [README](../README.md#notice) and the third-party licenses). `lib/`
must stay next to the jar. The checksum detects damaged downloads; the archive is not signed.

What a program that runs a release, for example a container on a server, can rely on:

- It needs Java 21 or newer, tested on 21 and 25, for example the image `eclipse-temurin:25-jre`,
  and runs `java -jar portfolio-lens.jar check` and `java -jar portfolio-lens.jar run` as described in
  [Commands and exit statuses](configuration.md#commands-and-exit-statuses). The exit statuses are 0, 64, 69, 70,
  73 and 75.
- Configuration is only through the `LENS_*` settings in [Configuration](configuration.md), as
  environment variables or a `--config` file. Secrets are never passed as arguments.
- Provider data needs `LENS_EULERPOOL_API_KEY` and `LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true`;
  with the key alone, `check` fails with status 64.
- Portfolio Performance's REST API must be reachable at `127.0.0.1:5712` on the loopback interface
  of the process, so the container shares Portfolio Performance's network namespace or uses a
  forwarder that keeps the `Host` header.
- `LENS_OUTPUT_DIR` receives `index.html`, `lens-classic.html`, `lens-data.json` and `status.json`; monitor `status.json`. `LENS_CACHE_DIR`
  holds the cache and the run state. Both must be persistent directories. Only one run at a time
  uses a cache directory; a lock file guards it, and a second run exits with status 0.
- A release reads the cache of the previous release or rebuilds it by itself.

## Versions

Portfolio Lens uses [Semantic Versioning](https://semver.org/). Releases are tagged `vX.Y.Z`. The
commit types of a merged pull request decide the version: a breaking change raises the major
version, `feat` the minor version, `fix` and `perf` the patch version. The commands, settings, exit
statuses, `status.json` and the cache format are the interface the version number describes. Builds
made during development report `0.0.0-SNAPSHOT`. Details are in [AGENTS.md](../.agents/skills/versioning/SKILL.md).
