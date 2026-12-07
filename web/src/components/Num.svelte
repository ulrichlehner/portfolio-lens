<script lang="ts">
  import { parts } from '../lib/format';

  // A figure: tabular digits, separators without tabular width (see format.parts).
  let { text, cls = '' }: { text: string; cls?: string } = $props();
</script>

<span class="num {cls}">{#each parts(text) as p}{#if p.sep}<span class="sep">{p.text}</span>{:else}{p.text}{/if}{/each}</span>

<style>
  .num {
    font-variant-numeric: tabular-nums lining-nums;
    white-space: nowrap;
  }
  .sep {
    font-feature-settings: 'tnum' 0;
  }
</style>
