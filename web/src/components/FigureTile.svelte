<script lang="ts">
  import Num from './Num.svelte';

  let { label, value, note, icon, tone = '', term = '' }: { label: string; value: string; note: string; icon: string; tone?: string; term?: string } = $props();
</script>

<div class="tile card s4">
  <span class="text">
    <span class="label">{label}</span>
    <span class="value display {tone}">{#key value}<Num text={value} />{/key}</span>
    <span class="note">{note}</span>
    {#if term}<span class="term">{term}</span>{/if}
  </span>
  <span class="icon" aria-hidden="true"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d={icon} /></svg></span>
</div>

<style>
  .tile {
    border-radius: var(--radius-tile);
    padding: 20px var(--pad);
    display: flex;
    gap: 16px;
    align-items: flex-start;
    justify-content: space-between;
  }
  .text {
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
  .value {
    font-size: clamp(26px, 3.2vw, 30px);
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }
  .value :global(.num) {
    font-variant-numeric: lining-nums;
  }
  .good {
    color: var(--good);
  }
  .bad {
    color: var(--bad);
  }
  .note {
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--ink-2);
    /* two lines kept free, so a longer note in another period does not move the next row */
    min-height: 2.8em;
  }
  .term {
    font-size: var(--fs-label);
    line-height: 1.4;
    color: var(--ink-3);
  }
  .icon {
    display: none;
    flex: none;
    width: 36px;
    height: 36px;
    border-radius: var(--radius-control);
    background: var(--accent-soft);
    color: var(--ink-2);
    align-items: center;
    justify-content: center;
  }
  @media (min-width: 1040px) {
    .icon {
      display: flex;
    }
  }
</style>
