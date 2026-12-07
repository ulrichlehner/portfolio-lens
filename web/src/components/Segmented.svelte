<script lang="ts">
  let { label, options, value, onpick }: { label: string; options: { id: string; label: string }[]; value: string; onpick: (id: string) => void } = $props();
</script>

<div class="group">
  <span class="label" id="seg-{label}">{label}</span>
  <div class="seg" role="group" aria-labelledby="seg-{label}">
    {#each options as o}
      <button type="button" aria-pressed={o.id === value} onclick={() => onpick(o.id)}>{o.label}</button>
    {/each}
  </div>
</div>

<style>
  .group {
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
    overflow-x: auto;
    scrollbar-width: none;
    background: var(--sunken);
    border-radius: var(--radius-control);
    padding: 3px;
  }
  button {
    flex: 1;
    white-space: nowrap;
    border: 0;
    background: none;
    border-radius: 8px;
    padding: 9px 9px;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--ink-2);
  }
  button[aria-pressed='true'] {
    background: var(--thumb);
    color: var(--ink);
    box-shadow: var(--shadow-thumb);
  }
  @media (min-width: 720px) {
    .group {
      flex-direction: row;
      align-items: center;
      gap: 10px;
    }
    button {
      flex: none;
      padding: 7px 14px;
      font-size: var(--fs-body);
    }
  }
</style>
