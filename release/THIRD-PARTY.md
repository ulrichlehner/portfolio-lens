# Third-party software in the release archive

The runtime libraries in `lib/` of a release archive. The release workflow fails when a jar in
`target/lib/` is not named here, so a new or updated dependency must be listed in the same pull
request.

| File | Project | License |
| :--- | :--- | :--- |
| `gson-2.15.0.jar` | Gson, https://github.com/google/gson | Apache License 2.0 |
| `error_prone_annotations-2.50.0.jar` | Error Prone annotations (dependency of Gson), https://github.com/google/error-prone | Apache License 2.0 |

## Inside the new page

`lens-next.html` carries the following code and fonts, compiled into the page by the build of `web/`.

| Part | Project | License |
| :--- | :--- | :--- |
| Svelte runtime | Svelte, https://github.com/sveltejs/svelte | MIT |
| d3-scale, d3-shape, d3-array, d3-color, d3-format, d3-interpolate, d3-path, d3-time, d3-time-format, internmap | D3, https://github.com/d3 | ISC |
| Syne | Syne, https://github.com/bonjour-monde/syne-typeface, via Fontsource | SIL Open Font License 1.1 |
| Schibsted Grotesk | Schibsted Grotesk, https://github.com/schibsted/schibsted-grotesk, via Fontsource | SIL Open Font License 1.1 |
