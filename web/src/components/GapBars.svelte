<script lang="ts">
  import type { Stretch } from '../lib/data';
  import { gapTicks, stretchLabel, stretchName, whole } from '../lib/drove';
  import { day, money } from '../lib/format';
  import Num from './Num.svelte';

  // When the gap opened: one bar per quarter or calendar year from one zero line, with a euro axis, values on the
  // bars and a readout that follows the pointer or the arrow keys. The plot keeps its height for every period.
  let { stretches, benchmark, currency, note }: { stretches: Stretch[]; benchmark: string; currency: string; note: string | null } = $props();

  let active = $state<number | null>(null);
  let width = $state(0);
  const ticks = $derived(gapTicks(stretches.map((s) => s.difference)));
  const lo = $derived(ticks[0]);
  const hi = $derived(ticks[ticks.length - 1]);
  const y = (v: number) => ((hi - v) / (hi - lo || 1)) * 100;
  const sym = (v: number) => (v === 0 ? money(0, currency, { decimals: 0 }) : money(v, currency, { signed: true, decimals: 0 }));
  // labels and values on every second bar when the bars get narrow
  const sparse = $derived(width > 0 && width / Math.max(1, stretches.length) < 56);
  const label = $derived(
    `Bar chart of the gap per stretch against ${benchmark}: ` + stretches.map((s) => `${stretchName(s)} ${money(s.difference, currency, { signed: true, decimals: 0 })}`).join(', ')
  );
  const valueText = (i: number) => {
    const s = stretches[i];
    return `${stretchName(s)}: ${money(s.difference, currency, { signed: true, decimals: 0 })}`;
  };

  function key(event: KeyboardEvent) {
    const i = active ?? stretches.length - 1;
    if (event.key === 'ArrowLeft') active = Math.max(0, i - 1);
    else if (event.key === 'ArrowRight') active = Math.min(stretches.length - 1, i + 1);
    else if (event.key === 'Home') active = 0;
    else if (event.key === 'End') active = stretches.length - 1;
    else if (event.key === 'Escape') active = null;
    else return;
    event.preventDefault();
  }
</script>

<figure class="card s7">
  <figcaption>
    <span class="card-title">When the gap opened</span>
    <span class="sub">Euros you gained or lost against {benchmark} in each {stretches[0]?.kind === 'YEAR' ? 'calendar year' : 'quarter'}</span>
  </figcaption>
  <div
    class="plot"
    bind:clientWidth={width}
    tabindex="0"
    role="slider"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={stretches.length - 1}
    aria-valuenow={active ?? stretches.length - 1}
    aria-valuetext={valueText(active ?? stretches.length - 1)}
    onkeydown={key}
    onblur={() => (active = null)}
    onpointerleave={() => (active = null)}
  >
    <div class="field" aria-hidden="true">
      {#each ticks as t}
        <span class="grid" class:zero={t === 0} style="top:{y(t)}%"></span>
        <span class="tick" style="top:{y(t)}%"><Num text={sym(t)} /></span>
      {/each}
      <div class="bars">
        {#each stretches as s, i (s.opening)}
          {@const v = s.difference}
          <div class="slot" class:on={active === i} onpointerenter={() => (active = i)} role="presentation">
            <span class="bar {v < 0 ? 'bad' : 'good'}" style="top:{y(Math.max(v, 0))}%;height:{(Math.abs(v) / (hi - lo || 1)) * 100}%"></span>
            {#if !sparse || i % 2 === stretches.length % 2 || active === i}
              <span class="val" style={v < 0 ? `top:calc(${y(v)}% + 4px)` : `top:calc(${y(v)}% - 20px)`}><Num text={money(v, currency, { signed: true, decimals: 0 })} /></span>
            {/if}
          </div>
        {/each}
      </div>
    </div>
    <div class="labels" aria-hidden="true">
      {#each stretches as s, i (s.opening)}<span class:dim={sparse && i % 2 !== stretches.length % 2}>{stretchLabel(s)}{whole(s) ? '' : '*'}</span>{/each}
    </div>
  </div>
  <div class="readout" aria-live="polite">
    {#if active !== null}
      {@const s = stretches[active]}
      <span><strong>{stretchName(s)}</strong> · {day(s.opening)} to {day(s.closing)}</span>
      <strong class={s.difference < 0 ? 'bad' : 'good'}><Num text={money(s.difference, currency, { signed: true })} /></strong>
    {:else}
      <span class="hint">* cut to the period. Point at a bar, or focus the chart and use the arrow keys, to read it.</span>
    {/if}
  </div>
  <p class="note">{note ?? ''}</p>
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
    gap: 3px;
  }
  .sub {
    font-size: var(--fs-small);
    color: var(--ink-3);
  }
  .plot {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 24px 0 0 64px;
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
    left: -64px;
    width: 56px;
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
  .bar {
    position: absolute;
    left: 22%;
    right: 22%;
  }
  .bar.good {
    background: var(--good);
    border-radius: var(--radius-bar) var(--radius-bar) 0 0;
  }
  .bar.bad {
    background: var(--bad);
    border-radius: 0 0 var(--radius-bar) var(--radius-bar);
  }
  .val {
    position: absolute;
    left: 0;
    right: 0;
    text-align: center;
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--ink);
  }
  .labels {
    display: flex;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .labels span {
    flex: 1 1 0;
    min-width: 0;
    text-align: center;
    white-space: nowrap;
  }
  .labels .dim {
    visibility: hidden;
  }
  .readout {
    min-height: 40px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 4px 12px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .hint {
    color: var(--ink-3);
  }
  .good {
    color: var(--good);
  }
  .bad {
    color: var(--bad);
  }
  .note {
    margin: 0;
    min-height: 1.5em;
    font-size: var(--fs-label);
    line-height: 1.5;
    color: var(--ink-3);
  }
</style>
