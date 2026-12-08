// Port of io.portfoliolens.page.ChartColors: the colours of the company charts, `--c-direct` (green) for value held
// directly and `--c-indirect` (blue) for value held through funds. A treemap tile blends between them by the direct
// part of its company: the tile carries that part as `--d`, and the stylesheet mixes the two tokens with it, so the
// colours live only on `:root`.

/** The direct part of a company in percent, in 20 steps of 5, clamped to 0 to 100. */
export function directPercent(directFraction: number): number {
  const clamped = Math.max(0, Math.min(1, directFraction));
  // parity: Math.round of NaN is 0 in Java
  return Number.isNaN(clamped) ? 0 : Math.round(clamped * 20) * 5;
}

/** The style attribute value of a treemap tile. */
export function tileStyle(directFraction: number): string {
  return `--d:${directPercent(directFraction)}%`;
}
