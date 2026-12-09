<script lang="ts">
  import type { Period } from '../lib/data';
  import { perYear } from '../lib/data';
  import { money, points } from '../lib/format';
  import { levelWords, PERIOD_LONG } from '../lib/words';
  import Num from './Num.svelte';

  // The headline of the view: the gap to the benchmark in money, per year, and how sure it is.
  // Every period's text is laid out in the same cells, only the chosen one visible, so a period change moves nothing.
  type Variant = { period: Period; years: number };
  let { period, years, others, benchmark, currency }: { period: Period; years: number; others: Variant[]; benchmark: string; currency: string } =
    $props();

  const variants = $derived([{ period, years }, ...others.filter((o) => o.period.kind !== period.kind)]);
  const reading = $derived(period.compare.reading);
  const facts = (p: Period, yrs: number) => {
    const b = p.beforeTax!;
    const level = Math.abs(b.difference) < 0.005 ? 0 : Math.sign(b.difference);
    const yearly = perYear(b.portfolioReturn, yrs) - perYear(b.benchmarkReturn, yrs);
    const r = p.compare.reading;
    return { b, level, yearly, words: r ? levelWords(r.level) : null };
  };
  // the marker on the scale: the usual ups and downs fill the middle 40%, a gap of 1.96 swings reaches its edge
  const marker = $derived.by(() => {
    if (!reading || reading.swing <= 0) return null;
    const r = Math.max(-3.5, Math.min(3.5, reading.difference / reading.swing));
    const inner = Math.min(Math.abs(r), 1.96) / 1.96;
    const outer = Math.max(0, Math.abs(r) - 1.96) / (3.5 - 1.96);
    return 50 + Math.sign(r) * (inner * 20 + outer * 27);
  });
</script>

