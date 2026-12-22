<script lang="ts">
  import type { PageData, PeriodKind } from '../lib/data';
  import { benchmarkOf, shownPeriods, windowOf } from '../lib/data';
  import { addsUp, balance, holdings, type SortKey } from '../lib/drove';
  import { day, money } from '../lib/format';
  import { droveHeadline, droveLine, PERIOD_LONG, PERIOD_SHORT, noComparison } from '../lib/words';
  import { shared } from '../lib/period.svelte';
  import { keep } from '../lib/route';
  import OldPrices from '../components/OldPrices.svelte';
  import Segmented from '../components/Segmented.svelte';
  import GapBars from '../components/GapBars.svelte';
  import HoldingsTable from '../components/HoldingsTable.svelte';
  import Num from '../components/Num.svelte';
  import { long, shown } from '../lib/lists';

  // What drove it?: which holdings made the gap to the benchmark, and when it opened.
  let { data, params }: { data: PageData; params: URLSearchParams } = $props();

  const periods = $derived(shownPeriods(data).filter((p) => p.beforeTax));
  const initial = (): PeriodKind => {
    const kinds = shownPeriods(data).filter((p) => p.beforeTax).map((p) => p.kind);
    const asked = (params.get('period') ?? shared.period) as PeriodKind | null;
    if (asked && kinds.includes(asked)) return asked;
    return kinds.includes('ONE_YEAR') ? 'ONE_YEAR' : (kinds[0] ?? 'ONE_YEAR');
  };
  let kind = $state<PeriodKind>(initial());
  const sortOf = (): SortKey => (params.get('sort') === 'share' ? 'share' : 'effect');
  let by = $state<SortKey>(sortOf());
  const allOf = () => params.get('all') === '1';
  let all = $state(allOf());
  function save() {
    keep('drove', { period: kind, sort: by === 'share' ? 'share' : null, all: all ? '1' : null });
  }
  function toggleAll() {
    all = !all;
    save();
  }
  function pick(id: PeriodKind) {
    kind = id;
    shared.period = id;
    save();
  }
  function sort(id: SortKey) {
    by = id;
    save();
  }

  const period = $derived(periods.find((p) => p.kind === kind));
  const win = $derived(windowOf(data, kind));
  const currency = $derived(data.performance.reportingCurrency ?? 'EUR');
  const bench = $derived(benchmarkOf(data));
  const benchName = $derived(bench?.name ?? bench?.isin ?? 'the benchmark');
  const list = $derived(holdings(data, kind));
  const counts = $derived(periods.map((p) => holdings(data, p.kind).length));
  const slots = $derived(Math.max(0, ...counts.map((n) => shown(n, all))));
  const toggle = $derived(counts.some(long));
  // the hero and the chart of every period, laid out in the same cells, so a period change moves nothing
  const facts = (k: PeriodKind) => {
    const p = periods.find((x) => x.kind === k)!;
    const hs = holdings(data, k);
    const net = p.beforeTax!.difference;
    const b = balance(hs, net);
    const compared = hs.filter((h) => h.effect != null).sort((x, y) => y.effect! - x.effect!);
    const ahead = net >= 0;
    const top = ahead ? compared[0] : compared[compared.length - 1];
    return { k, net, b, ahead, top };
  };
  const variants = $derived([kind, ...periods.map((p) => p.kind).filter((k) => k !== kind)].map(facts));
  const bMax = (b: ReturnType<typeof balance>) => Math.max(1, b.helped.sum, -b.cost.sum);
  const stretches = $derived(period?.compare.stretches ?? null);
  const note = $derived.by(() => {
    if (!stretches || !period?.beforeTax) return null;
    const parts: string[] = [];
    if (stretches.some((s) => s.partial)) parts.push('Some stretches miss part of the money, so they are rough.');
    if (!addsUp(stretches, period.beforeTax.difference))
      parts.push(`The bars need not add up to the ${money(period.beforeTax.difference, currency, { signed: true, decimals: 0 })} of the whole period: each stretch starts again from what you held then.`);
    return parts.length ? parts.join(' ') : null;
  });
</script>

