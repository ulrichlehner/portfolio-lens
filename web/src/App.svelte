<script lang="ts">
  import type { PageData } from './lib/data';
  import { route } from './lib/route';
  import Masthead from './components/Masthead.svelte';
  import Today from './views/Today.svelte';
  import HowAmIDoing from './views/HowAmIDoing.svelte';
  import WhatDoIOwn from './views/WhatDoIOwn.svelte';
  import WhatDroveIt from './views/WhatDroveIt.svelte';
  import IsMyApproachWorthIt from './views/IsMyApproachWorthIt.svelte';
  import TryIt from './views/TryIt.svelte';
  import WhatShouldIDo from './views/WhatShouldIDo.svelte';
  import PageFooter from './components/PageFooter.svelte';
  import { shared } from './lib/period.svelte';
  import type { PeriodKind } from './lib/data';
  import { todayOf } from './lib/today';

  let { data }: { data: PageData | null } = $props();
  const start = route();
  shared.period = (start.params.get('period') as PeriodKind | null) ?? null;
  let current = $state(start);

  $effect(() => {
    const onHash = () => {
      current = route();
      const period = current.params.get('period') as PeriodKind | null;
      if (period) shared.period = period;
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  });
  // the page opens with "Today", except with page data that has no figures for it (before 1.7.0)
  const today = $derived(todayOf(data));
  const known = $derived(['doing', 'own', 'drove', 'approach', 'try', 'do', ...(today ? ['today'] : [])]);
  const view = $derived(known.includes(current.view) ? current.view : today ? 'today' : 'doing');
</script>

<Masthead {view} today={today !== null} />
{#if data}
  {#if view === 'today' && today}
    <Today {data} {today} />
  {:else if view === 'own'}
    <WhatDoIOwn {data} params={current.params} />
  {:else if view === 'try'}
    <TryIt {data} params={current.params} />
  {:else if view === 'do'}
    <WhatShouldIDo {data} />
  {:else if view === 'approach'}
    <IsMyApproachWorthIt {data} />
  {:else if view === 'drove'}
    {#key current}<WhatDroveIt {data} params={current.params} />{/key}
  {:else}
    <HowAmIDoing {data} />
  {/if}
  <PageFooter {data} {view} />
{:else}
  <main class="grid"><section class="card s12" style="padding: var(--pad-lg)"><h1 class="display">No portfolio data</h1><p>This page shows the data Lens writes into it. Open the page Lens wrote after a run.</p></section></main>
{/if}
