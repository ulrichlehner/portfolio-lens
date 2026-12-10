# Glossary

One term, one meaning. Agents use these words and no synonyms. Add project terms below.

| Term | Meaning | Do not use |
| --- | --- | --- |
| task | One unit of work with a goal, inputs and a done-when condition. | job, ticket, item |
| change | An OpenSpec change in `openspec/changes/<name>/`. | feature request, story |
| check | A command that proves something: test, lint, type check, build. | validation, verification step |
| blocker | Something that stops a workstream until a person acts. | issue, problem |
| PP | Portfolio Performance, the desktop app Lens reads from. | the app, the host app |
| run | One execution of `lens run`: read PP, call providers, write the page and `status.json`. | job run, sync |
| look-through | Fund holdings multiplied by each fund's company weights and added to direct holdings. | X-ray, decomposition |
| benchmark | The ETF the portfolio is compared with (`LENS_BENCHMARK`). | index, reference fund |
| comparison date | The last day both sides have prices; performance figures end on it. | as-of date, cut-off |
| signal | A measurement of a holding against a fixed rule. Never advice. | alert, warning, recommendation |
| plan | The person's own target mix (a tree of groups with targets, bands and maximums), limits and exit rules, kept in the browser. | strategy, portfolio model |
| step | A buy or a sell on "What should I do?" that a rule of the plan asks for; it names that rule. | recommendation, tip, signal |
| exit rule | A rule of the plan for a bet: trailing stop, stop loss, take profit or time limit. | stop signal, alert |
| provider | An external data source: Eulerpool (user's key) or GLEIF (public). | vendor, API |
| page | The generated `index.html`. | report, dashboard |
