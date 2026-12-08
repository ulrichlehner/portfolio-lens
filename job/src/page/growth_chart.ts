// Port of io.portfoliolens.page.GrowthChart: the growth of 100 in the lead card (change lead-chart-and-gold, D1, D4):
// one line each for the portfolio, the benchmark and gold, drawn on the server. The lines are an SVG stretched over the
// plot with strokes of constant width; the end values, the dates and the legend are HTML, so text keeps its size at any
// width. A table of the values is the text equivalent.
import type { GrowthPoint } from "../core/monthly_returns.ts";
import { escape as e, hint } from "./html.ts";
import { formatFixed } from "./java_format.ts";
import * as Texts from "./texts.ts";
import { Values } from "./values.ts";

/** The smallest distance of two end labels, in percent of the plot height. */
const LABEL_GAP = 11;

interface Series {
  readonly cls: string;
  readonly label: string;
  readonly value: (point: GrowthPoint) => number;
}

/** Distance from the top in percent of the plot height. */
const y = (value: number, min: number, max: number) => (max - value) / (max - min) * 100;

export function number(value: number): string {
  return formatFixed(value, 1);
}

const fmt = number;

export function html(points: readonly GrowthPoint[], goldLabel: string): string {
  if (points.length < 3) return "";
  const series: Series[] = [
    { cls: "port", label: Texts.GrowthPortfolio, value: (p) => p.portfolio },
    { cls: "bench", label: Texts.GrowthBenchmark, value: (p) => p.benchmark },
  ];
  if (points[0].gold != null) series.push({ cls: "gold", label: goldLabel, value: (p) => p.gold as number });

  let min = 100;
  let max = 100;
  for (const p of points) {
    for (const s of series) {
      min = Math.min(min, s.value(p));
      max = Math.max(max, s.value(p));
    }
  }
  const margin = Math.max((max - min) * 0.06, 0.5);
  min -= margin;
  max += margin;

  let out = `<figure class="growth"><figcaption>${e(Texts.GrowthTitle)}${hint(Texts.GrowthHint)}</figcaption>` +
    `<ul class="growth-legend">`;
  for (const s of series) out += `<li class="${s.cls}">${e(s.label)}</li>`;
  out += `</ul><div class="growth-plot"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none"` +
    ` aria-hidden="true" focusable="false">`;
  const base = y(100, min, max) * 10;
  out += `<line class="base" x1="0" x2="1000" y1="${fmt(base)}" y2="${fmt(base)}" vector-effect="non-scaling-stroke"/>`;
  // the portfolio last, so it is drawn on top
  for (let i = series.length - 1; i >= 0; i--) {
    const s = series[i];
    out += `<polyline class="${s.cls}" vector-effect="non-scaling-stroke" points="`;
    for (let k = 0; k < points.length; k++) {
      const x = 1000.0 * k / (points.length - 1);
      out += `${k === 0 ? "" : " "}${fmt(x)},${fmt(y(s.value(points[k]), min, max) * 10)}`;
    }
    out += `"/>`;
  }
  out += "</svg>";
  // end labels, moved apart so they do not overlap
  const last = points[points.length - 1];
  const ends: [number, number][] = series.map((s, i) => [i, y(s.value(last), min, max)]);
  ends.sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
  for (let i = 1; i < ends.length; i++) ends[i][1] = Math.max(ends[i][1], ends[i - 1][1] + LABEL_GAP);
  const overflow = ends[ends.length - 1][1] - 100;
  if (overflow > 0) { for (const end of ends) end[1] -= overflow; }
  for (const end of ends) {
    const s = series[end[0]];
    out += `<span class="growth-end ${s.cls}" style="top:${fmt(Math.max(0, end[1]))}%">` +
      `${e(number(s.value(last)))}</span>`;
  }
  out += `</div><div class="growth-axis"><span>${e(Values.Date.format(points[0].date))}</span><span>` +
    `${e(Values.Date.format(last.date))}</span></div>`;
  // the text equivalent (guide "Text equivalent")
  out += `<details class="growth-values"><summary>${e(Texts.GrowthValues)}</summary><table><thead><tr><th>` +
    `${e(Texts.GrowthDate)}</th>`;
  for (const s of series) out += `<th>${e(s.label)}</th>`;
  out += "</tr></thead><tbody>";
  for (const p of points) {
    out += `<tr><td>${e(Values.Date.format(p.date))}</td>`;
    for (const s of series) out += `<td>${e(number(s.value(p)))}</td>`;
    out += "</tr>";
  }
  return out + "</tbody></table></details></figure>";
}
