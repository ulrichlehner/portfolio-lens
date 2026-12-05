# Tasks

## 1. Branch

- [x] 1.1 Work on the branch `refactor/name-ui-tokens` from `main`; verify with `git branch --show-current`.

## 2. Spec

- [x] 2.1 Add the new token groups and the breakpoints to the page design spec (delta in this change); verify with
  `scripts/openspec validate name-ui-tokens`.

## 3. Name what exists

- [x] 3.1 Add `--dur-1`, `--ease`, `--z-*`, `--font`, `--font-mono`, `--lh-*`, `--w-page`, `--w-hint` and `--tm-halo`
  (light and dark) to `Style.java` and use them in place of the raw values; verify with `StyleTest`.
- [x] 3.2 Make `StyleTest` reject `rgba()`, `hsl()` and `hsla()` outside the token blocks; verify it passes.

## 4. Spacing to tokens

- [x] 4.1 Replace margin, padding and gap values of 4, 8, 16 and 32 px with `--sp-1` to `--sp-4`; update the CSS
  strings that tests look for; verify with `scripts/dev.sh test`.

## 5. Treemap colours as tokens

- [x] 5.1 Give each tile its direct share (`--d`, 5 % steps) in Java and in the page script, mix the fill in CSS from
  `--c-direct` and `--c-indirect`, and draw the legend from the same tokens; verify with `ChartColorsTest` and
  `TreemapParityTest`.

## 6. No visible change

- [x] 6.1 Compare synthetic pages before and after (`PageSmokeTest`, `LargePortfolioTest` with `-Dlens.demo`) in a
  browser in Docker: computed styles of every element equal, and screenshots at 375 px and desktop width, light and
  dark, differ by at most one unit per colour channel.

## 7. Docs and pull request

- [x] 7.1 Mark steps 1-3 done in `docs/design-system.md`; no README change (nothing users notice).
- [x] 7.2 Run the secret scan on the diff, then open a pull request into `main` with a `refactor:` title.
