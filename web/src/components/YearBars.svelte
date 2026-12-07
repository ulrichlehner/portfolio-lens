<script lang="ts">
  import { percentTicks } from '../lib/approach';
  import { percent } from '../lib/format';
  import Num from './Num.svelte';

  // Year by year: the mix and the benchmark alone in each complete calendar year, grouped bars from one zero line,
  // with a percent axis, values on wide screens and a readout that follows the pointer or the arrow keys.
  type Year = { year: number; portfolio: number; benchmark: number };
  let { years, benchmark }: { years: Year[]; benchmark: string } = $props();

  let active = $state<number | null>(null);
  let width = $state(0);
  const ticks = $derived(percentTicks(years.flatMap((y) => [y.portfolio, y.benchmark])));
  const lo = $derived(ticks[0]);
  const hi = $derived(ticks[ticks.length - 1]);
  const y = (v: number) => ((hi - v) / (hi - lo || 1)) * 100;
  const pct = (v: number) => percent(v, { signed: true, decimals: 0 });
  const values = $derived(width / Math.max(1, years.length) >= 96);
  const label = $derived(`Grouped bar chart of yearly returns: ` + years.map((r) => `${r.year} your mix ${pct(r.portfolio)}, ${benchmark} ${pct(r.benchmark)}`).join('; '));
  const valueText = (i: number) => `${years[i].year}: your mix ${pct(years[i].portfolio)}, ${benchmark} ${pct(years[i].benchmark)}`;
  const bar = (v: number) => `top:${y(Math.max(v, 0))}%;height:${(Math.abs(v) / (hi - lo || 1)) * 100}%`;
  const val = (v: number) => (v < 0 ? `top:calc(${y(v)}% + 4px)` : `top:calc(${y(v)}% - 20px)`);

  function key(event: KeyboardEvent) {
    const i = active ?? years.length - 1;
    if (event.key === 'ArrowLeft') active = Math.max(0, i - 1);
    else if (event.key === 'ArrowRight') active = Math.min(years.length - 1, i + 1);
    else if (event.key === 'Home') active = 0;
    else if (event.key === 'End') active = years.length - 1;
    else if (event.key === 'Escape') active = null;
    else return;
    event.preventDefault();
  }
</script>

<figure class="card s7">
  <figcaption>
    <span class="title"><span class="card-title">Year by year</span><span class="sub">What your money made in each complete calendar year, before taxes</span></span>
    <span class="legend"><span><i class="key you"></i>Your mix</span><span><i class="key bench"></i>{benchmark} alone</span></span>
  </figcaption>
  <div
    class="plot"
    bind:clientWidth={width}
    tabindex="0"
    role="slider"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={years.length - 1}
    aria-valuenow={active ?? years.length - 1}
    aria-valuetext={valueText(active ?? years.length - 1)}
    onkeydown={key}
    onblur={() => (active = null)}
    onpointerleave={() => (active = null)}
  >
    <div class="field" aria-hidden="true">
      {#each ticks as t}
        <span class="grid" class:zero={t === 0} style="top:{y(t)}%"></span>
        <span class="tick" style="top:{y(t)}%"><Num text={t === 0 ? '0%' : pct(t)} /></span>
      {/each}
      <div class="bars">
        {#each years as r, i (r.year)}
          <div class="slot" class:on={active === i} onpointerenter={() => (active = i)} role="presentation">
            <span class="grp">
              <span class="bar you" class:neg={r.portfolio < 0} style="left:0;right:51%;{bar(r.portfolio)}"></span>
              <span class="bar bench" class:neg={r.benchmark < 0} style="left:51%;right:0;{bar(r.benchmark)}"></span>
              {#if values}
                <span class="val" style="left:-20%;right:51%;{val(r.portfolio)}"><Num text={pct(r.portfolio)} /></span>
                <span class="val dim" style="left:51%;right:-20%;{val(r.benchmark)}"><Num text={pct(r.benchmark)} /></span>
              {/if}
            </span>
          </div>
        {/each}
      </div>
    </div>
    <div class="labels" aria-hidden="true">{#each years as r (r.year)}<span>{r.year}</span>{/each}</div>
  </div>
  <div class="readout" aria-live="polite">
    {#if active !== null}
      {@const r = years[active]}
      <strong>{r.year}</strong>
      <span><i class="key you"></i>Your mix <strong><Num text={pct(r.portfolio)} /></strong></span>
      <span><i class="key bench"></i>{benchmark} <strong><Num text={pct(r.benchmark)} /></strong></span>
    {:else}
      <span class="hint">Point at a year, or focus the chart and use the arrow keys, to read it.</span>
    {/if}
  </div>
</figure>

<style>
  figure {
    margin: 0;
    padding: var(--pad) var(--pad) 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  figcaption {
    display: flex;
    flex-direction: column;
    gap: 12px;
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
    gap: 4px 16px;
    font-size: var(--fs-label);
    color: var(--ink-2);
  }
  .legend span,
  .readout span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .key {
    display: inline-block;
    width: 12px;
    height: 12px;
    border-radius: 2px;
  }
  .key.you {
    background: var(--you);
  }
  .key.bench {
    background: var(--bench);
  }
  .plot {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 24px 0 0 48px;
    border-radius: var(--radius-control);
  }
  .plot:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 4px;
  }
  .field {
    position: relative;
    flex: 1 1 auto;
    min-height: 230px;
    margin-bottom: 22px;
  }
  .grid {
    position: absolute;
    left: 0;
    right: 0;
    border-top: 1px solid var(--line);
  }
  .grid.zero {
    border-color: var(--line-strong);
  }
  .tick {
    position: absolute;
    left: -48px;
    width: 40px;
    text-align: right;
    transform: translateY(-50%);
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .bars {
    position: absolute;
    inset: 0;
    display: flex;
  }
  .slot {
    position: relative;
    flex: 1 1 0;
    min-width: 0;
  }
  .slot.on {
    background: var(--stripe);
  }
  .grp {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    width: min(68%, 132px);
    transform: translateX(-50%);
  }
  .bar {
    position: absolute;
    border-radius: var(--radius-bar) var(--radius-bar) 0 0;
  }
  .bar.neg {
    border-radius: 0 0 var(--radius-bar) var(--radius-bar);
  }
  .bar.you {
    background: var(--you);
  }
  .bar.bench {
    background: var(--bench);
  }
  .val {
    position: absolute;
    text-align: center;
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--ink);
  }
  .val.dim {
    color: var(--ink-3);
  }
  .labels {
    display: flex;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .labels span {
    flex: 1 1 0;
    text-align: center;
  }
  .readout {
    min-height: 40px;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 16px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .hint {
    color: var(--ink-3);
  }
  @media (min-width: 720px) {
    figcaption {
      flex-direction: row;
      justify-content: space-between;
      align-items: flex-start;
    }
  }
</style>
