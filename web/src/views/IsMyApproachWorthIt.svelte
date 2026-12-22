<script lang="ts">
  import type { PageData } from '../lib/data';
  import { benchmarkOf, perYear, windowOf, years as yearsBetween } from '../lib/data';
  import { bets as betsOf, drops, holdingCount, verdictWords } from '../lib/approach';
  import OldPrices from '../components/OldPrices.svelte';
  import { money, percent, points } from '../lib/format';
  import { approachHeadline, levelWords, yearsLine, noComparison } from '../lib/words';
  import YearBars from '../components/YearBars.svelte';
  import Num from '../components/Num.svelte';
  import { long, shown, TOP } from '../lib/lists';

  // Is my approach worth it?: the person's mix against holding the benchmark alone, since the first trade.
  let { data }: { data: PageData } = $props();

  const since = $derived(data.periods.find((p) => p.kind === 'SINCE_FIRST_TRADE' && p.beforeTax) ?? null);
  const win = $derived(windowOf(data, 'SINCE_FIRST_TRADE'));
  const currency = $derived(data.performance.reportingCurrency ?? 'EUR');
  const bench = $derived(benchmarkOf(data));
  const benchName = $derived(bench?.name ?? bench?.isin ?? 'the benchmark');
  const strategy = $derived(data.strategy ?? null);
  const years = $derived(strategy?.evidence?.years ?? []);
  const ahead = $derived(years.filter((r) => r.portfolio > r.benchmark).length);
  const yrs = $derived(win ? yearsBetween(data.performance.comparisonStart ?? win.opening, win.closing) : 1);
  const facts = $derived.by(() => {
    if (!since?.beforeTax) return null;
    const b = since.beforeTax;
    return { b, ahead: b.difference >= 0, yearly: perYear(b.portfolioReturn, yrs) - perYear(b.benchmarkReturn, yrs) };
  });
  const level = $derived(since?.compare.reading ? levelWords(since.compare.reading.level) : null);
  const drop = $derived(since ? drops(since.compare.growth) : null);
  const fees = $derived(strategy?.cost?.funds ?? null);
  const count = $derived(holdingCount(data));
  const price = $derived.by(() => {
    const parts: string[] = [];
    if (drop && drop.you < drop.benchmark - 0.005) parts.push('deeper drops');
    if (fees && fees.portfolio > fees.benchmark * 1.05) parts.push('higher fees');
    if (drop && drop.you > drop.benchmark + 0.005) parts.push('shallower drops');
    if (fees && fees.portfolio < fees.benchmark * 0.95) parts.push('lower fees');
    return parts.length ? `${parts.join(' and ').replace(/^./, (c) => c.toUpperCase())} than one fund.` : 'About the same drops and fees as one fund.';
  });
  const bets = $derived(betsOf(data));
  // long lists show their top ten first (change shorten-long-lists)
  let allBets = $state(false);
  const betRows = $derived(bets.slice(0, shown(bets.length, allBets)));
  const betMax = $derived(Math.max(1, ...bets.map((r) => Math.abs(r.moneyExcess))));
  const leftOut = $derived(Object.values(strategy?.bets?.leftOut ?? {}).reduce((a, n) => a + n, 0));
  const pct0 = (v: number) => percent(v, { decimals: 0 });
  const cards = $derived([
    {
      title: 'Deepest drop',
      note: 'The biggest fall from a high, at month ends, since your first trade',
      you: drop ? percent(drop.you, { decimals: 0 }) : null,
      bench: drop ? percent(drop.benchmark, { decimals: 0 }) : null,
      a: drop ? Math.abs(drop.you) : 0,
      b: drop ? Math.abs(drop.benchmark) : 0,
      missing: 'Appears after a run with monthly prices.'
    },
    {
      title: 'Fund fees a year',
      note: fees?.unknown.length ? `What the funds take out each year, without ${fees.unknown.join(', ')} (costs unknown)` : 'What the funds take out of your money each year, at today’s values',
      you: fees ? money(fees.portfolio, currency, { decimals: 0 }) : null,
      bench: fees ? money(fees.benchmark, currency, { decimals: 0 }) : null,
      a: fees?.portfolio ?? 0,
      b: fees?.benchmark ?? 0,
      missing: `Lens does not know the running costs of ${benchName} yet.`
    },
    {
      title: 'Things to look after',
      note: 'Holdings you follow, rebalance and file taxes for',
      you: count === 1 ? '1 holding' : `${count} holdings`,
      bench: '1 fund',
      a: count,
      b: 1,
      missing: ''
    }
  ]);
