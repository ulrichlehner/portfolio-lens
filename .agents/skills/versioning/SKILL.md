---
name: versioning
description: How Portfolio Lens versions and releases - SemVer from commit types, release candidates, dry runs, the public interface. Use before choosing a commit type or PR title, and before any release or tag.
---

# Versioning and releases

Portfolio Lens follows [Semantic Versioning 2.0.0](https://semver.org/).

- The version is not stored in `pom.xml`. It holds `<version>${revision}</version>` with the default
  `0.0.0-SNAPSHOT`, and the release workflow passes the version as `-Drevision`. The latest release
  tag is the version. A build without the parameter, such as `scripts/dev.sh`, reports
  `0.0.0-SNAPSHOT` in the log and in the page footer.
- A push to `main`, which is a merged pull request, publishes `vMAJOR.MINOR.PATCH` when the commits
  since the last final release tag contain a `feat`, a `fix`, a `perf` or a breaking change. The
  workflow creates the tag on the merged commit together with the GitHub release. A breaking change
  (`!` after the type or scope, or a `BREAKING CHANGE:` footer) raises MAJOR, `feat` MINOR, `fix`
  and `perf` PATCH. The highest applies once. `docs`, `chore`, `test`, `ci`, `refactor`, `build` and
  `style` release nothing. Release candidate tags do not count as the last release.
- The commit type therefore decides whether and how a merge releases. With squash merge, the PR title is the commit, so choose the PR title with the same care. Choose it truthfully: a `feat`
  or `fix` on `main` is published at once, so `main` must be releasable at any time.
  A change to what the page shows or does, or to any other shipped behaviour, is a `feat` or a
  `fix`, also when the look is not part of the public interface (that only means such a change is
  never breaking). `style` is for code formatting that changes no behaviour. `refactor` changes no
  behaviour either. When a change is user-visible, do not type it `style` or `refactor`: the merge
  would release nothing. The CI job "Release preview" shows the outcome in every pull request and
  warns when shipped code (`src/main`, `pom.xml`, `release/`) changes without a releasable commit.
  A commit already on `main` cannot be retyped. Fix it with an empty `feat` or `fix` commit that
  names the commit it releases.
- A release candidate is a tag `vMAJOR.MINOR.PATCH-rc.N`, for example `v1.1.0-rc.1`, pushed by hand
  on a commit on `main`. It is published as a prerelease for testing an integration. A final tag
  `vMAJOR.MINOR.PATCH` pushed by hand on `main` is published as well. A tag on a commit outside
  `main` fails.
- A manual run of `.github/workflows/release.yml` on any branch is a dry run. It builds the archive
  of the version a merge would release, or of the next patch version, with the suffix `-SNAPSHOT`,
  and creates no tag and no release.
- There are no version commits: no `chore(release)` commits and no `-SNAPSHOT` commits.
- A release runs the tests and publishes `portfolio-lens-<version>.tar.gz` with a `.sha256` file.
  Every jar in `target/lib/` must be listed in `release/THIRD-PARTY.md`, and the README section
  "Notice" is copied into the archive and the release notes, so keep both.
- The public interface that the version describes: the `lens` commands and options, the `LENS_*`
  settings and their meaning, the exit statuses, the fields of `status.json`, and the cache and
  state in `LENS_CACHE_DIR` (a release must read the data of the previous release or rebuild it by
  itself). The look of `index.html` is not part of it.
- MAJOR: an incompatible change of that interface. MINOR: new functionality that stays compatible.
  PATCH: compatible fixes. Name an interface change in the commit body and in the pull request.

