<script lang="ts">
  let { items, total }: { items: { title: string; line: string; tone: 'bad' | 'note' }[]; total: number } = $props();
</script>

<section class="card s5 look">
  <div class="card-head"><h2 class="card-title">Worth a look</h2>{#if total > items.length}<span class="count">{items.length} of {total}</span>{/if}</div>
  {#if items.length === 0}
    <p class="empty">Nothing stands out right now.</p>
  {:else}
    <ul>
      {#each items as it}
        <li>
          <span class="mark {it.tone}" aria-hidden="true">
            {#if it.tone === 'bad'}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l6 6 4-4 8 8" /><path d="M21 12v5h-5" /></svg>
            {:else}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></svg>{/if}
          </span>
          <span class="text"><span class="title">{it.title}</span><span class="line">{it.line}</span></span>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .look {
    padding: var(--pad) 0 10px;
    display: flex;
    flex-direction: column;
  }
  .card-head {
    padding-bottom: 8px;
  }
  .count {
    font-size: var(--fs-small);
    color: var(--ink-3);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  li {
    flex: 1 1 auto;
    display: flex;
    gap: 14px;
    align-items: center;
    padding: 14px var(--pad);
  }
  li + li {
    border-top: 1px solid var(--line);
    margin: 0 var(--pad);
    padding-left: 0;
    padding-right: 0;
  }
  .mark {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .mark.bad {
    background: var(--bad-soft);
    color: var(--bad);
  }
  .mark.note {
    background: var(--accent-soft);
    color: var(--ink-2);
  }
  .text {
    min-width: 0;
  }
  .title {
    display: block;
    font-weight: 600;
    font-size: var(--fs-body);
    line-height: 1.35;
  }
  .line {
    display: block;
    font-size: var(--fs-small);
    line-height: 1.45;
    color: var(--ink-2);
    margin-top: 2px;
  }
  .empty {
    margin: 0 var(--pad);
    color: var(--ink-3);
  }
</style>
