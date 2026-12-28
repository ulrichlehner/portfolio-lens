<script lang="ts">
  import type { PageData } from '../lib/data';
  import { benchmarkOf } from '../lib/data';
  import { owned as ownedOf, topShare, treeGroups, type By, type Group, type MixRow } from '../lib/own';
  import { money, percent } from '../lib/format';
  import { concentrationHeadline, groupName } from '../lib/words';
  import { keep } from '../lib/route';
  import HoldSearch from '../components/HoldSearch.svelte';
  import Treemap from '../components/Treemap.svelte';
  import MixTable from '../components/MixTable.svelte';
  import Num from '../components/Num.svelte';

  let { data, params }: { data: PageData; params: URLSearchParams } = $props();

  const owned = $derived(ownedOf(data));
  const bench = $derived(benchmarkOf(data));
  const benchName = $derived(bench?.name ?? bench?.isin ?? null);
  const MIX_KNOWN = 0.8;
  const nextAttempt = $derived((data.run as { nextAttempt?: string | null }).nextAttempt ?? null);

  // the text of the company search, from the address at first
  const asked = () => params.get('find') ?? '';
  let text = $state(asked());
  // the treemap's state, from the address at first
  const start = () => {
    const o = ownedOf(data);
    const by: By = params.get('by') === 'country' ? 'country' : 'sector';
    const zoom = params.get('group');
    const box = params.get('box');
    const keys = new Set([...(o?.companies.map((c) => c.key) ?? []), ...(o?.others.map((x) => x.key) ?? [])]);
    const groups = o ? treeGroups(o, by).map((g) => g.key) : [];
    return {
      by,
      zoom: zoom && groups.includes(zoom) ? zoom : null,
      selected: box && (keys.has(box) || box.startsWith('rest|')) ? box : (o?.companies[0]?.key ?? null)
    };
  };
  let shown = $state(start());
  function remember() {
    keep('own', { by: shown.by === 'sector' ? null : shown.by, group: shown.zoom, box: shown.selected, find: text.trim() || null });
  }
  function change(s: { by: By; zoom: string | null; selected: string | null }) {
    shown = s;
    remember();
  }

  const pct = (v: number) => percent(v, { decimals: v >= 0.1 ? 0 : 1 });
  const fundsShare = $derived(owned ? owned.companiesShare - owned.directShare : 0);
  const other = (kind: string) => owned?.others.find((x) => x.kind === kind)?.share ?? 0;
  const madeOf = $derived(
    owned
      ? [
          { label: 'Companies inside your funds', share: fundsShare, cls: 'funds' },
          { label: 'Shares you hold directly', share: owned.directShare, cls: 'direct' },
          { label: 'Cash and other assets', share: other('CASH_OR_OTHER'), cls: 'other' },
          { label: 'Shares not tied to a company', share: other('UNGROUPED_EQUITY'), cls: 'other' },
          { label: 'Not looked inside yet', share: other('UNRESOLVED'), cls: 'open' }
        ].filter((s) => s.share > 0.0005)
      : []
  );
  const topTen = $derived(owned ? owned.companies.slice(0, 10) : []);
  const topMax = $derived(topTen[0]?.share ?? 1);

  function mixRows(groups: Group[], mix: MixRow[] | undefined, by: By): { label: string; you: number; bench: number | null }[] {
    if (!owned) return [];
    const of = owned.companiesShare || 1;
    const known = owned.benchmarkMix?.known || 1;
    const first = groups.slice(0, 6);
    const rows = first.map((g) => ({
      label: groupName(g.key, g.label, by),
      you: g.share / of,
      bench: mix ? (mix.find((m) => m.key === g.key)?.share ?? 0) / known : null
    }));
    const rest = groups.slice(6);
    if (rest.length) {
      const keys = new Set(first.map((g) => g.key));
      rows.push({
        label: 'Everything else',
        you: rest.reduce((a, g) => a + g.share, 0) / of,
        bench: mix ? mix.filter((m) => !keys.has(m.key)).reduce((a, m) => a + m.share, 0) / known : null
      });
    }
    return rows;
  }
  const mixUsable = $derived(!!owned?.benchmarkMix && owned.benchmarkMix.known >= MIX_KNOWN && !!benchName);
  const mixMissing = $derived(
    owned?.benchmarkMix && benchName && !mixUsable
      ? `Lens knows the line of business and country of only ${percent(owned.benchmarkMix.known, { decimals: 0 })} of ${benchName}, too little to compare.`
      : null
  );
