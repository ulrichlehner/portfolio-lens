<script lang="ts">
  import ThemeSwitch from './ThemeSwitch.svelte';
  import { VIEWS } from '../lib/words';
  import { shared } from '../lib/period.svelte';

  // The masthead scrolls away with the page and comes back as a floating bar when the reader scrolls up. A spacer
  // keeps its height, so nothing below moves.
  let { view }: { view: string } = $props();
  let mode = $state<'top' | 'float' | 'hidden'>('top');
  let last = 0;

  $effect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 80) mode = 'top';
      else if (y < last) mode = 'float';
      else if (y > last) mode = 'hidden';
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  });
</script>

<div class="chrome {mode}">
  <header class="bar">
    <a class="brand" href="#doing" aria-label="Lens, How am I doing?">
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 28 28"><circle cx="11" cy="14" r="8" class="c1" /><circle cx="17" cy="14" r="8" class="c2" /></svg>
      <span>Lens</span>
    </a>
    <nav aria-label="Views">
      {#each VIEWS as v}
        {#if v.built}
          <a class="navl" href="#{v.id}{shared.period && (v.id === 'doing' || v.id === 'drove') ? `?period=${shared.period}` : ''}" aria-current={v.id === view ? 'page' : undefined}>{v.label}</a>
        {:else}
          <span class="navl soon" aria-disabled="true" title="Coming soon">{v.label}<span class="sr-only">, coming soon</span></span>
        {/if}
      {/each}
    </nav>
    <div class="right"><ThemeSwitch /></div>
  </header>
</div>
<div class="space" aria-hidden="true"></div>

<style>
  .chrome {
    position: absolute;
    top: 8px;
    left: 0;
    right: 0;
    z-index: 5;
    padding: 0 8px;
  }
  .chrome.float,
  .chrome.hidden {
    position: fixed;
    transition: transform 0.32s cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  .chrome.hidden {
    transform: translateY(-130%);
  }
  .space {
    height: 108px;
  }
  .bar {
    position: relative;
    max-width: 1248px;
    margin: 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 28px;
    padding: 4px 8px 0;
    min-height: 48px;
  }
  .bar::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: 14px;
    background: var(--glass);
    box-shadow: var(--shadow-pop);
    backdrop-filter: blur(20px) saturate(160%);
    -webkit-backdrop-filter: blur(20px) saturate(160%);
    opacity: 0;
    transition: opacity 0.2s;
  }
  .float .bar::before {
    opacity: 1;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 9px;
    min-height: 48px;
    color: var(--ink);
    text-decoration: none;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 20px;
    letter-spacing: -0.02em;
  }
  .c1 {
    fill: var(--you);
  }
  .c2 {
    fill: var(--ink);
    opacity: 0.85;
  }
  nav {
    order: 3;
    flex: 1 0 100%;
    display: flex;
    gap: 0 4px;
    margin: 0 -10px;
    overflow-x: auto;
    white-space: nowrap;
    scrollbar-width: none;
  }
  .navl {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 10px;
    font-family: var(--font-display);
    font-weight: 600;
    font-size: 12px;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--ink-3);
    text-decoration: none;
  }
  .navl::after {
    content: '';
    position: absolute;
    left: 10px;
    right: 10px;
    bottom: 9px;
    height: 2px;
    background: var(--accent);
    transform: scaleX(0);
    transform-origin: 0 50%;
    transition: transform 0.25s cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  a.navl:hover,
  .navl[aria-current='page'] {
    color: var(--ink);
  }
  a.navl:hover::after,
  a.navl:focus-visible::after,
  .navl[aria-current='page']::after {
    transform: scaleX(1);
  }
  .soon {
    cursor: default;
  }
  .right {
    margin-left: auto;
    display: flex;
    align-items: center;
    min-height: 48px;
  }
  @media (min-width: 720px) {
    .chrome {
      padding: 0 16px;
    }
    .bar {
      padding: 4px 16px 0;
    }
  }
  @media (min-width: 1040px) {
    .space {
      height: 72px;
    }
    .bar {
      flex-wrap: nowrap;
      min-height: 56px;
      padding-top: 0;
    }
    nav {
      order: 0;
      flex: 1 1 auto;
      margin: 0;
      justify-content: center;
    }
    .navl {
      min-height: 48px;
    }
    .navl::after {
      bottom: 11px;
    }
  }
</style>
