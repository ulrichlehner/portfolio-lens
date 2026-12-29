<script lang="ts">
  import { day, money, percent } from '../lib/format';
  import { long, shown, TOP } from '../lib/lists';
  import { sorted, type Row, type SortBy } from '../lib/today';
  import Num from './Num.svelte';

  // Every held fund and share: shares, price, value, share of the portfolio, the change of the last price day and the
  // gain since bought. A phone shows the same figures in three short lines per holding.
  let { rows, dayName, currency }: { rows: Row[]; dayName: string | null; currency: string } = $props();

  let by = $state<SortBy>('value');
  let all = $state(false);
  const list = $derived(sorted(rows, by).slice(0, shown(rows.length, all)));
  const shareMax = $derived(Math.max(0.0001, ...rows.map((r) => r.share)));
  const change = $derived(dayName ?? 'Last day');
  const SORTS = $derived<[SortBy, string][]>([
    ['value', 'Value'],
    ['change', change],
    ['gain', 'Since bought']
  ]);
  const tone = (v: number | null) => (v == null ? 'none' : v > 0.004 ? 'good' : v < -0.004 ? 'bad' : '');
  const eur = (v: number | null) => (v == null ? '–' : money(v, currency, { signed: true }));
  const pct = (v: number | null, decimals: number) => (v == null ? '' : percent(v, { signed: true, decimals }));
  const count = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 3 });
</script>

