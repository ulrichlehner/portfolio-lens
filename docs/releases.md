# Releases

A release follows a merge into `main` that contains a feature, a fix or a breaking change. Releases
are published on the GitHub releases page of this repository; the latest release there is the newest
final release. A version such as `X.Y.Z-rc.N` is a prerelease for testing an integration. Each
release has one archive and one checksum file per platform (`<target>`):

| Target | Platform |
| :--- | :--- |
| `x86_64-unknown-linux-gnu` | Linux, Intel or AMD 64-bit |
| `aarch64-unknown-linux-gnu` | Linux, ARM 64-bit |
| `x86_64-apple-darwin` | macOS, Intel |
| `aarch64-apple-darwin` | macOS, Apple silicon |
| `x86_64-pc-windows-msvc` | Windows, 64-bit |

- `portfolio-lens-<version>-<target>.tar.gz`
- `portfolio-lens-<version>-<target>.tar.gz.sha256`

Verify and unpack (Linux; on macOS use `shasum -a 256 -c`):

```bash
sha256sum -c portfolio-lens-<version>-<target>.tar.gz.sha256
tar -xzf portfolio-lens-<version>-<target>.tar.gz
```

The archive has one directory `portfolio-lens-<version>-<target>/` with the executable `portfolio-lens`
(`portfolio-lens.exe` on Windows), `LICENSE` and `NOTICE` (the notice in the [README](../README.md#notice) and the
third-party licenses). The executable needs no Java or other runtime and carries the page. The checksum detects
damaged downloads; the archive is not signed.

On macOS the system blocks an unsigned download that a browser saved. Remove the flag once with
`xattr -d com.apple.quarantine portfolio-lens`, or download with `curl`, which does not set it.

What a program that runs a release, for example a container on a server, can rely on:

- It runs `portfolio-lens check` and `portfolio-lens run` as described in
  [Commands and exit statuses](configuration.md#commands-and-exit-statuses). The exit statuses are 0, 64, 69, 70,
  73 and 75. On Linux it needs glibc, so any common image works, for example `debian:bookworm-slim`;
  it needs no Java.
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
statuses, `status.json`, the cache format and the archive layout and command (`portfolio-lens check` and
`portfolio-lens run` in `portfolio-lens-<version>-<target>/`) are the interface the version number describes.
Builds made during development report `dev`. Details are in [AGENTS.md](../.agents/skills/versioning/SKILL.md).
