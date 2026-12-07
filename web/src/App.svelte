<script lang="ts">
  import type { PageData } from './lib/data';
  import { route } from './lib/route';
  import Masthead from './components/Masthead.svelte';
  import HowAmIDoing from './views/HowAmIDoing.svelte';
  import WhatDoIOwn from './views/WhatDoIOwn.svelte';

  let { data }: { data: PageData | null } = $props();
  let current = $state(route());

  $effect(() => {
    const onHash = () => {
      current = route();
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  });
  const view = $derived(current.view === 'own' ? 'own' : 'doing');
</script>

<Masthead {view} />
{#if data}
  {#if view === 'own'}
    <WhatDoIOwn {data} params={current.params} />
  {:else}
    <HowAmIDoing {data} />
  {/if}
{:else}
  <main class="grid"><section class="card s12" style="padding: var(--pad-lg)"><h1 class="display">No portfolio data</h1><p>This page shows the data Lens writes into it. Open the page Lens wrote after a run.</p></section></main>
{/if}
