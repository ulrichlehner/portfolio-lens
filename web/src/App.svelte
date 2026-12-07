<script lang="ts">
  import type { PageData } from './lib/data';
  import Masthead from './components/Masthead.svelte';
  import HowAmIDoing from './views/HowAmIDoing.svelte';

  let { data }: { data: PageData | null } = $props();
</script>

<Masthead view="doing" />
{#if data}
  <HowAmIDoing {data} />
{:else}
  <main class="grid"><section class="card s12" style="padding: var(--pad-lg)"><h1 class="display">No portfolio data</h1><p>This page shows the data Lens writes into it. Open the page Lens wrote after a run.</p></section></main>
{/if}
