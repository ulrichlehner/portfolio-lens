<script lang="ts">
  import type { PageData } from '../lib/data';
  import { day, money, percent } from '../lib/format';
  import { chartPeriods, overall, percentOf, priceDayName, rowsOf, thisYear, type Today } from '../lib/today';
  import { noYearly } from '../lib/words';
  import FigureTile from '../components/FigureTile.svelte';
  import GainSources from '../components/GainSources.svelte';
  import HeldTable from '../components/HeldTable.svelte';
  import TodayHero from '../components/TodayHero.svelte';
  import ValueChart from '../components/ValueChart.svelte';

  // "Today": the plain figures of the held funds and shares, without a benchmark (change add-today-view).
  let { data, today }: { data: PageData; today: Today } = $props();

  const currency = $derived(data.performance.reportingCurrency ?? 'EUR');
  const rows = $derived(rowsOf(data, today));
  const total = $derived(overall(today));
  const year = $derived(thisYear(today));
  const yearShare = $derived(year && percentOf(year));
  const rate = $derived(today.yearly.rate);
  const tone = (v: number) => (v > 0 ? 'good' : v < 0 ? 'bad' : '');
  const MISSING = 'Portfolio Performance did not deliver this figure.';

  const ICON = {
    wallet: 'M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7zm0 0V6a2 2 0 0 1 2-2h11M16 13.5h2',
    up: 'M3 17l6-6 4 4 8-8M15 7h6v6',
    year: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'
  };
</script>

<main>
  <div class="grid">
    <TodayHero {today} {rows} {currency} />
    {#if chartPeriods(today).length > 0}
      <ValueChart {today} {currency} />
    {:else}
      <section class="card s7 nochart">
        <h2 class="card-title">Value over time</h2>
        <p>The chart needs the values of earlier days from Portfolio Performance. It appears after the next run that has them.</p>
      </section>
    {/if}
    <FigureTile
      label="Money you put in"
      value={total ? money(total.putIn, currency) : '–'}
      note={total ? `What you paid in, minus what you took out${today.firstTrade ? `, since ${day(today.firstTrade)}` : ''}` : MISSING}
      icon={ICON.wallet}
    />
    <FigureTile
      label="This year"
      value={year ? money(year.gain, currency, { signed: true }) : '–'}
      tone={year ? tone(year.gain) : ''}
      note={year ? `${yearShare != null ? `${percent(yearShare, { signed: true })} so far this year. ` : ''}Money you added does not count as a gain.` : MISSING}
      icon={ICON.up}
    />
    <FigureTile
      label="Return a year"
      value={rate != null ? percent(rate, { signed: true }) : '–'}
      tone={rate != null ? tone(rate) : ''}
      note={rate == null
        ? noYearly(today.yearly.missing)
        : rate >= 0
          ? `Like a savings account that paid ${percent(rate)} interest a year on your money, from the day you put it in.`
          : `Your money lost ${percent(-rate)} a year on average, from the day you put it in.`}
      term="Its name: internal rate of return (IRR)"
      icon={ICON.year}
    />
    {#if today.parts}<GainSources parts={today.parts} firstTrade={today.firstTrade} {currency} />{/if}
    <HeldTable {rows} dayName={priceDayName(today)} {currency} />
    <p class="s12 foot">Gains count dividends, fees and the taxes you have paid. Taxes on gains you have not taken yet are not taken off.</p>
  </div>
</main>

<style>
  .grid {
    padding-top: 8px;
  }
  .nochart {
    padding: var(--pad-lg);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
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
</style>