<section class="hero s5" aria-label="Summary">
  <div class="top">
    <div class="eyebrow stack">
      {#each variants as v, i (v.period.kind)}<span class:ghost={i > 0} aria-hidden={i > 0 ? 'true' : undefined}>{PERIOD_LONG[v.period.kind]} · before taxes</span>{/each}
    </div>
    <div class="stack">
      {#each variants as v, i (v.period.kind)}
        {@const f = facts(v.period, v.years)}
        {#if i === 0}
          <h1 class="display h1">
            {#if f.level === 0}You’re level with{:else}{f.level > 0 ? 'You’re ahead by ' : 'You’re behind by '}<span class={f.level > 0 ? 'good' : 'bad'}><Num text={money(Math.abs(f.b.difference), currency)} /></span>{/if}
          </h1>
        {:else}
          <div class="display h1 ghost" aria-hidden="true">{f.level === 0 ? 'You’re level with' : `${f.level > 0 ? 'You’re ahead by' : 'You’re behind by'} ${money(Math.abs(f.b.difference), currency)}`}</div>
        {/if}
      {/each}
    </div>
    <div class="stack">
      {#each variants as v, i (v.period.kind)}
        {@const f = facts(v.period, v.years)}
        <p class="lead" class:ghost={i > 0} aria-hidden={i > 0 ? 'true' : undefined}>{f.level === 0 ? '' : 'than '}the same money, bought and sold on the same days, in <strong>{benchmark}</strong>.</p>
      {/each}
    </div>
  </div>
  <dl>
    <dt>{years >= 0.99 ? 'Per year' : 'In return'}</dt>
    <dd class="stack">
      {#each variants as v, i (v.period.kind)}
        {@const f = facts(v.period, v.years)}
        <span class:ghost={i > 0} aria-hidden={i > 0 ? 'true' : undefined}><strong class={f.level > 0 ? 'good' : f.level < 0 ? 'bad' : ''}><Num text={points(v.years > 1 ? f.yearly : f.b.points)} /></strong> <span class="muted">{f.yearly >= 0 ? 'more' : 'less'} return {v.years >= 0.99 ? 'each year' : 'in this period'}</span></span>
      {/each}
    </dd>
    <dt>How sure</dt>
    <dd class="stack">
      {#each variants as v, i (v.period.kind)}
        {@const f = facts(v.period, v.years)}
        <span class:ghost={i > 0} aria-hidden={i > 0 ? 'true' : undefined}>
          {#if f.words}<strong>{f.words.tag}</strong> <span class="muted">{f.words.line}</span>
          {:else}<strong>Not known yet.</strong> <span class="muted">Lens needs three years of monthly returns to tell luck from a real gap.</span>{/if}
        </span>
      {/each}
    </dd>
  </dl>
  <div class="scale" aria-hidden={marker === null}>
    <div class="track" class:faint={marker === null}>
      <span class="behind"></span><span class="usual"></span><span class="ahead"></span>
      {#if marker !== null}<span class="rail" style="transform: translateX({marker}%)"><span class="marker"></span></span>{/if}
    </div>
    <div class="ticks"><span>Clearly behind</span><span>Usual ups and downs</span><span>Clearly ahead</span></div>
  </div>
</section>

<style>
  .hero {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 22px;
    padding: var(--pad-lg);
    border-radius: var(--radius-card);
    background: var(--hero-bg);
    color: var(--hero-ink);
    box-shadow: var(--shadow-hero);
  }
  .stack {
    display: grid;
  }
  .stack > :global(*) {
    grid-area: 1 / 1;
  }
  .ghost {
    visibility: hidden;
  }
  .top {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .eyebrow {
    font-size: var(--fs-small);
    font-weight: 500;
    color: var(--hero-ink-2);
  }
  .h1 {
    font-size: clamp(34px, 9.5vw, 46px);
    font-weight: 700;
    line-height: 1.06;
    letter-spacing: -0.025em;
  }
  .h1 :global(.num) {
    font-variant-numeric: lining-nums;
  }
  .lead {
    margin: 0;
    font-size: var(--fs-lead);
    line-height: 1.45;
    color: var(--hero-ink-2);
  }
  .lead strong {
    color: var(--hero-ink);
    font-weight: 600;
  }
  .good {
    color: var(--hero-good);
  }
  .bad {
    color: var(--hero-bad);
  }
  dl {
    margin: 0;
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr);
    gap: 14px 16px;
    padding-top: 20px;
    border-top: 1px solid var(--hero-line);
  }
  dt {
    font-size: var(--fs-small);
    color: var(--hero-ink-2);
    padding-top: 3px;
  }
  dd {
    margin: 0;
    font-size: var(--fs-lead);
    line-height: 1.4;
  }
  .muted {
    color: var(--hero-ink-2);
  }
  .scale {
    display: flex;
    flex-direction: column;
    gap: 9px;
    margin-top: auto;
  }
  .track {
    position: relative;
    /* the marker layer moves by transform; clipping it sideways keeps it from widening the page */
    overflow-x: clip;
    overflow-clip-margin: 4px;
    display: flex;
    gap: 3px;
    height: 6px;
  }
  .track > span:not(.rail) {
    border-radius: var(--radius-bar);
  }
  .track.faint {
    opacity: 0.4;
  }
  .behind {
    flex: 30 1 0;
    background: var(--hero-bad);
    opacity: 0.75;
  }
  .usual {
    flex: 40 1 0;
    background: var(--hero-track);
  }
  .ahead {
    flex: 30 1 0;
    background: var(--hero-good);
    opacity: 0.75;
  }
  /* the marker moves by transform, which is not a layout shift */
  .rail {
    position: absolute;
    inset: 0;
    transition: transform 0.5s cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  .marker {
    position: absolute;
    left: 0;
    top: -5px;
    width: 4px;
    height: 16px;
    margin-left: -2px;
    border-radius: 2px;
    background: var(--hero-ink);
    box-shadow: 0 0 0 2px var(--hero-bg);
  }
  .ticks {
    display: flex;
    gap: 3px;
    font-size: var(--fs-label);
    color: var(--hero-ink-2);
  }
  .ticks span {
    flex: 30 1 0;
  }
  .ticks span:nth-child(2) {
    flex: 40 1 0;
    text-align: center;
  }
  .ticks span:last-child {
    text-align: right;
  }
</style>
