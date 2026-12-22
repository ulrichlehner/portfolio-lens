<script lang="ts">
  import type { PageData, PeriodKind } from '../lib/data';
  import { benchmarkOf, coverage, goldOf, shownPeriods, signalsInOrder, windowOf, years, perYear } from '../lib/data';
  import { day, money, percent } from '../lib/format';
  import { COVERAGE_WARNING, PERIOD_SHORT, signalWords, noComparison } from '../lib/words';
  import Hero from '../components/Hero.svelte';
  import GrowthChart from '../components/GrowthChart.svelte';
  import FigureTile from '../components/FigureTile.svelte';
  import GapDrivers from '../components/GapDrivers.svelte';
  import WorthALook from '../components/WorthALook.svelte';
  import OldPrices from '../components/OldPrices.svelte';
  import Segmented from '../components/Segmented.svelte';
  import { shared } from '../lib/period.svelte';
  import { keep } from '../lib/route';

  let { data }: { data: PageData } = $props();

  const periods = $derived(shownPeriods(data).filter((p) => p.beforeTax));
  const initial = (): PeriodKind => {
    const kinds = shownPeriods(data).filter((p) => p.beforeTax).map((p) => p.kind);
    if (shared.period && kinds.includes(shared.period)) return shared.period;
    return kinds.includes('ONE_YEAR') ? 'ONE_YEAR' : (kinds[0] ?? 'ONE_YEAR');
  };
  let kind = $state<PeriodKind>(initial());
  function pick(id: PeriodKind) {
    kind = id;
    shared.period = id;
    keep('doing', {});
  }
  const period = $derived(periods.find((p) => p.kind === kind));
  const win = $derived(windowOf(data, kind));
  const yearsOf = (k: PeriodKind) => {
    const w = windowOf(data, k);
    return w ? years(w.opening, w.closing) : 1;
  };
  const slots = $derived(Math.max(0, ...periods.map((p) => p.compare.drivers.drags.length + p.compare.drivers.lifts.length)));
  const others = $derived(periods.map((p) => ({ period: p, years: yearsOf(p.kind) })));
  const y = $derived(win ? years(win.opening, win.closing) : 1);
  const currency = $derived(data.performance.reportingCurrency ?? 'EUR');
  const bench = $derived(benchmarkOf(data));
  const benchName = $derived(bench?.name ?? bench?.isin ?? 'the benchmark');
  const gold = $derived(goldOf(data));
  const owned = $derived(data.lookThrough.COMPANY?.denominator?.amount ?? null);
  const cover = $derived(coverage(data));
  const signals = $derived(signalsInOrder(data));
  const look = $derived(signals.slice(0, 3).map((s) => signalWords(s, data, benchName)));
  const rate = $derived(data.performance.taxRate?.set ? data.performance.taxRate.rate : null);

  const ICON = {
    wallet: 'M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7zm0 0V6a2 2 0 0 1 2-2h11M16 13.5h2',
    up: 'M3 17l6-6 4 4 8-8M15 7h6v6',
    tax: 'M19 5L5 19M7.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM16.5 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z'
  };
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

{#if !period || !period.beforeTax}
  <div class="grid">
    <section class="card s12 empty-state">
      <h1 class="display">How am I doing?</h1>
      <p>{bench ? noComparison(data, benchName) : 'Lens compares your portfolio with a benchmark fund. Set one in the configuration (LENS_BENCHMARK) to see how you are doing.'}</p>
    </section>
  </div>
{:else}
  {@const b = period.beforeTax}
  <div class="grid">
    <Hero {period} years={y} {others} benchmark={benchName} {currency} />
    {#if period.compare.growth.length > 1}
      <GrowthChart points={period.compare.growth} benchmark={benchName} gold={gold?.name ?? null} {currency} />
    {:else}
      <section class="card s7 nochart"><h2 class="card-title">How {money(100, currency, { decimals: 0 })} grew</h2><p>The month-by-month line needs monthly prices of {benchName} for this period. It appears after the next run that has them.</p></section>
    {/if}
    <FigureTile label="What you own today" value={owned != null ? money(owned, currency) : '–'} note="Funds and shares, without cash" icon={ICON.wallet} />
    <FigureTile
      label="Your return"
      value={percent(b.portfolioReturn, { signed: true })}
      note={(y > 1 ? `${percent(perYear(b.portfolioReturn, y), { signed: true })} a year · ` : '') + `${benchName} ${percent(b.benchmarkReturn, { signed: true })}`}
      icon={ICON.up}
    />
    {#if b.afterTax}
      <FigureTile
        label="Gap after taxes"
        value={money(b.afterTax.difference, currency, { signed: true })}
        tone={b.afterTax.difference < 0 ? 'bad' : 'good'}
        note={`Estimate if both were sold today${rate != null ? `, at ${percent(rate, { decimals: rate * 1000 % 10 === 0 ? 0 : 1 })} tax` : ''}`}
        icon={ICON.tax}
      />
    {:else}
      <FigureTile label="Gap after taxes" value="–" note="Set your tax rate to see it" icon={ICON.tax} />
    {/if}
    <GapDrivers drags={period.compare.drivers.drags} lifts={period.compare.drivers.lifts} benchmark={benchName} {currency} againstBenchmark={period.compare.drivers.againstBenchmark} {slots} more={`#drove?period=${kind}`} />
    <WorthALook items={look} total={signals.length} />
    <p class="s12 foot">
      {#if cover != null && cover < COVERAGE_WARNING}<strong class="warn">Lens could look inside only {percent(cover, { decimals: 0 })} of what you own,</strong> so company figures are incomplete.
      {:else if cover != null}Lens could look inside the funds that make up {percent(cover, { decimals: 0 })} of what you own.{/if}
      Compared before taxes unless stated: taxes depend on when you sell and on your own situation, not on how good the investments are. Lens shows consequences, never advice.
    </p>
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
  .foot {
    margin: 0;
    font-size: var(--fs-label);
    line-height: 1.5;
    color: var(--ink-3);
  }
  .warn {
    color: var(--bad);
  }
</style>