<main>
<div class="controls" role="group" aria-label="Period and comparison">
  {#if periods.length > 0}
    <Segmented label="Period" options={periods.map((p) => ({ id: p.kind, label: PERIOD_SHORT[p.kind] }))} value={kind} onpick={(id) => pick(id as PeriodKind)} />
  {/if}
  {#if bench}<div class="bench"><span class="label">Compared with</span> <strong>{benchName}</strong></div>{/if}
  {#if win}<div class="asof">Prices as of {day(win.closing)}</div>{/if}
</div>
{#if period}<OldPrices {data} />{/if}

{#if !period || !period.beforeTax || list.length === 0}
  <div class="grid">
    <section class="card s12 empty-state">
      <h1 class="display">What drove it?</h1>
      <p>{bench ? noComparison(data, benchName) : 'Lens compares each holding with the same money in a benchmark fund. Set one in the configuration (LENS_BENCHMARK) to see what drove your result.'}</p>
    </section>
  </div>
{:else}
  <div class="grid">
    <section class="hero s5" aria-label="Summary">
      <div class="top">
        <div class="stack">
          {#each variants as v, i (v.k)}<div class="eyebrow" class:ghost={i > 0} aria-hidden={i > 0 ? 'true' : undefined}>{PERIOD_LONG[v.k]} · compared with {benchName}</div>{/each}
        </div>
        <div class="stack">
          {#each variants as v, i (v.k)}
            {#if i === 0}<h1 class="display h1">{v.top ? droveHeadline(v.top.name, v.ahead) : 'No holding could be compared.'}</h1>
            {:else}<div class="display h1 ghost" aria-hidden="true">{v.top ? droveHeadline(v.top.name, v.ahead) : 'No holding could be compared.'}</div>{/if}
          {/each}
        </div>
        <div class="stack">
          {#each variants as v, i (v.k)}<p class="lead" class:ghost={i > 0} aria-hidden={i > 0 ? 'true' : undefined}>{droveLine(v.b.helped.count, v.b.cost.count, v.b.compared, benchName)}</p>{/each}
        </div>
      </div>
      {#key kind}
        {@const v = variants[0]}
        <dl class="balance">
          <div class="row">
            <dt><strong>Helped</strong> · {v.b.helped.count === 1 ? '1 holding' : `${v.b.helped.count} holdings`}</dt>
            <dd class="display"><Num text={money(v.b.helped.sum, currency, { signed: true, decimals: 0 })} /></dd>
            <span class="track" aria-hidden="true"><span class="good" style="width:{(v.b.helped.sum / bMax(v.b)) * 100}%"></span></span>
          </div>
          <div class="row">
            <dt><strong>Cost you</strong> · {v.b.cost.count === 1 ? '1 holding' : `${v.b.cost.count} holdings`}</dt>
            <dd class="display"><Num text={money(v.b.cost.sum, currency, { signed: true, decimals: 0 })} /></dd>
            <span class="track" aria-hidden="true"><span class="bad" style="width:{(-v.b.cost.sum / bMax(v.b)) * 100}%"></span></span>
          </div>
          <div class="row rest">
            <dt>Cash, fees and taxes</dt>
            <dd><Num text={Math.abs(v.b.rest) < 0.5 ? money(0, currency, { decimals: 0 }) : money(v.b.rest, currency, { signed: true, decimals: 0 })} /></dd>
          </div>
          <div class="net">
            <dt>{v.ahead ? 'Leaves you ahead by' : 'Leaves you behind by'}</dt>
            <dd class="display {v.ahead ? 'good' : 'bad'}"><Num text={money(Math.abs(v.net), currency, { decimals: 0 })} /></dd>
          </div>
        </dl>
      {/key}
    </section>
    {#if stretches && stretches.length > 0}
      {#key kind}<GapBars {stretches} benchmark={benchName} {currency} {note} />{/key}
    {:else}
      <section class="card s7 nochart"><h2 class="card-title">When the gap opened</h2><p>The gap per quarter or year appears after the next run that compares with {benchName}.</p></section>
    {/if}
    <HoldingsTable {list} benchmark={benchName} {currency} {by} onsort={sort} {slots} {all} ontoggle={toggleAll} {toggle} />
    <p class="s12 foot">Before taxes. Each holding is compared with the same money, bought and sold on the same days, in {benchName}. Lens shows consequences, never advice.</p>
  </div>
{/if}
</main>

<style>
  .controls {
    max-width: 1280px;
    margin: 0 auto;
    padding: 8px var(--gutter) 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .bench,
  .asof {
    font-size: var(--fs-small);
    color: var(--ink-3);
  }
  .bench strong {
    color: var(--ink);
    font-weight: 600;
  }
  @media (min-width: 720px) {
    .controls {
      flex-direction: row;
      flex-wrap: wrap;
      align-items: center;
      gap: 14px 28px;
    }
    .asof {
      margin-left: auto;
    }
  }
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
  .stack {
    display: grid;
  }
  .stack > * {
    grid-area: 1 / 1;
  }
  .ghost {
    visibility: hidden;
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
  .balance {
    margin: auto 0 0;
    padding-top: 20px;
    border-top: 1px solid var(--hero-line);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 6px 12px;
  }
  dt {
    font-size: var(--fs-body);
    color: var(--hero-ink-2);
  }
  dt strong {
    color: var(--hero-ink);
    font-weight: 600;
  }
  dd {
    margin: 0;
    white-space: nowrap;
  }
  .row dd {
    font-size: 20px;
    font-weight: 700;
  }
  .row.rest dd {
    font-size: var(--fs-body);
    font-weight: 600;
    font-family: inherit;
  }
  .track {
    grid-column: 1 / -1;
    height: 10px;
  }
  .track span {
    display: block;
    height: 10px;
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  .track .good {
    background: var(--hero-good);
  }
  .track .bad {
    background: var(--hero-bad);
  }
  .net {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    padding-top: 14px;
    border-top: 1px solid var(--hero-line);
  }
  .net dt {
    font-weight: 600;
    color: var(--hero-ink);
  }
  .net dd {
    font-size: 26px;
    font-weight: 700;
  }
  .net .good {
    color: var(--hero-good);
  }
  .net .bad {
    color: var(--hero-bad);
  }
  .foot {
    margin: 0;
    font-size: var(--fs-label);
    line-height: 1.5;
    color: var(--ink-3);
  }
</style>
