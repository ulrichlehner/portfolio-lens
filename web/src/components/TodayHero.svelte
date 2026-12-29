<script lang="ts">
  import { day, money, month, percent } from '../lib/format';
  import { movers, overall, percentOf, periodOf, priceDayName, type Row, type Today } from '../lib/today';
  import Num from './Num.svelte';

  // The headline of "Today": what everything is worth, the change of the last price day, the gain overall, and the
  // holdings that moved it.
  let { today, rows, currency }: { today: Today; rows: Row[]; currency: string } = $props();

  const last = $derived(periodOf(today, 'DAY'));
  const total = $derived(overall(today));
  const name = $derived(priceDayName(today));
  const isToday = $derived(name === 'Today');
  const moves = $derived(movers(rows));
  const tone = (v: number) => (v > 0.004 ? 'good' : v < -0.004 ? 'bad' : '');
</script>

{#snippet figure(gain: number, share: number | null, decimals: number)}
  <strong class={tone(gain)}><Num text={money(gain, currency, { signed: true })} /></strong>
  {#if share != null}<span class="pct {tone(gain)}">(<Num text={percent(share, { signed: true, decimals })} />)</span>{/if}
{/snippet}

<section class="hero s5" aria-label="Summary">
  <div class="top">
    <h1 class="eyebrow">Your portfolio is worth</h1>
    <p class="display worth"><Num text={money(today.value, currency)} /></p>
    <p class="asof">{today.lastPriceDay ? `Prices as of ${day(today.lastPriceDay)} · funds` : 'Funds'} and shares, without cash</p>
  </div>
  <dl>
    <dt>{name ?? 'Last day'}</dt>
    <dd>
      {#if last}{@render figure(last.gain, percentOf(last), 2)}<span class="muted">compared with the day before</span>
      {:else}–<span class="muted">There are no prices of two days to compare yet.</span>{/if}
    </dd>
    <dt>Overall</dt>
    <dd>
      {#if total}{@render figure(total.gain, total.percent, 1)}<span class="muted">on the money you put in{today.firstTrade ? ` since ${month(today.firstTrade)}` : ''}</span>
      {:else}–<span class="muted">Portfolio Performance did not deliver this figure.</span>{/if}
    </dd>
  </dl>
  {#if moves && moves.count > 1}
    <dl class="movers">
      {#each [['Best', moves.best], ['Worst', moves.worst]] as const as [label, row]}
        {#if row}
          <dt>{label}{isToday ? ' today' : ''}</dt>
          <dd>{@render figure(row.change!, row.changePercent, 2)}<span class="muted who" title={row.name}>{row.name}</span></dd>
        {/if}
      {/each}
    </dl>
    <div class="scale">
      <div class="track" aria-hidden="true">
        <span class="up" style="flex-grow:{moves.up}"></span><span class="flat" style="flex-grow:{moves.count - moves.up - moves.down}"></span><span class="down" style="flex-grow:{moves.down}"></span>
      </div>
      <div class="ticks"><span>{moves.up} of {moves.count} holdings went up{isToday ? ' today' : ''}</span><span>{moves.down} went down</span></div>
    </div>
  {/if}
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
  .worth {
    margin: 0;
    font-size: clamp(30px, 10vw, 54px);
    font-weight: 700;
    line-height: 1.06;
    letter-spacing: -0.025em;
  }
  @media (min-width: 1040px) {
    .worth {
      font-size: clamp(38px, 4.2vw, 54px);
    }
  }
  .worth :global(.num) {
    font-variant-numeric: lining-nums;
  }
  .asof {
    margin: 0;
    font-size: var(--fs-small);
    line-height: 1.45;
    color: var(--hero-ink-2);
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
    grid-template-columns: 84px minmax(0, 1fr);
    gap: 14px 16px;
    padding-top: 20px;
    border-top: 1px solid var(--hero-line);
  }
  dt {
    font-size: var(--fs-small);
    color: var(--hero-ink-2);
    padding-top: 5px;
  }
  dd {
    margin: 0;
    font-size: var(--fs-lead);
    line-height: 1.4;
  }
  dd strong {
    font-size: 20px;
    font-weight: 700;
  }
  .pct {
    font-weight: 600;
  }
  .movers dt {
    padding-top: 2px;
  }
  .movers strong {
    font-size: var(--fs-lead);
    font-weight: 600;
  }
  .movers .pct {
    font-weight: 400;
  }
  .muted {
    display: block;
    font-size: var(--fs-small);
    color: var(--hero-ink-2);
  }
  .who {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .scale {
    display: flex;
    flex-direction: column;
    gap: 9px;
    margin-top: auto;
  }
  .track {
    display: flex;
    gap: 3px;
    height: 6px;
  }
  .track span {
    flex: 0 1 0;
    border-radius: var(--radius-bar);
    opacity: 0.75;
  }
  .up {
    background: var(--hero-good);
  }
  .flat {
    background: var(--hero-track);
  }
  .down {
    background: var(--hero-bad);
  }
  .ticks {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: var(--fs-label);
    color: var(--hero-ink-2);
  }
</style>
