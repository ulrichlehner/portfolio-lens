<script lang="ts">
  import { line } from 'd3-shape';
  import type { GrowthPoint } from '../lib/data';
  import { scales, xTicks } from '../lib/chart';
  import { day, month, money } from '../lib/format';
  import Num from './Num.svelte';

  // How €100 grew: the portfolio, the benchmark and gold, month by month, with axes, end labels and a readout that
  // follows the pointer or the arrow keys.
  let { points, benchmark, gold, currency }: { points: GrowthPoint[]; benchmark: string; gold: string | null; currency: string } = $props();

  let width = $state(0);
  let active = $state<number | null>(null);
  const tall = $derived(width < 560);
  const height = $derived(Math.round(width * (tall ? 0.78 : 0.5)));
  const pad = $derived({ l: 52, r: tall ? 12 : 150, t: 12, b: 28 });
  const s = $derived(scales(points, width || 1, height || 1, pad));
  const hasGold = $derived(gold !== null && points.every((p) => p.gold != null));
  const path = (key: 'portfolio' | 'benchmark' | 'gold') =>
    line<GrowthPoint>()
      .x((_, i) => s.x(i))
      .y((p) => s.y((p[key] as number) ?? 100))(points) ?? '';
  const last = $derived(points[points.length - 1]);
  const series = $derived([
    { key: 'portfolio' as const, name: 'Your portfolio', cls: 'you' },
    { key: 'benchmark' as const, name: benchmark, cls: 'bench' },
    ...(hasGold ? [{ key: 'gold' as const, name: gold!, cls: 'gold' }] : [])
  ]);
  // end labels: spread so they never overlap
  const ends = $derived.by(() => {
    const items = series.map((sr) => ({ ...sr, y: s.y(last[sr.key] as number), value: last[sr.key] as number }));
    const sorted = [...items].sort((a, b) => a.y - b.y);
    for (let i = 1; i < sorted.length; i++) if (sorted[i].y - sorted[i - 1].y < 34) sorted[i].y = sorted[i - 1].y + 34;
    return items;
  });
  const sym = (v: number) => money(v, currency, { decimals: 0 });
  const label = $derived(
    `How ${sym(100)} grew from ${day(points[0].date)} to ${day(last.date)}: ` +
      series.map((sr) => `${sr.name} ${money(last[sr.key] as number, currency)}`).join(', ')
  );

  const valueText = (i: number) =>
    `${day(points[i].date)}: ` + series.map((sr) => `${sr.name} ${money(points[i][sr.key] as number, currency)}`).join(', ');

  function move(event: PointerEvent) {
    const rect = (event.currentTarget as SVGElement).getBoundingClientRect();
    const i = Math.round(s.x.invert(((event.clientX - rect.left) / rect.width) * width));
    active = Math.max(0, Math.min(points.length - 1, i));
  }
  function key(event: KeyboardEvent) {
    const i = active ?? points.length - 1;
    if (event.key === 'ArrowLeft') active = Math.max(0, i - 1);
    else if (event.key === 'ArrowRight') active = Math.min(points.length - 1, i + 1);
    else if (event.key === 'Home') active = 0;
    else if (event.key === 'End') active = points.length - 1;
    else if (event.key === 'Escape') active = null;
    else return;
    event.preventDefault();
  }
</script>

