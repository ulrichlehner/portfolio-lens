# Tasks

## 1. App and build
- [x] 1.1 Create `web/` (Svelte 5, TypeScript, Vite), `scripts/dev.sh web` tasks and the CI job.
- [x] 1.2 Inline scripts, styles and fonts into one HTML file with the page data slot; verify "Opened from disk".
- [x] 1.3 Write `lens-next.html` from the job; pack the build into the jar; verify "No web build".

## 2. Design system
- [x] 2.1 Tokens from the approved design in `web/src/lib/tokens.css`, the accent separated from `--you`; verify contrast.
- [x] 2.2 `Num`, card, segmented control, theme switch and masthead components; verify "Theme".

## 3. How am I doing?
- [x] 3.1 Hero with headline, per year, level and scale; verify "Behind the benchmark" and "Benchmark by name".
- [x] 3.2 "How €100 grew" chart with axes, legend, end labels and readout; verify "Keyboard readout".
- [x] 3.3 Figures, "What made the gap", "Worth a look", coverage line; verify "Period change".

## 4. Checks and docs
- [x] 4.1 Playwright on the three synthetic fixtures, phone and desktop, light and dark; layout shift 0; axe-core clean.
- [x] 4.2 README, `docs/how-it-works.md`, `docs/configuration.md` and `docs/development.md` name the preview page; what's new entry is not needed (today's page unchanged).
- [x] 4.3 Full Java and web tests, secret scan, PR with screenshots on synthetic data only.
