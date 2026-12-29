<script lang="ts">
  import { day, money, moneyShort } from '../lib/format';
  import { ticksOf, type Today } from '../lib/today';
  import Num from './Num.svelte';

  // Where the gain since the first trade comes from: four parts from one zero line, which add up to it. Fees and taxes
  // are a cost, not a loss, so they stay neutral.
  let { parts, firstTrade, currency }: { parts: NonNullable<Today['parts']>; firstTrade: string | null; currency: string } = $props();

  const rows = $derived([
    { name: 'Holdings you still have', sub: 'Price gains of what you own today', amount: parts.held, cost: false },
    { name: 'Holdings you sold', sub: 'Gains you took when you sold', amount: parts.sold, cost: false },
    { name: 'Dividends', sub: 'Paid out to you by funds and companies', amount: parts.dividends, cost: false },
    { name: 'Fees and taxes', sub: 'What buying, selling and payouts cost you', amount: parts.costs, cost: true }
  ]);
  const total = $derived(rows.reduce((sum, r) => sum + r.amount, 0));
  const ticks = $derived(ticksOf(Math.min(0, ...rows.map((r) => r.amount)), Math.max(0, ...rows.map((r) => r.amount)), 6));
  const x = $derived((v: number) => 4 + ((v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0])) * 92);
  const bar = $derived((v: number) => `left:${x(Math.min(0, v))}%;width:${x(Math.max(0, v)) - x(Math.min(0, v))}%`);
  const tone = (v: number) => (v > 0.004 ? 'good' : v < -0.004 ? 'bad' : '');
  // a phone names the zero and the end that is further away
  const far = $derived(Math.abs(ticks[0]) > ticks[ticks.length - 1] ? ticks[0] : ticks[ticks.length - 1]);
  const amount = (v: number) => money(v, currency, { signed: true, decimals: (ticks[1] - ticks[0]) % 1 === 0 ? 0 : 2 });
</script>

<section class="card s12 sources" aria-labelledby="sources-title">
  <h2 class="card-title" id="sources-title">Where the gain comes from</h2>
  <p class="card-note">Everything{firstTrade ? ` since your first trade on ${day(firstTrade)}` : ' since your first trade'}</p>
  <table>
    <colgroup><col class="namecol" /><col /><col class="valcol" /></colgroup>
    <thead>
      <tr><th scope="col" class="name">Source</th><th scope="col"><span class="sr-only">Amount as a bar</span></th><th scope="col" class="val">Amount</th></tr>
    </thead>
    <tbody>
      {#each rows as r (r.name)}
        <tr>
          <th scope="row" class="name">{r.name}<span class="sub">{r.sub}</span></th>
          <td class="bars" aria-hidden="true">
            <span class="field">
              {#each ticks as t}{#if t !== 0}<span class="gridline" style="left:{x(t)}%"></span>{/if}{/each}
              <span class="bar {r.amount < 0 ? 'left' : 'right'} {r.cost ? 'cost' : r.amount < 0 ? 'loss' : 'gain'}" style={bar(r.amount)}></span>
              <span class="zero" style="left:{x(0)}%"></span>
            </span>
          </td>
          <td class="val {r.cost ? '' : tone(r.amount)}"><Num text={money(r.amount, currency, { signed: true })} /></td>
        </tr>
      {/each}
    </tbody>
    <tfoot>
      <tr aria-hidden="true">
        <td></td>
        <td class="bars"><span class="axis">{#each ticks as t}<span class:hide-s={t !== 0 && t !== far} style="left:{x(t)}%"><span class="wide"><Num text={amount(t)} /></span><span class="narrow"><Num text={moneyShort(t, currency, { signed: true })} /></span></span>{/each}</span></td>
        <td></td>
      </tr>
      <tr class="total"><th scope="row" class="name">Gain overall</th><td></td><td class="val {tone(total)}"><Num text={money(total, currency, { signed: true })} /></td></tr>
    </tfoot>
  </table>
</section>

<style>
  .sources {
    padding: var(--pad) 0 18px;
    overflow: hidden;
  }
  h2 {
    padding: 0 var(--pad);
  }
  .card-note {
    margin-bottom: 0;
  }
  table {
    width: 100%;
    margin-top: 16px;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: var(--fs-body);
  }
  .namecol {
    width: 38%;
  }
  .valcol {
    width: 124px;
  }
  th {
    text-align: left;
    font-weight: 400;
  }
  thead th {
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--ink-3);
    padding: 0 0 9px;
    border-bottom: 1px solid var(--line-strong);
  }
  .name {
    padding-left: var(--pad);
    padding-right: 12px;
  }
  tbody .name {
    padding-top: 10px;
    padding-bottom: 10px;
    line-height: 1.35;
  }
  .sub {
    display: none;
    margin-top: 2px;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .val,
  thead th.val {
    text-align: right;
    padding-left: 8px;
    padding-right: var(--pad);
  }
  td.val {
    font-weight: 600;
  }
  .good {
    color: var(--good);
  }
  .bad {
    color: var(--bad);
  }
  .bars {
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
    border-color: var(--line-strong);
  }
  .bar {
    position: absolute;
    top: calc(50% - 8px);
    height: 16px;
  }
  .bar.gain {
    background: var(--good);
  }
  .bar.loss {
    background: var(--bad);
  }
  .bar.cost {
    background: var(--bench);
  }
  .bar.right {
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  .bar.left {
    border-radius: var(--radius-bar) 0 0 var(--radius-bar);
  }
  tfoot td,
  tfoot th {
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
  .total th,
  .total td {
    padding-top: 12px;
    padding-bottom: 2px;
    font-weight: 700;
  }
  @media (min-width: 720px) {
    .namecol {
      width: 280px;
    }
    .valcol {
      width: 150px;
    }
    .sub {
      display: block;
    }
    .hide-s,
    .axis .wide {
      display: inline;
    }
    .axis .narrow {
      display: none;
    }
  }
</style>
