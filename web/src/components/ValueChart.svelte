<script lang="ts">
  import { line } from 'd3-shape';
  import { scaleLinear } from 'd3-scale';
  import { day, money, moneyShort, percent } from '../lib/format';
  import { chartPeriods, dateTicks, percentOf, pointsOf, ticksOf, type Today, type TodayPeriodKind, type ValuePoint } from '../lib/today';
  import { TODAY_SHORT, todayWhen } from '../lib/words';
  import Num from './Num.svelte';
  import Segmented from './Segmented.svelte';

  // What the holdings were worth and the money put in, day by day, for a chosen period. A week and a month show the
  // value alone on a closer axis: next to the money put in, their small moves would look flat.
  let { today, currency }: { today: Today; currency: string } = $props();

  const periods = $derived(chartPeriods(today));
  let picked = $state<TodayPeriodKind>('ALL');
  const period = $derived(periods.find((p) => p.kind === picked) ?? periods[periods.length - 1]);
  const points = $derived(pointsOf(today, period));
  const close = $derived(period.kind === 'WEEK' || period.kind === 'MONTH');
  const hasPutIn = $derived(today.series.some((p) => p.putIn != null));
  const both = $derived(!close && points.every((p) => p.putIn != null));

  let width = $state(0);
  let active = $state<number | null>(null);
  const tall = $derived(width < 560);
  const height = $derived(Math.round(width * (tall ? 0.78 : 0.5)));
  const pad = $derived({ l: tall ? 48 : 72, r: tall ? 14 : 150, t: 12, b: 28 });
  const ms = (p: { date: string }) => Date.parse(p.date);
  const last = $derived(points[points.length - 1]);
  const ticks = $derived.by(() => {
    const values = points.flatMap((p) => (both ? [p.value, p.putIn!] : [p.value]));
    return ticksOf(Math.min(...values), Math.max(...values), tall ? 4 : 5);
  });
  const x = $derived(scaleLinear().domain([ms(points[0]), ms(last)]).range([pad.l, (width || 1) - pad.r]));
  const y = $derived(scaleLinear().domain([ticks[0], ticks[ticks.length - 1]]).range([height - pad.b, pad.t]));
  const valuePath = $derived(line<ValuePoint>().x((p) => x(ms(p))).y((p) => y(p.value))(points) ?? '');
  // money goes in on single days: a stepped line
  const putInPath = $derived(
    points.map((p, i) => (i === 0 ? `M${x(ms(p))} ${y(p.putIn ?? 0)}` : `H${x(ms(p))}V${y(p.putIn ?? 0)}`)).join('')
  );
  const ends = $derived.by(() => {
    const out = [{ name: 'Portfolio value', cls: 'you', value: last.value, y: y(last.value) }];
    if (!both) return out;
    const put = { name: 'Money you put in', cls: 'put', value: last.putIn!, y: y(last.putIn!) };
    const [upper, lower] = out[0].y <= put.y ? [out[0], put] : [put, out[0]];
    if (lower.y - upper.y < 34) lower.y = upper.y + 34;
    return [...out, put];
  });
  const tickText = (v: number) => {
    const step = ticks[1] - ticks[0];
    // short amounts round to thousands: only where the steps are whole ones
    return tall && step % 1000 === 0 ? moneyShort(v, currency) : money(v, currency, { decimals: step % 1 === 0 ? 0 : 2 });
  };
  const text = (p: ValuePoint) =>
    `${day(p.date)}: portfolio value ${money(p.value, currency)}` + (both ? `, money you put in ${money(p.putIn!, currency)}` : '');
  const tone = (v: number) => (v > 0.004 ? 'good' : v < -0.004 ? 'bad' : '');
  const share = (p: (typeof periods)[number]) => {
    const v = percentOf(p);
    return v == null ? null : percent(v, { signed: true, decimals: Math.abs(v) < 0.02 ? 2 : 1 });
  };

  function pick(id: string) {
    picked = id as TodayPeriodKind;
    active = null;
  }
  function move(event: PointerEvent) {
    const rect = (event.currentTarget as SVGElement).getBoundingClientRect();
    const at = x.invert(((event.clientX - rect.left) / rect.width) * width);
    active = points.reduce((best, p, i) => (Math.abs(ms(p) - at) < Math.abs(ms(points[best]) - at) ? i : best), 0);
  }
  function key(event: KeyboardEvent) {
    const end = points.length - 1;
    const i = active ?? end;
    const page = Math.max(1, Math.round(end / 12));
    const to: Record<string, number> = { ArrowLeft: i - 1, ArrowRight: i + 1, PageDown: i - page, PageUp: i + page, Home: 0, End: end };
    if (event.key === 'Escape') active = null;
    else if (event.key in to) active = Math.max(0, Math.min(end, to[event.key]));
    else return;
    event.preventDefault();
  }
</script>

