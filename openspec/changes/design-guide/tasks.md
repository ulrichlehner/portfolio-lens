## 1. Guide and tokens

- [x] 1.1 Point `AGENTS.md` "Page design" and the header of `Style.java` to the guide `openspec/specs/page-design/spec.md` (D1)
- [x] 1.2 Add `--faint` in light and dark, with a `StyleTest` that computes the contrast of all three levels on `--bg` and `--panel` (D4)
- [x] 1.3 Apply the emphasis levels: meta lines faint, labels and context lines muted, bold only for headings, figures and totals (D4)

## 2. Alignment

- [x] 2.1 Remove the outer padding of the first and last cells of tables in cards, and the indent of lists in cards (D2)
- [x] 2.2 Move start-of-row chevrons into the gutter for table rows and status lines, with the hover background reaching it (D3)
- [x] 2.3 Align group labels, Review row subjects, period rows, legends and the coverage list to the content edge
- [x] 2.4 Add `StyleTest` checks for the alignment and gutter rules, and update tests that match removed rules (D5)

## 3. Verification

- [x] 3.1 Run the measurement script in the browser for every view at 1440 and 800 px, in light and dark, and record that every block starts at offset 0
- [x] 3.2 Run `scripts/dev.sh test`
- [x] 3.3 Run `scripts/dev.sh clean`
