<script lang="ts">
  import type { Driver } from '../lib/data';
  import { money } from '../lib/format';
  import Num from './Num.svelte';

  // What made the gap: the holdings that cost or helped most against the same money in the benchmark, as bars on
  // both sides of one zero line.
  // slots: the most rows any period has; empty rows keep the card as tall, so a period change moves nothing below it.
  let { drags, lifts, benchmark, currency, againstBenchmark, slots = 0, more = null }: { drags: Driver[]; lifts: Driver[]; benchmark: string; currency: string; againstBenchmark: boolean; slots?: number; more?: string | null } = $props();

  const rows = $derived([...drags, ...lifts].sort((a, b) => a.amount - b.amount));
  const max = $derived(Math.max(1, ...rows.map((r) => Math.abs(r.amount))));
  const nice = $derived.by(() => {
    const mag = Math.pow(10, Math.floor(Math.log10(max)));
    return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((v) => v >= max) ?? 10 * mag;
  });
  const bar = (v: number) => {
    const w = (Math.abs(v) / nice) * 46;
    return v < 0 ? `left:${50 - w}%;width:${w}%` : `left:50%;width:${w}%`;
  };
  const ticks = $derived([-1, -0.5, 0, 0.5, 1].map((m) => ({ m, left: 4 + (m + 1) * 46, text: m === 0 ? money(0, currency, { decimals: 0 }) : money(nice * m, currency, { signed: true, decimals: 0 }) })));
</script>

<section class="card s7 drivers">
  <div class="card-head"><h2 class="card-title">What made the gap</h2>{#if more}<a class="more" href={more}>See all holdings</a>{/if}</div>
  <p class="card-note">{againstBenchmark ? `Euros each holding earned more or less than the same money in ${benchmark}` : 'What each holding earned'}</p>
  {#if rows.length === 0}
    <p class="empty">No holding made a difference in this period.</p>
  {:else}
    <table>
      <colgroup><col /><col class="barcol" /><col class="valcol" /></colgroup>
      <thead>
        <tr>
          <th scope="col" class="name">Holding</th>
          <th scope="col" class="bars"><span><span>Cost you</span><span>Helped</span></span></th>
          <th scope="col" class="val">Difference</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as r (r.name)}
          <tr>
            <td class="name" title={r.name}>{r.name}</td>
            <td class="bars" aria-hidden="true">
              <span class="field">
                {#each [4, 27, 73, 96] as g}<span class="gridline" style="left:{g}%"></span>{/each}
                <span class="bar {r.amount < 0 ? 'bad' : 'good'}" style={bar(r.amount)}></span>
                <span class="zero"></span>
              </span>
            </td>
            <td class="val {r.amount < 0 ? 'bad' : 'good'}"><Num text={money(r.amount, currency, { signed: true, decimals: Math.abs(r.amount) >= 10000 ? 0 : 2 })} /></td>
          </tr>
        {/each}
        {#each Array(Math.max(0, slots - rows.length)) as _, i (i)}
          <tr class="pad" aria-hidden="true"><td class="name">&nbsp;</td><td class="bars"></td><td class="val"></td></tr>
        {/each}
      </tbody>
      <tfoot>
        <tr>
          <td></td>
          <td class="bars"><span class="axis">{#each ticks as t}<span class:hide-s={Math.abs(t.m) === 0.5} style="left:{t.left}%"><Num text={t.text} /></span>{/each}</span></td>
          <td></td>
        </tr>
      </tfoot>
    </table>
  {/if}
</section>

<style>
  .drivers {
    padding: var(--pad) 0 18px;
    overflow: hidden;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: var(--fs-body);
  }
  .barcol {
    width: 30%;
  }
  .valcol {
    width: 96px;
  }
  @media (min-width: 720px) {
    .barcol {
      width: 44%;
    }
    .valcol {
      width: 132px;
    }
  }
  th {
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--ink-3);
    padding: 0 0 9px;
    border-bottom: 1px solid var(--line-strong);
    text-align: left;
  }
  th.bars span {
    display: flex;
    justify-content: space-between;
  }
  .name {
    padding-left: var(--pad);
    padding-right: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  td.name {
    padding-top: 9px;
    padding-bottom: 9px;
    line-height: 1.35;
  }
  .val {
    text-align: right;
    padding-right: var(--pad);
    padding-left: 8px;
    font-weight: 600;
  }
  tbody tr:nth-child(even):not(.pad) {
    background: var(--stripe);
  }
  td.bars {
    padding: 0;
    position: relative;
  }
  .field {
    position: absolute;
    inset: 0;
  }
  .gridline,
  .zero {
    position: absolute;
    top: 0;
    bottom: 0;
    border-left: 1px solid var(--line);
  }
  .zero {
    left: 50%;
    border-color: var(--line-strong);
  }
  .bar {
    position: absolute;
    top: 30%;
    bottom: 30%;
  }
  .bar.bad {
    background: var(--bad);
    border-radius: var(--radius-bar) 0 0 var(--radius-bar);
  }
  .bar.good {
    background: var(--good);
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  td.val.bad {
    color: var(--bad);
  }
  td.val.good {
    color: var(--good);
  }
  tfoot td {
    border-top: 1px solid var(--line-strong);
  }
  .axis {
    position: relative;
    display: block;
    height: 26px;
  }
  .axis span {
    position: absolute;
    top: 7px;
    transform: translateX(-50%);
    font-size: var(--fs-label);
    white-space: nowrap;
    color: var(--ink-3);
  }
  .hide-s {
    display: none;
  }
  @media (min-width: 720px) {
    .hide-s {
      display: inline;
    }
  }
  .more {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--ink);
    text-decoration: underline;
    text-decoration-color: var(--accent);
    text-underline-offset: 3px;
  }
  .empty {
    margin: 0 var(--pad);
    color: var(--ink-3);
  }
</style>
