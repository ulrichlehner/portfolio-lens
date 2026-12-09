<script lang="ts">
  import type { Holding, SortKey } from '../lib/drove';
  import { sorted } from '../lib/drove';
  import { long, TOP, shown } from '../lib/lists';
  import { money, moneyShort, percent } from '../lib/format';
  import Num from './Num.svelte';

  // Every holding of the period: its share of the money, what it made, what the same money made in the benchmark,
  // and the euros it added to or took from the gap. Sortable by effect or by size. Rows are padded to the most
  // holdings any period has, so a period change moves nothing below the table.
  // Long lists show their top ten first (change shorten-long-lists); the button keeps its place in every period once
  // any period needs it, so a period change moves nothing.
  let {
    list,
    benchmark,
    currency,
    by,
    onsort,
    slots = 0,
    all = false,
    ontoggle = () => {},
    toggle = false
  }: { list: Holding[]; benchmark: string; currency: string; by: SortKey; onsort: (by: SortKey) => void; slots?: number; all?: boolean; ontoggle?: () => void; toggle?: boolean } = $props();

  const rows = $derived(sorted(list, by).slice(0, shown(list.length, all)));
  const max = $derived(Math.max(1, ...list.map((h) => Math.abs(h.effect ?? 0))));
  const nice = $derived.by(() => {
    const mag = Math.pow(10, Math.floor(Math.log10(max)));
    return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * mag).find((v) => v >= max) ?? 10 * mag;
  });
  const shareMax = $derived(Math.max(0.01, ...list.map((h) => h.share)));
  const bar = (v: number) => {
    const w = (Math.abs(v) / nice) * 46;
    return v < 0 ? `left:${50 - w}%;width:${w}%` : `left:50%;width:${w}%`;
  };
  const ticks = $derived([-1, -0.5, 0, 0.5, 1].map((m) => ({ m, left: 4 + (m + 1) * 46, text: m === 0 ? money(0, currency, { decimals: 0 }) : money(nice * m, currency, { signed: true, decimals: 0 }), short: m === 0 ? money(0, currency, { decimals: 0 }) : moneyShort(nice * m, currency, { signed: true }) })));
  const pct = (v: number | null) => (v == null ? '–' : percent(v, { signed: true, decimals: 0 }));
  const SORTS: [SortKey, string][] = [
    ['effect', 'Biggest effect'],
    ['share', 'Biggest holdings']
  ];
</script>