{#snippet delta(amount: number | null, share: number | null, decimals: number)}
  <span class="delta s {tone(amount)}"><strong><Num text={eur(amount)} /></strong>{#if share != null}{' '}<Num text="({pct(share, decimals)})" />{/if}</span>
{/snippet}

<section class="card s12 held" aria-labelledby="held-title">
  <div class="card-head">
    <div>
      <h2 class="card-title" id="held-title">What you hold</h2>
      <p class="card-note">Every fund and share you own. The bar shows its share of your portfolio.</p>
    </div>
    <div class="sort">
      <span class="label" id="held-sort">Sort by</span>
      <div class="seg" role="group" aria-labelledby="held-sort">
        {#each SORTS as [id, text]}<button type="button" aria-pressed={by === id} onclick={() => (by = id)}>{text}</button>{/each}
      </div>
    </div>
  </div>
  <table>
    <colgroup><col /><col class="w numcol" /><col class="w pricecol" /><col class="valcol" /><col class="m sharecol" /><col class="m eurcol" /><col class="m pctcol" /><col class="m eurcol big" /><col class="m pctcol end" /></colgroup>
    <thead>
      <tr>
        <th scope="col" class="name">Holding<span class="l2 s">{change}</span></th>
        <th scope="col" class="w r">Shares</th>
        <th scope="col" class="w r">Price now</th>
        <th scope="col" class="r value">Value<span class="l2 s">Since bought</span></th>
        <th scope="col" class="m sharehead">Share</th>
        <th scope="colgroup" colspan="2" class="m r">{change}</th>
        <th scope="colgroup" colspan="2" class="m r last">Since bought</th>
      </tr>
    </thead>
    <!-- new rows for every sort: moved rows would count as layout shifts -->
    {#key list}
      <tbody>
        {#each list as r (r.uuid)}
          <tr>
            <th scope="row" class="name">
              <span class="nm" title={r.name}>{r.name}</span>
              <span class="qty"><Num text={count(r.shares)} /> × <Num text={money(r.price, r.currency)} /></span>
              {#if r.oldPrice}<span class="old">Price of {day(r.oldPrice)}</span>{:else}{@render delta(r.change, r.changePercent, 2)}{/if}
              <span class="foot-s s">
                <span class="q"><Num text={count(r.shares)} /> × <Num text={money(r.price, r.currency)} /></span>
                <span class="track" aria-hidden="true"><i style="width:{(r.share / shareMax) * 100}%"></i></span>
                <span class="p"><Num text={percent(r.share)} /></span>
              </span>
            </th>
            <td class="w r"><Num text={count(r.shares)} /></td>
            <td class="w r"><Num text={money(r.price, r.currency)} /></td>
            <td class="r value"><strong><Num text={money(r.value, currency)} /></strong>{@render delta(r.gain, r.gainPercent, 1)}</td>
            <td class="m"><span class="share"><Num text={percent(r.share)} /><span class="track" aria-hidden="true"><i style="width:{(r.share / shareMax) * 100}%"></i></span></span></td>
            <td class="m r {tone(r.change)}"><strong><Num text={eur(r.change)} /></strong></td>
            <td class="m r {tone(r.change)}"><Num text={pct(r.changePercent, 2)} /></td>
            <td class="m r {tone(r.gain)}"><strong><Num text={eur(r.gain)} /></strong></td>
            <td class="m r last {tone(r.gain)}"><Num text={pct(r.gainPercent, 1)} /></td>
          </tr>
        {/each}
      </tbody>
    {/key}
  </table>
  {#if long(rows.length)}
    <div class="more"><button type="button" aria-expanded={all} onclick={() => (all = !all)}>{all ? `Show the top ${TOP}` : `Show all ${rows.length} holdings`}</button></div>
  {/if}
</section>

<style>
  .held {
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
    min-width: 0;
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
  table {
    width: 100%;
    margin-top: 16px;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: var(--fs-body);
  }
  .m,
  .w {
    display: none;
  }
  th {
    text-align: left;
    font-weight: 400;
  }
  thead th {
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--ink-3);
    padding: 0 12px 9px 0;
    border-bottom: 1px solid var(--line-strong);
    vertical-align: bottom;
    white-space: nowrap;
  }
  td {
    padding: 0 12px 0 0;
  }
  td strong {
    font-weight: 600;
  }
  .r,
  thead th.r {
    text-align: right;
  }
  .name,
  thead th.name {
    padding-left: var(--pad);
    padding-right: 12px;
  }
  tbody tr {
    position: relative;
  }
  tbody tr:nth-child(even) {
    background: var(--stripe);
  }
  tbody .name,
  tbody .value {
    padding-top: 10px;
    padding-bottom: 32px;
    vertical-align: top;
    line-height: 1.35;
  }
  .value,
  thead th.value {
    padding-right: var(--pad);
  }
  .valcol {
    width: 48%;
  }
  .nm {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .qty {
    display: none;
    margin-top: 2px;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .delta,
  .old {
    display: block;
    margin-top: 2px;
    font-size: var(--fs-small);
  }
  .delta strong {
    font-weight: 600;
  }
  .old,
  .none {
    color: var(--ink-3);
  }
  .good {
    color: var(--good);
  }
  .bad {
    color: var(--bad);
  }
  .l2 {
    display: block;
    margin-top: 2px;
    font-weight: 500;
  }
  /* the third line on a phone spans the whole row */
  .foot-s {
    position: absolute;
    left: var(--pad);
    right: var(--pad);
    bottom: 9px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .foot-s .q {
    flex: 0 0 auto;
    min-width: 116px;
  }
  .foot-s .p {
    flex: none;
    width: 40px;
    text-align: right;
  }
  .track {
    flex: 1;
    height: 6px;
    background: var(--sunken);
  }
  .foot-s .track,
  .foot-s .track i {
    height: 4px;
  }
  tbody tr:nth-child(even) .track {
    background: var(--line);
  }
  .track i {
    display: block;
    height: 6px;
    background: var(--bench);
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  .share {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .share :global(.num) {
    flex: none;
    width: 44px;
    text-align: right;
  }
  .share .track {
    display: none;
  }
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
  @media (min-width: 720px) {
    .sort {
      flex-direction: row;
      align-items: center;
      gap: 10px;
    }
    .m {
      display: table-cell;
    }
    col.m {
      display: table-column;
    }
    .s {
      display: none;
    }
    .qty {
      display: block;
    }
    tbody .name,
    tbody .value {
      padding-bottom: 10px;
      vertical-align: middle;
    }
    .value,
    thead th.value {
      padding-right: 12px;
    }
    .last,
    thead th.last {
      padding-right: var(--pad);
    }
    .valcol {
      width: 120px;
    }
    .sharecol {
      width: 64px;
    }
    .eurcol {
      width: 104px;
    }
    .eurcol.big {
      width: 116px;
    }
    .pctcol {
      width: 76px;
    }
    .pctcol.end {
      width: calc(76px + var(--pad));
    }
  }
  @media (min-width: 1040px) {
    .w {
      display: table-cell;
    }
    col.w {
      display: table-column;
    }
    .qty {
      display: none;
    }
    .numcol {
      width: 84px;
    }
    .pricecol {
      width: 104px;
    }
    .sharecol {
      width: 148px;
    }
    .share,
    thead th.sharehead {
      padding-left: 12px;
    }
    .share .track {
      display: block;
    }
  }
</style>
