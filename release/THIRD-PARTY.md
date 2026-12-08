# Third-party software in the release archive

The executable `portfolio-lens` carries the Deno runtime and the packages of the job. The release workflow fails
when a package in the module graph of `job/src/main.ts` is not named here, so a new or updated dependency must be
listed in the same pull request, with its version.

## Runtime

| Part | Project | License |
| :--- | :--- | :--- |
| Deno runtime | Deno, https://github.com/denoland/deno | MIT |

The runtime also contains V8, https://github.com/v8/v8 (BSD 3-Clause), and other components under their own
licenses. They are listed in the repository of Deno.

## Packages of the job

| Package | Project | License |
| :--- | :--- | :--- |
| `decimal.js@10.6.0` | decimal.js, https://github.com/MikeMcl/decimal.js | MIT |

## Inside the new page

`index.html` carries the following code and fonts, compiled into the page by the build of `web/`.

| Part | Project | License |
| :--- | :--- | :--- |
| Svelte runtime | Svelte, https://github.com/sveltejs/svelte | MIT |
| d3-scale, d3-shape, d3-array, d3-color, d3-format, d3-interpolate, d3-path, d3-time, d3-time-format, internmap | D3, https://github.com/d3 | ISC |
| Syne | Syne, https://github.com/bonjour-monde/syne-typeface, via Fontsource | SIL Open Font License 1.1 |
| Schibsted Grotesk | Schibsted Grotesk, https://github.com/schibsted/schibsted-grotesk, via Fontsource | SIL Open Font License 1.1 |
