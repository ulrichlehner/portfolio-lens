<script lang="ts">
  import type { PageData } from '../lib/data';
  import { oldPrices } from '../lib/data';
  import { oldPricesLine } from '../lib/words';

  // Says that the comparison ends on an old day because newer prices are missing (change
  // keep-comparison-with-old-prices). The same in every period, so a period change moves nothing.
  let { data }: { data: PageData } = $props();
  const old = $derived(oldPrices(data));
</script>

{#if old}<p class="old-prices">{oldPricesLine(old)}</p>{/if}

<style>
  .old-prices {
    box-sizing: border-box;
    width: 100%;
    max-width: 1280px;
    margin: 0 auto;
    padding: 12px var(--gutter) 0;
    font-size: var(--fs-small);
    line-height: 1.5;
    color: var(--ink-2);
  }
</style>
