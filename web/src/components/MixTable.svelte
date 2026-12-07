<script lang="ts">
  import { percent } from '../lib/format';
  import Num from './Num.svelte';

  // Your shares by a grouping next to the benchmark's: one row per group, the rest together in the last row.
  let {
    title,
    note,
    rows,
    benchmark,
    missing
  }: {
    title: string;
    note: string;
    rows: { label: string; you: number; bench: number | null }[];
    benchmark: string | null;
    missing: string | null;
  } = $props();

  const max = $derived(Math.max(0.0001, ...rows.flatMap((r) => [r.you, r.bench ?? 0])));
  const w = (v: number) => `width:${Math.max(1, (v / max) * 100)}%`;
</script>

<section class="card s6 mix">
  <div class="card-head"><h2 class="card-title">{title}</h2></div>
  <p class="card-note">{note}</p>
  {#if benchmark}
    <ul class="key" aria-hidden="true"><li><span class="sw you"></span>You</li><li><span class="sw bench"></span>{benchmark}</li></ul>
  {/if}
  <table>
    <thead>
      <tr><th scope="col">Group</th><th scope="col" class="v">You</th>{#if benchmark}<th scope="col" class="v"><span class="sr-only">{benchmark}</span><span aria-hidden="true">Benchmark</span></th>{/if}</tr>
    </thead>
    <tbody>
      {#each rows as r}
        <tr>
          <th scope="row">
            <span class="label">{r.label}</span>
            <span class="bars" aria-hidden="true">
              <span class="bar you" style={w(r.you)}></span>
              {#if benchmark && r.bench != null}<span class="bar bench" style={w(r.bench)}></span>{/if}
            </span>
          </th>
          <td class="v"><Num text={percent(r.you, { decimals: 0 })} /></td>
          {#if benchmark}<td class="v muted">{#if r.bench != null}<Num text={percent(r.bench, { decimals: 0 })} />{:else}–{/if}</td>{/if}
        </tr>
      {/each}
    </tbody>
  </table>
  {#if missing}<p class="missing">{missing}</p>{/if}
</section>

<style>
  .mix {
    padding: var(--pad) 0 12px;
    display: flex;
    flex-direction: column;
  }
  .key {
    list-style: none;
    margin: -6px var(--pad) 10px;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .key li {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .sw {
    width: 12px;
    height: 8px;
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  .sw.you,
  .bar.you {
    background: var(--you);
  }
  .sw.bench,
  .bar.bench {
    background: var(--bench);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-small);
  }
  thead th {
    padding: 0 var(--pad) 8px;
    text-align: left;
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--ink-3);
    border-bottom: 1px solid var(--line-strong);
  }
  tbody tr:nth-child(even) {
    background: var(--stripe);
  }
  tbody th {
    padding: 9px 0 9px var(--pad);
    text-align: left;
    font-weight: 500;
    width: 100%;
  }
  .label {
    display: block;
    margin-bottom: 5px;
  }
  .bars {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .bar {
    display: block;
    height: 7px;
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  .v {
    padding: 9px var(--pad) 9px 8px;
    text-align: right;
    font-weight: 600;
    white-space: nowrap;
    vertical-align: top;
  }
  thead .v {
    padding-bottom: 8px;
    vertical-align: bottom;
  }
  .muted {
    color: var(--ink-3);
    font-weight: 500;
  }
  .missing {
    margin: 12px var(--pad) 0;
    font-size: var(--fs-small);
    color: var(--ink-3);
  }
</style>