<section class="card s12 every" aria-labelledby="every-title">
  <div class="card-head">
    <div>
      <h2 class="card-title" id="every-title">Every holding</h2>
      <p class="card-note">A holding moves the gap when it is a big share of your money, or when it did much better or worse than {benchmark}</p>
    </div>
    <div class="sort">
      <span class="label" id="sort-label">Sort by</span>
      <div class="seg" role="group" aria-labelledby="sort-label">
        {#each SORTS as [id, text]}<button type="button" aria-pressed={by === id} onclick={() => onsort(id)}>{text}</button>{/each}
      </div>
    </div>
  </div>
  <table>
    <colgroup><col /><col class="m sharecol" /><col class="m retcol" /><col class="m retcol wide" /><col class="barcol" /><col class="valcol" /></colgroup>
    <thead>
      <tr>
        <th scope="col" class="name">Holding</th>
        <th scope="col" class="m">Share of your money</th>
        <th scope="col" class="m r">It made</th>
        <th scope="col" class="m r">{benchmark.length > 16 ? 'Benchmark' : benchmark} made</th>
        <th scope="col" class="bars"><span class="ends"><span>Cost you</span><span>Helped</span></span><span class="sr-only">Effect</span></th>
        <th scope="col" class="val">Difference</th>
      </tr>
    </thead>
    <!-- new rows for every period and sort: moved rows would count as layout shifts -->
    {#key rows}
    <tbody>
      {#each rows as h (h.uuid)}
        <tr>
          <td class="name">
            <span class="nm" title={h.name}>{h.name}</span>
            <span class="sub-s"><Num text={percent(h.share, { decimals: 0 })} /> of your money · made <Num text={pct(h.made)} /></span>
          </td>
          <td class="m"><span class="share"><Num text={percent(h.share, { decimals: 0 })} /><span class="track" aria-hidden="true"><span style="width:{(h.share / shareMax) * 100}%"></span></span></span></td>
          <td class="m r"><Num text={pct(h.made)} /></td>
          <td class="m r muted"><Num text={pct(h.benchmarkMade)} /></td>
          <td class="bars" aria-hidden="true">
            <span class="field">
              {#each [4, 27, 73, 96] as g}<span class="gridline" style="left:{g}%"></span>{/each}
              {#if h.effect != null}<span class="bar {h.effect < 0 ? 'bad' : 'good'}" style={bar(h.effect)}></span>{/if}
              <span class="zero"></span>
            </span>
          </td>
          <td class="val {h.effect == null ? 'none' : h.effect < 0 ? 'bad' : 'good'}">
            {#if h.effect == null}<span title="Not held long enough in this period to compare">not compared</span>{:else}<Num text={money(h.effect, currency, { signed: true, decimals: 0 })} />{/if}
          </td>
        </tr>
      {/each}
      {#each Array(Math.max(0, slots - rows.length)) as _, i (i)}
        <tr class="pad" aria-hidden="true"><td class="name">&nbsp;<span class="sub-s">&nbsp;</span></td><td class="m"></td><td class="m"></td><td class="m"></td><td class="bars"></td><td class="val"></td></tr>
      {/each}
    </tbody>
    {/key}
    <tfoot>
      <tr>
        <td></td><td class="m"></td><td class="m"></td><td class="m"></td>
        <td class="bars"><span class="axis">{#each ticks as t}<span class:hide-s={Math.abs(t.m) === 0.5} style="left:{t.left}%"><span class="wide"><Num text={t.text} /></span><span class="narrow"><Num text={t.short} /></span></span>{/each}</span></td>
        <td></td>
      </tr>
    </tfoot>
  </table>
  {#if toggle}
    <div class="more" style:visibility={long(list.length) ? 'visible' : 'hidden'}>
      <button type="button" aria-expanded={all} onclick={ontoggle} tabindex={long(list.length) ? 0 : -1}>{all ? `Show the top ${TOP}` : `Show all ${list.length} holdings`}</button>
    </div>
  {/if}
</section>

<style>
  .more {
    padding: 14px var(--pad) 0;
  }
  .more button {
    border: 0;
    background: none;
    padding: 4px 0;
    font: inherit;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--accent);
    cursor: pointer;
  }
  .every {
    padding: var(--pad) 0 18px;
    overflow: hidden;
  }
  .card-head {
    align-items: center;
    gap: 12px 16px;
  }
  .card-head .card-note {
    margin: 3px 0 0;
  }
  .sort {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .label {
    font-size: var(--fs-small);
    font-weight: 500;
    color: var(--ink-3);
  }
  .seg {
    display: flex;
    background: var(--sunken);
    border-radius: var(--radius-control);
    padding: 3px;
  }
  .seg button {
    flex: 1;
    white-space: nowrap;
    border: 0;
    background: none;
    border-radius: 8px;
    padding: 8px 12px;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--ink-2);
  }
  .seg button[aria-pressed='true'] {
    background: var(--thumb);
    color: var(--ink);
    box-shadow: var(--shadow-thumb);
  }
  @media (min-width: 720px) {
    .sort {
      flex-direction: row;
      align-items: center;
      gap: 10px;
    }
  }
  table {
    width: 100%;
    margin-top: 16px;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: var(--fs-body);
  }
  .m {
    display: none;
  }
  .barcol {
    width: 24%;
  }
  .valcol {
    width: 96px;
  }
  @media (min-width: 720px) {
    .m {
      display: table-cell;
    }
    col.m {
      display: table-column;
    }
    .sharecol {
      width: 15%;
    }
    .retcol {
      width: 9%;
    }
    .retcol.wide {
      width: 12%;
    }
    .barcol {
      width: 26%;
    }
    .valcol {
      width: 124px;
    }
    .sub-s {
      display: none !important;
    }
  }
  th {
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--ink-3);
    padding: 0 12px 9px 0;
    border-bottom: 1px solid var(--line-strong);
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  th.bars {
    padding-right: 0;
  }
  th.bars .ends {
    display: none;
    justify-content: space-between;
  }
  @media (min-width: 720px) {
    th.bars .ends {
      display: flex;
    }
  }
  .r {
    text-align: right;
  }
  td.r {
    padding-right: 12px;
  }
  .muted {
    color: var(--ink-3);
  }
  .name {
    padding-left: var(--pad);
    padding-right: 12px;
  }
  td.name {
    padding-top: 9px;
    padding-bottom: 9px;
    line-height: 1.35;
  }
  .nm {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  @media (min-width: 720px) {
    .nm {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
  .sub-s {
    display: block;
    margin-top: 2px;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .share {
    display: flex;
    align-items: center;
    gap: 10px;
    padding-right: 12px;
  }
  .share :global(.num) {
    flex: none;
    width: 32px;
    text-align: right;
  }
  .track {
    flex: 1;
    height: 6px;
    background: var(--sunken);
  }
  .track span {
    display: block;
    height: 6px;
    background: var(--bench);
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  .val {
    text-align: right;
    padding-right: var(--pad);
    padding-left: 8px;
    font-weight: 600;
  }
  .val.good {
    color: var(--good);
  }
  .val.bad {
    color: var(--bad);
  }
  .val.none {
    font-weight: 400;
    font-size: var(--fs-label);
    color: var(--ink-3);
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
    top: calc(50% - 8px);
    height: 16px;
  }
  .bar.bad {
    background: var(--bad);
    border-radius: var(--radius-bar) 0 0 var(--radius-bar);
  }
  .bar.good {
    background: var(--good);
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  tfoot td {
    border-top: 1px solid var(--line-strong);
  }
  .axis {
    position: relative;
    display: block;
    height: 26px;
  }
  .axis > span {
    position: absolute;
    top: 7px;
    transform: translateX(-50%);
    font-size: var(--fs-label);
    white-space: nowrap;
    color: var(--ink-3);
  }
  .hide-s,
  .axis .wide {
    display: none;
  }
  @media (min-width: 720px) {
    .hide-s,
    .axis .wide {
      display: inline;
    }
    .axis .narrow {
      display: none;
    }
  }
</style>
