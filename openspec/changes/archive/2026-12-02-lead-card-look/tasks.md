# Tasks

Branch `feature/lead-card-look`, pull request into `main`, commit type `feat`.

## 1. Tokens and state card

- [x] 1.1 Update `--good`, `--bad`, `--good-bg`, `--bad-bg` and add `--good-line`, `--bad-line`, light and dark (D1)
- [x] 1.2 `.lead.pos` / `.lead.neg`: card radius, state outline, no thick edge, padding (D2)

## 2. Inside the card

- [x] 2.1 Content parts at most 760 px, table at full width of that, roomier rows, regular weight, body-size headers (D3)
- [x] 2.2 Lists without row lines, body-size headings; sources with one line above (D3)
- [x] 2.3 Faint text in the state card uses `--muted` (D3)
- [x] 2.4 Text in the state card is tinted: `--good-fg`, `--good-muted`, `--bad-fg`, `--bad-muted`, light and dark (D3)

## 3. Launch configuration

- [x] 3.1 `.claude/launch.json` publishes on `${PORT:-8765}` (D4)

## 4. Tests and verification

- [x] 4.1 `StyleTest`: contrast of `--good`, `--bad`, `--fg`, `--muted` on the tints; state card keeps the radius and uses the line tokens
- [x] 4.2 `scripts/dev.sh test` passes
- [x] 4.3 Real run, page at wide and narrow width, light and dark
- [x] 4.4 Privacy scan, commit as `feat(page): ...`; push and open the pull request when the user authorizes it
- [x] 4.5 `scripts/dev.sh clean`

## Verification

- `scripts/dev.sh test`: 745 tests, no failures.
- Real run against the local PP, page in the browser at 1400 px light and 420 px dark: rounded card with the red
  outline on the stronger tint, content at most 760 px, table with regular-weight figures, lists without
  row lines, compact sources.
- Preview with 8765 held by another container: the app moved it to 8766 and the page showed.
- [x] 4.6 Tinted text: tests, real run, page check, commit and push to the pull request
- [x] 4.7 Saturated tints, lines and tinted text, light and dark (D1)
- [x] 4.8 Bold headline row and driver amounts (D5)
- [x] 4.9 Tests, real run, page check of the whole Overview, commit and push to the pull request
- [x] 4.10 Signals card: names regular, kind of signal as a label on the right (D6)
- [x] 4.11 Tests, real run, page check, commit and push to the pull request