</script>

<main>
  {#if !owned}
    <div class="grid">
      <section class="card s12 empty-state">
        <h1 class="display">What do I own?</h1>
        <p>
          Lens is still looking inside your funds. This view fills in once it has.
          {#if nextAttempt}It tries again after {new Date(nextAttempt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.{:else}It tries again with the next run.{/if}
        </p>
      </section>
    </div>
  {:else}
    {@const top = topShare(owned, 10)}
    <div class="grid">
      <section class="hero s5" aria-label="Summary">
        <div class="eyebrow">Today · looking inside your funds</div>
        <h1 class="display h1">{concentrationHeadline(owned.companies.length, top)}</h1>
        <p class="lead">
          {#if owned.directShare > fundsShare}Most of it is in shares you bought yourself, not inside funds.
          {:else if owned.directShare > 0}<Num text={pct(fundsShare)} /> of it sits inside your funds, <Num text={pct(owned.directShare)} /> in shares you bought yourself.
          {:else}All your companies sit inside your funds.{/if}
        </p>
      </section>

      <section class="card s7 facts" aria-labelledby="facts-title">
        <h2 class="sr-only" id="facts-title">Key facts</h2>
        <dl class="counts">
          <div><dt>companies</dt><dd class="display"><Num text={owned.companies.length.toLocaleString('en-US')} /></dd></div>
          <div><dt>{owned.funds.length === 1 ? 'fund' : 'funds'}</dt><dd class="display"><Num text={String(owned.funds.length)} /></dd></div>
          <div><dt>{owned.directCount === 1 ? 'direct share' : 'direct shares'}</dt><dd class="display"><Num text={String(owned.directCount)} /></dd></div>
        </dl>
        <dl class="biggest">
          <div><dt>Biggest company</dt><dd><strong>{owned.companies[0].label}</strong> <Num text={pct(owned.companies[0].share)} /></dd></div>
          {#if owned.funds[0]}<div><dt>Biggest fund</dt><dd><strong>{owned.funds[0].name}</strong> <Num text={pct(owned.funds[0].share)} /></dd></div>{/if}
          {#if owned.countries[0]}<div><dt>Biggest country</dt><dd><strong>{owned.countries[0].label}</strong> <Num text={pct(owned.countries[0].share)} /></dd></div>{/if}
        </dl>
      </section>

      <HoldSearch {data} {owned} {text} onchange={(t) => { text = t; remember(); }} />

      <section class="card s5 made" aria-labelledby="made-title">
        <div class="card-head"><h2 class="card-title" id="made-title">What it is made of</h2></div>
        <p class="card-note">Everything you own, about <Num text={money(owned.total, owned.currency, { decimals: 0 })} /></p>
        <div class="stack" aria-hidden="true">
          {#each madeOf as s}<span class="seg {s.cls}" style="flex:{s.share} 1 0"></span>{/each}
        </div>
        <ul class="madelist">
          {#each madeOf as s}
            <li><span class="sw {s.cls}"></span><span class="ml">{s.label}</span><span class="mv"><Num text={pct(s.share)} /></span></li>
          {/each}
        </ul>
      </section>

      <section class="card s7 top" aria-labelledby="top-title">
        <div class="card-head"><h2 class="card-title" id="top-title">Your ten biggest companies</h2></div>
        <p class="card-note">Share of everything you own, counting what sits inside your funds</p>
        <ul class="key" aria-hidden="true"><li><span class="sw direct"></span>Shares you hold directly</li><li><span class="sw funds"></span>Inside your funds</li></ul>
        <ol class="toplist">
          {#each topTen as c}
            <li>
              <span class="tl">{c.label}</span>
              <span class="tb" aria-hidden="true">
                {#if c.direct > 0}<span class="direct" style="width:{(c.direct / owned.total / topMax) * 100}%"></span>{/if}
                <span class="funds" style="width:{((c.share - c.direct / owned.total) / topMax) * 100}%"></span>
              </span>
              <span class="tv"><Num text={pct(c.share)} />{#if c.direct > 0}<span class="sr-only">, {pct(c.direct / owned.total)} held directly</span>{/if}</span>
            </li>
          {/each}
        </ol>
      </section>

      <Treemap {owned} benchmark={benchName} by={shown.by} zoom={shown.zoom} selected={shown.selected} onchange={change} />

      <MixTable
        title="Where the companies are"
        note="Share of your companies by country"
        rows={mixRows(owned.countries, mixUsable ? owned.benchmarkMix?.COUNTRY : undefined, 'country')}
        benchmark={mixUsable ? benchName : null}
        missing={mixMissing}
      />
      <MixTable
        title="What they do"
        note="Share of your companies by line of business"
        rows={mixRows(owned.sectors, mixUsable ? owned.benchmarkMix?.SECTOR : undefined, 'sector')}
        benchmark={mixUsable ? benchName : null}
        missing={mixMissing}
      />
      <p class="s12 foot">Shares are of everything you own unless a card says otherwise. Lens shows consequences, never advice.</p>
    </div>
  {/if}
</main>

<style>
  .empty-state {
    padding: var(--pad-lg);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .empty-state p {
    margin: 0;
    color: var(--ink-2);
  }
  .hero {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: var(--pad-lg);
    border-radius: var(--radius-card);
    background: var(--hero-bg);
    color: var(--hero-ink);
    box-shadow: var(--shadow-hero);
  }
  .eyebrow {
    font-size: var(--fs-small);
    font-weight: 500;
    color: var(--hero-ink-2);
  }
  .h1 {
    font-size: clamp(30px, 8vw, 40px);
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.02em;
  }
  .lead {
    margin: 0;
    font-size: var(--fs-lead);
    line-height: 1.45;
    color: var(--hero-ink-2);
  }
  .facts {
    padding: var(--pad);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 20px;
  }
  dl {
    margin: 0;
  }
  dd {
    margin: 0;
  }
  .counts {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .counts div {
    display: flex;
    flex-direction: column-reverse;
    gap: 2px;
  }
  .counts dd {
    font-size: 34px;
    font-weight: 700;
    line-height: 1.1;
  }
  .counts dt {
    font-size: var(--fs-small);
    color: var(--ink-3);
  }
  .biggest {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    border-top: 1px solid var(--line);
  }
  .biggest div {
    display: grid;
    grid-template-columns: 130px minmax(0, 1fr);
    gap: 12px;
    padding: 10px 0;
    border-bottom: 1px solid var(--line);
    font-size: var(--fs-small);
  }
  .biggest dt {
    color: var(--ink-3);
  }
  .biggest dd {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  .biggest strong {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .made,
  .top {
    padding: var(--pad) 0;
    display: flex;
    flex-direction: column;
  }
  .stack {
    display: flex;
    gap: 2px;
    height: 14px;
    margin: 0 var(--pad) 16px;
  }
  .seg:first-child {
    border-radius: var(--radius-bar) 0 0 var(--radius-bar);
  }
  .seg:last-child {
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  .funds {
    background: var(--tm3);
  }
  .direct {
    background: var(--tm1);
  }
  .other {
    background: var(--tm-other);
  }
  .open {
    background: var(--tm-rest);
  }
  .madelist,
  .key,
  .toplist {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .madelist {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .madelist li {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px var(--pad);
    font-size: var(--fs-small);
  }
  .madelist li:nth-child(even),
  .toplist li:nth-child(even) {
    background: var(--stripe);
  }
  .sw {
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: 2px;
  }
  .ml {
    flex: 1;
  }
  .mv,
  .tv {
    font-weight: 600;
  }
  .key {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: -6px var(--pad) 10px;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .key li {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .toplist li {
    display: grid;
    grid-template-columns: minmax(0, 11em) minmax(0, 1fr) 4em;
    align-items: center;
    gap: 12px;
    padding: 7px var(--pad);
    font-size: var(--fs-small);
  }
  .tl {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tb {
    display: flex;
    height: 10px;
  }
  .tb span:last-child {
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  .tv {
    text-align: right;
  }
  .foot {
    margin: 0;
    font-size: var(--fs-label);
    line-height: 1.5;
    color: var(--ink-3);
  }
</style>