<figure class="card s7">
  <figcaption>
    <div class="title">
      <h2 class="card-title">Value over time</h2>
      <!-- every period's gain is laid out in one cell, only the chosen one visible, so a change moves nothing -->
      <span class="stack gain">
        {#each periods as p (p.kind)}
          <span class:ghost={p.kind !== period.kind} aria-hidden={p.kind !== period.kind ? 'true' : undefined}>
            <strong class={tone(p.gain)}><Num text={money(p.gain, currency, { signed: true })} /></strong>
            {#if share(p)}<span class={tone(p.gain)}>(<Num text={share(p)!} />)</span>{/if}
            <span class="when">{todayWhen(p.kind, today.firstTrade)}</span>
          </span>
        {/each}
      </span>
    </div>
    <Segmented label="Period" options={periods.map((p) => ({ id: p.kind, label: TODAY_SHORT[p.kind] }))} value={period.kind} onpick={pick} />
    <span class="legend">
      <span><i class="key you"></i>Portfolio value</span>
      {#if hasPutIn}<span class:ghost={!both}><i class="key put"></i>Money you put in</span>{/if}
    </span>
  </figcaption>
  <div
    class="plot"
    class:tall
    bind:clientWidth={width}
    tabindex="0"
    role="slider"
    aria-label="Value from {day(points[0].date)} to {day(last.date)}"
    aria-valuemin={0}
    aria-valuemax={points.length - 1}
    aria-valuenow={active ?? points.length - 1}
    aria-valuetext={text(points[active ?? points.length - 1])}
    onkeydown={key}
    onblur={() => (active = null)}
  >
    {#if width > 0}
      <svg viewBox="0 0 {width} {height}" onpointermove={move} onpointerdown={move} onpointerleave={() => (active = null)} aria-hidden="true">
        {#each ticks as t}
          <line class="gridl" x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} />
          <text class="tick" x={pad.l - 8} y={y(t)} text-anchor="end" dominant-baseline="middle">{tickText(t)}</text>
        {/each}
        <line class="axis" x1={pad.l} x2={width - pad.r} y1={height - pad.b} y2={height - pad.b} />
        {#each dateTicks(points[0].date, last.date, width - pad.l - pad.r) as t}
          <line class="axis" x1={x(ms(t))} x2={x(ms(t))} y1={height - pad.b} y2={height - pad.b + 5} />
          <text class="tick" x={x(ms(t))} y={height - pad.b + 18} text-anchor="middle">{t.text}</text>
        {/each}
        {#if both}<path class="line put" d={putInPath} />{/if}
        <path class="line you" d={valuePath} />
        {#each ends as e}
          <circle class="dot {e.cls}" cx={x(ms(last))} cy={y(e.value)} r="4" />
          {#if !tall}
            <text class="end" x={width - pad.r + 10} y={e.y - 7}>{e.name}</text>
            <text class="end value" x={width - pad.r + 10} y={e.y + 9}>{money(e.value, currency)}</text>
          {/if}
        {/each}
        {#if active !== null}
          {@const p = points[active]}
          <line class="cursor" x1={x(ms(p))} x2={x(ms(p))} y1={pad.t} y2={height - pad.b} />
          <circle class="dot you" cx={x(ms(p))} cy={y(p.value)} r="4.5" />
          {#if both}<circle class="dot put" cx={x(ms(p))} cy={y(p.putIn!)} r="4.5" />{/if}
        {/if}
      </svg>
    {/if}
  </div>
  <div class="readout" class:tall aria-live="polite">
    {#if active !== null || tall}
      {@const p = points[active ?? points.length - 1]}
      <span class="date">{day(p.date)}</span>
      <span class="row"><i class="key you"></i><span class="name">Portfolio value</span> <strong><Num text={money(p.value, currency)} /></strong></span>
      {#if both}<span class="row"><i class="key put"></i><span class="name">Money you put in</span> <strong><Num text={money(p.putIn!, currency)} /></strong></span>{/if}
    {:else}
      <span class="hint">Point at the chart, or focus it and use the arrow keys, to read a day.</span>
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
    align-items: flex-start;
    gap: 14px;
  }
  figcaption > :global(.group) {
    max-width: 100%;
  }
  @media (max-width: 719px) {
    figcaption > :global(.group) {
      width: 100%;
    }
  }
  .title {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .stack {
    display: grid;
  }
  .stack > * {
    grid-area: 1 / 1;
  }
  .ghost {
    visibility: hidden;
  }
  .gain {
    font-size: var(--fs-lead);
    line-height: 1.35;
  }
  .gain strong {
    font-size: 20px;
    font-weight: 700;
  }
  .when {
    font-size: var(--fs-small);
    color: var(--ink-3);
  }
  .good {
    color: var(--good);
  }
  .bad {
    color: var(--bad);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .legend span,
  .readout > span {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }
  .key {
    display: inline-block;
    flex: none;
    width: 18px;
    height: 3px;
    border-radius: 2px;
  }
  .key.you {
    background: var(--you);
  }
  .key.put {
    height: 2px;
    background: var(--bench);
  }
  .plot {
    position: relative;
    width: 100%;
    aspect-ratio: 2 / 1;
    border-radius: 4px;
    touch-action: pan-y;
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
  .gridl {
    stroke: var(--line);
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
    stroke-width: 2.5;
    stroke-linecap: round;
  }
  .line.put {
    stroke: var(--bench);
    stroke-linejoin: miter;
  }
  .dot {
    stroke: var(--surface);
    stroke-width: 2;
  }
  .dot.you {
    fill: var(--you);
  }
  .dot.put {
    fill: var(--bench);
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
    min-height: 20px;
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
  .readout strong {
    color: var(--ink);
  }
  .hint {
    color: var(--ink-3);
  }
  .readout.tall {
    flex-direction: column;
    flex-wrap: nowrap;
    align-items: stretch;
    min-height: 72px;
  }
  .readout.tall .row {
    display: flex;
  }
  .readout.tall .name {
    flex: 1;
  }
</style>