<figure class="card s7">
  <figcaption>
    <span class="title"><span class="card-title">How {sym(100)} grew</span><span class="sub">Value of {sym(100)} put in at the start, month by month</span></span>
    <span class="legend">
      {#each series as sr}<span><i class="key {sr.cls}"></i>{sr.name}</span>{/each}
    </span>
  </figcaption>
  <div
    class="plot"
    class:tall
    bind:clientWidth={width}
    tabindex="0"
    role="slider"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={points.length - 1}
    aria-valuenow={active ?? points.length - 1}
    aria-valuetext={valueText(active ?? points.length - 1)}
    onkeydown={key}
    onblur={() => (active = null)}
  >
    {#if width > 0}
      <svg viewBox="0 0 {width} {height}" onpointermove={move} onpointerleave={() => (active = null)} aria-hidden="true">
        {#each s.ticks as t}
          <line class="grid" class:start={t === 100} x1={pad.l} x2={width - pad.r} y1={s.y(t)} y2={s.y(t)} />
          <text class="tick" x={pad.l - 8} y={s.y(t)} text-anchor="end" dominant-baseline="middle">{sym(t)}</text>
        {/each}
        <line class="axis" x1={pad.l} x2={width - pad.r} y1={height - pad.b} y2={height - pad.b} />
        {#each xTicks(points, width - pad.l - pad.r) as i}
          <line class="axis" x1={s.x(i)} x2={s.x(i)} y1={height - pad.b} y2={height - pad.b + 5} />
          <text class="tick" x={s.x(i)} y={height - pad.b + 18} text-anchor="middle">{month(points[i].date)}</text>
        {/each}
        {#if hasGold}<path class="line gold" d={path('gold')} />{/if}
        <path class="line bench" d={path('benchmark')} />
        <path class="line you" d={path('portfolio')} />
        {#each ends as e}
          <circle class="dot {e.cls}" cx={s.x(points.length - 1)} cy={s.y(e.value)} r="4" />
          {#if !tall}
            <text class="end" x={width - pad.r + 10} y={e.y - 7}>{e.name.length > 22 ? e.name.slice(0, 21) + '…' : e.name}</text>
            <text class="end value" x={width - pad.r + 10} y={e.y + 9}>{money(e.value, currency)}</text>
          {/if}
        {/each}
        {#if active !== null}
          <line class="cursor" x1={s.x(active)} x2={s.x(active)} y1={pad.t} y2={height - pad.b} />
          {#each series as sr}<circle class="dot {sr.cls}" cx={s.x(active)} cy={s.y(points[active][sr.key] as number)} r="4.5" />{/each}
        {/if}
      </svg>
    {/if}
  </div>
  <div class="readout" class:tall aria-live="polite">
    {#if active !== null || tall}
      {@const at = active ?? points.length - 1}
      <span class="date">{active === null ? 'Today' : day(points[at].date)}</span>
      {#each series as sr}<span class="row"><i class="key {sr.cls}"></i><span class="name" title={sr.name}>{sr.name}</span> <strong><Num text={money(points[at][sr.key] as number, currency)} /></strong></span>{/each}
    {:else}
      <span class="hint">Point at the chart, or focus it and use the arrow keys, to read a month.</span>
    {/if}
  </div>
</figure>

<style>
  figure {
    margin: 0;
    padding: var(--pad) var(--pad) 16px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  figcaption {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .title {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .sub {
    font-size: var(--fs-small);
    color: var(--ink-3);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .legend span,
  .readout span {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }
  .key {
    display: inline-block;
    width: 18px;
    height: 3px;
    border-radius: 2px;
  }
  .key.you {
    background: var(--you);
  }
  .key.bench {
    height: 2px;
    background: var(--bench);
  }
  .key.gold {
    height: 0;
    border-top: 2px dashed var(--gold);
  }
  .plot {
    position: relative;
    width: 100%;
    aspect-ratio: 2 / 1;
    border-radius: 4px;
  }
  .plot.tall {
    aspect-ratio: 1 / 0.78;
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
    cursor: crosshair;
  }
  .grid {
    stroke: var(--line);
  }
  .grid.start {
    stroke: var(--line-strong);
    stroke-dasharray: 2 4;
  }
  .axis {
    stroke: var(--line-strong);
  }
  .tick {
    font-size: 12px;
    fill: var(--ink-3);
  }
  .line {
    fill: none;
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .line.you {
    stroke: var(--you);
    stroke-width: 3;
    stroke-linecap: round;
  }
  .line.bench {
    stroke: var(--bench);
  }
  .line.gold {
    stroke: var(--gold);
    stroke-dasharray: 5 4;
  }
  .dot {
    stroke: var(--surface);
    stroke-width: 2;
  }
  .dot.you {
    fill: var(--you);
  }
  .dot.bench {
    fill: var(--bench);
  }
  .dot.gold {
    fill: var(--gold);
  }
  .cursor {
    stroke: var(--ink-3);
  }
  .end {
    font-size: 12px;
    fill: var(--ink-2);
  }
  .end.value {
    font-weight: 700;
    fill: var(--ink);
  }
  .readout {
    min-height: 40px;
    align-content: flex-start;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 16px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .readout .date {
    font-weight: 600;
    color: var(--ink-3);
  }
  .hint {
    color: var(--ink-3);
  }
  .readout.tall {
    flex-direction: column;
    flex-wrap: nowrap;
    align-items: stretch;
    min-height: 92px;
    gap: 4px;
  }
  .readout.tall .row {
    display: flex;
  }
  .readout.tall .name {
    display: block;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  strong {
    color: var(--ink);
  }
</style>