</script>

<main>
{#if facts}<OldPrices {data} />{/if}
{#if !facts || !since}
  <div class="grid">
    <section class="card s12 empty-state">
      <h1 class="display">Is my approach worth it?</h1>
      <p>{bench ? noComparison(data, benchName) : 'Lens compares your mix with holding one benchmark fund. Set one in the configuration (LENS_BENCHMARK) to see whether your approach is worth it.'}</p>
    </section>
  </div>
{:else}
  <div class="grid">
    <section class="hero s5" aria-label="Summary">
      <div class="top">
        <div class="eyebrow">Since your first trade · your mix or one fund</div>
        <h1 class="display h1">{approachHeadline(money(Math.abs(facts.b.difference), currency, { decimals: 0 }), facts.ahead, benchName)}</h1>
        <p class="lead">{yearsLine(ahead, years.map((r) => r.year))}</p>
      </div>
      <dl>
        <dt>Per year</dt>
        <dd><strong class={facts.ahead ? 'good' : 'bad'}><Num text={points(facts.yearly)} /></strong> {facts.yearly >= 0 ? 'more return each year' : 'less return each year'}</dd>
        <dt>How sure</dt>
        <dd>{#if level}<strong>{level.tag}</strong> {level.line}{:else}<strong>Too early to tell.</strong> It needs three years of monthly returns.{/if}</dd>
        <dt>The price</dt>
        <dd><strong>{count === 1 ? '1 holding' : `${count} holdings`} to look after.</strong> {price}</dd>
      </dl>
    </section>
    {#if years.length > 0}
      <YearBars {years} benchmark={benchName} />
    {:else}
      <section class="card s7 nochart"><h2 class="card-title">Year by year</h2><p>The comparison by calendar year needs one complete calendar year with prices of {benchName}. It appears after the first one.</p></section>
    {/if}
    {#each cards as c}
      <section class="card s4 cmp">
        <div class="card-head"><h2 class="card-title">{c.title}</h2></div>
        <p class="card-note">{c.note}</p>
        {#if c.you != null && c.bench != null}
          {@const max = Math.max(c.a, c.b) || 1}
          <div class="pair">
            <div class="line"><span>Your mix</span><strong><Num text={c.you} /></strong></div>
            <span class="track" aria-hidden="true"><span class="you" style="width:{(c.a / max) * 100}%"></span></span>
            <div class="line"><span>{benchName} alone</span><strong class="dim"><Num text={c.bench} /></strong></div>
            <span class="track" aria-hidden="true"><span class="bench" style="width:{(c.b / max) * 100}%"></span></span>
          </div>
        {:else}
          <p class="missing">{c.missing}</p>
        {/if}
      </section>
    {/each}
    {#if bets.length > 0}
      {@const max = betMax}
      <section class="card s12 bets" aria-labelledby="bets-title">
        <div class="card-head"><h2 class="card-title" id="bets-title">Your bets</h2></div>
        <p class="card-note">Your core funds and each holding that bets on something else, against the same money in {benchName}</p>
        <table>
          <colgroup><col /><col class="m sharecol" /><col class="barcol" /><col class="valcol" /><col class="m verdictcol" /></colgroup>
          <thead>
            <tr>
              <th scope="col" class="name">Part</th>
              <th scope="col" class="m r">Share of your money</th>
              <th scope="col" class="bars"><span class="ends"><span>Cost you</span><span>Helped</span></span><span class="sr-only">Effect</span></th>
              <th scope="col" class="val">Difference</th>
              <th scope="col" class="m">Luck or not</th>
            </tr>
          </thead>
          <tbody>
            {#each betRows as r (r.key)}
              {@const w = (Math.abs(r.moneyExcess) / max) * 46}
              <tr>
                <td class="name">
                  <span class="nm" title={r.core ? undefined : r.label}>{r.core ? 'Your core funds' : r.label}</span>
                  {#if r.core}{@const names = r.members.map((m) => m.name).join(', ')}<span class="sub clamp" title={names}>{names}</span>{/if}
                  <span class="sub only-s"><Num text={pct0(r.share)} /> of your money · {verdictWords(r)}</span>
                </td>
                <td class="m r"><Num text={pct0(r.share)} /></td>
                <td class="bars" aria-hidden="true">
                  <span class="field">
                    <span class="bar {r.moneyExcess < 0 ? 'bad' : 'good'}" style={r.moneyExcess < 0 ? `left:${50 - w}%;width:${w}%` : `left:50%;width:${w}%`}></span>
                    <span class="zero"></span>
                  </span>
                </td>
                <td class="val {r.moneyExcess < 0 ? 'bad' : 'good'}"><Num text={money(r.moneyExcess, currency, { signed: true, decimals: 0 })} /></td>
                <td class="m verdict">{verdictWords(r)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if long(bets.length)}
          <div class="more"><button type="button" aria-expanded={allBets} onclick={() => (allBets = !allBets)}>{allBets ? `Show the top ${TOP}` : `Show all ${bets.length} parts`}</button></div>
        {/if}
        {#if leftOut > 0}<p class="left">{leftOut === 1 ? '1 holding is' : `${leftOut} holdings are`} left out because Portfolio Performance has incomplete trades for {leftOut === 1 ? 'it' : 'them'}.</p>{/if}
      </section>
    {/if}
    <p class="s12 foot">Before taxes, because taxes depend on when you sell and on your own situation. Your mix is compared with the same money, bought and sold on the same days, in {benchName}. Past results say little about future ones. Lens shows consequences, never advice.</p>
  </div>
{/if}
</main>

<style>
  .empty-state,
  .nochart {
    padding: var(--pad-lg);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .empty-state p,
  .nochart p {
    margin: 0;
    color: var(--ink-2);
    line-height: 1.5;
  }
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
  .h1 {
    margin: 0;
    font-size: clamp(28px, 7.5vw, 36px);
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: -0.02em;
    text-wrap: balance;
  }
  .lead {
    margin: 0;
    font-size: var(--fs-lead);
    line-height: 1.45;
    color: var(--hero-ink-2);
  }
  dl {
    margin: auto 0 0;
    padding-top: 20px;
    border-top: 1px solid var(--hero-line);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 4px 16px;
  }
  dt {
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--hero-ink-2);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  dd {
    margin: 0 0 12px;
    font-size: var(--fs-lead);
    line-height: 1.4;
    color: var(--hero-ink-2);
  }
  dd strong {
    color: var(--hero-ink);
  }
  dd .good {
    color: var(--hero-good);
  }
  dd .bad {
    color: var(--hero-bad);
  }
  @media (min-width: 560px) {
    dl {
      grid-template-columns: 7em minmax(0, 1fr);
    }
    dt {
      padding-top: 4px;
    }
  }
  .cmp {
    padding: var(--pad) 0;
    display: flex;
    flex-direction: column;
  }
  .pair {
    margin-top: auto;
    padding: 0 var(--pad);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .line {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .line strong {
    font-size: var(--fs-h2);
    color: var(--ink);
  }
  .line strong.dim {
    color: var(--ink-2);
  }
  .track {
    height: 10px;
    margin-bottom: 8px;
  }
  .track span {
    display: block;
    height: 10px;
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  .track .you {
    background: var(--you);
  }
  .track .bench {
    background: var(--bench);
  }
  .missing {
    margin: auto var(--pad) 0;
    font-size: var(--fs-small);
    color: var(--ink-3);
  }
  .bets {
    padding: var(--pad) 0 18px;
    overflow: hidden;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: var(--fs-body);
  }
  .m {
    display: none;
  }
  .barcol {
    width: 26%;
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
    .verdictcol {
      width: 22%;
    }
    .barcol {
      width: 24%;
    }
    .valcol {
      width: 120px;
    }
    .only-s {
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
    padding-right: 24px;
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
    display: block;
    overflow-wrap: anywhere;
  }
  .sub {
    display: block;
    margin-top: 2px;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  /* long names show at most two lines; the full text stays in the page for screen readers and in the title */
  .nm,
  .clamp {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }
  tbody tr:nth-child(even) {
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
  .zero {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    border-left: 1px solid var(--line-strong);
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
  .val {
    text-align: right;
    padding-right: var(--pad);
    padding-left: 8px;
    font-weight: 600;
  }
  td.val {
    padding-right: 24px;
  }
  .val.good {
    color: var(--good);
  }
  .val.bad {
    color: var(--bad);
  }
  .verdict {
    font-size: var(--fs-small);
    color: var(--ink-2);
    padding-right: var(--pad);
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
  .left {
    margin: 12px var(--pad) 0;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .foot {
    margin: 0;
    font-size: var(--fs-label);
    line-height: 1.5;
    color: var(--ink-3);
  }
</style>
