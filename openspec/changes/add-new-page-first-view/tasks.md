# Tasks

## 1. Data
- [ ] 1.1 Add the gap level per period to the page data, schema 1.1.0; update the golden files; verify "Clear gap".

## 2. App and build
- [ ] 2.1 Create `web/` (SvelteKit, Svelte 5, TypeScript, adapter-static), `scripts/dev.sh web` tasks and the CI job.
- [ ] 2.2 Inline scripts, styles and fonts into one HTML file with the page data slot; verify "Opened from disk".
- [ ] 2.3 Write `lens-next.html` from the job; pack the build into the jar; verify "No web build".

## 3. Design system
- [ ] 3.1 Tokens from the approved design in `web/src/lib/tokens.css`, the accent separated from `--you`; verify contrast.
- [ ] 3.2 `Num`, card, segmented control, theme switch and masthead components; verify "Theme".

## 4. How am I doing?
- [ ] 4.1 Hero with headline, per year, level and scale; verify "Behind the benchmark" and "Benchmark by name".
- [ ] 4.2 "How €100 grew" chart with axes, legend, end labels and readout; verify "Keyboard readout".
- [ ] 4.3 Figures, "What made the gap", "Worth a look", coverage line; verify "Period change".

## 5. Checks and docs
- [ ] 5.1 Playwright on the three synthetic fixtures, phone and desktop, light and dark; layout shift 0; axe-core clean.
- [ ] 5.2 README and `docs/how-it-works.md` name the preview page; what's new entry is not needed (today's page unchanged).
- [ ] 5.3 Full Java and web tests, secret scan, PR with screenshots on synthetic data only.
