# Design: Shorten long lists

## Decisions

### D1. Ten rows, then a button
Ten rows answer the view's question; a button with the full count says how much more there is. A list of up to 12
rows shows all, so a button never hides only one or two rows. The button sits under the table at the content edge.

### D2. The order decides the top
"Every holding" shows the first ten of its current sort (biggest effect or biggest holdings). "Your bets" keeps the
core row first and then the bets by the size of their difference, as now.

### D3. No layout shift
Opening and closing follow a click, so the browser does not count them as layout shifts. A period change pads to the
largest number of rows shown in any period: ten while closed, all while open.
