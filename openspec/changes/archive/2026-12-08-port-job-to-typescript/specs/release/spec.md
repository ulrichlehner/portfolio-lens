## MODIFIED Requirements

### Requirement: Tested build
The release workflow SHALL run the same build and tests as CI (`deno task check`, `deno task test`, `deno task coverage` and `deno task up-to-date` for the TypeScript job, and the build of the new page with Node.js 22) and SHALL fail when any of them fails.

#### Scenario: Failing test
- **WHEN** a test fails on the tagged commit
- **THEN** no archive is published.

### Requirement: Release archive
A release SHALL attach one archive `portfolio-lens-<version>-<target>.tar.gz` for each of the targets `x86_64-unknown-linux-gnu`, `aarch64-unknown-linux-gnu`, `x86_64-apple-darwin`, `aarch64-apple-darwin` and `x86_64-pc-windows-msvc`, each with one top-level directory `portfolio-lens-<version>-<target>/` containing the executable `portfolio-lens` (`portfolio-lens.exe` for Windows), `LICENSE` and a `NOTICE` with the README notice and the third-party licenses, and SHALL attach `portfolio-lens-<version>-<target>.tar.gz.sha256` for each archive in `sha256sum` format.

#### Scenario: Verify and run
- **WHEN** a consumer downloads both files, runs `sha256sum -c` and unpacks the archive
- **THEN** the checksum matches, and `portfolio-lens check` runs without a Java or other runtime and reports the release version.

### Requirement: Release notes and prereleases
The release notes SHALL contain the version, the notice from the README, the checksums of the archives, a statement that no runtime is needed and, for a release on merge, the subjects of the releasable commits since the previous final release. A release for a `-rc.N` tag SHALL be marked as a prerelease; a release for `vX.Y.Z` SHALL NOT.

#### Scenario: Release candidate
- **WHEN** the tag `v1.0.0-rc.1` is released
- **THEN** the GitHub release is marked as a prerelease and its notes contain the notice.

#### Scenario: Changes of a release on merge
- **WHEN** a release on merge contains one `feat` and one `fix` commit and three `docs` commits
- **THEN** its notes list the subjects of the `feat` and the `fix` commit and not those of the `docs` commits.

### Requirement: Dry run without publishing
The workflow SHALL support a manual run on any branch that builds and tests, creates the archive and checksum, and uploads them as a workflow artifact, without creating a tag or a release. Its version SHALL be the version that a merge of that branch would release, or the next patch version when no release would be due, with the suffix `-SNAPSHOT`.

#### Scenario: Manual run on a branch
- **WHEN** the workflow is started manually on a branch that adds a `feat` commit to `main`, whose last final release is `v1.1.0`
- **THEN** a workflow artifact with the archives `portfolio-lens-1.2.0-SNAPSHOT-<target>.tar.gz` for all five targets and their checksums exist, and the repository has no new tag or release.

### Requirement: Consumer contract
The README, or a page in `docs/` that the README links, SHALL document what a consumer of a release archive relies on: checksum verification, an executable that needs no runtime (on Linux glibc, so any common glibc image works), the `check` and `run` commands, exit statuses, `status.json` in the output directory, configuration through `LENS_*` settings only, `LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true` for provider data, loopback access to Portfolio Performance on `127.0.0.1:5712`, and persistent cache and output directories.

#### Scenario: Container on the server
- **WHEN** an infrastructure repository runs a release in a container with a glibc Linux image that shares Portfolio Performance's network namespace
- **THEN** the README and the docs it links state every setting, path, exit status and file it needs, without reference to the Lens source code.

### Requirement: Version as build input
The version SHALL be passed to the build by the workflow and SHALL NOT be stored in a file of the repository: the workflow passes it to `deno task compile`, which sets it in `job/src/version.ts` for the compile only. The archive name, its top-level directory and the version that Lens reports SHALL equal the released version. A build without a given version SHALL have the version `dev`.

#### Scenario: Released archive
- **WHEN** the release `v1.1.0` is published
- **THEN** the archives are `portfolio-lens-1.1.0-<target>.tar.gz` and `portfolio-lens check` reports the version `1.1.0`.

#### Scenario: Local build
- **WHEN** a developer builds without giving a version
- **THEN** Lens reports the version `dev` in its log and in the page footer.
