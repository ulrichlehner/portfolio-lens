<script lang="ts">
  import { tick } from 'svelte';
  import ThemeSwitch from './ThemeSwitch.svelte';
  import { VIEWS } from '../lib/words';
  import { shared } from '../lib/period.svelte';
  import { edges, reveal, step, type Item } from '../lib/scrollrow';

  // The masthead scrolls away with the page and comes back as a floating bar when the reader scrolls up. A spacer
  // keeps its height, so nothing below moves.
  let { view, today }: { view: string; today: boolean } = $props();
  const views = $derived(VIEWS.filter((v) => v.id !== 'today' || today));
  let mode = $state<'top' | 'float' | 'hidden'>('top');
  let last = 0;

  // The view tabs scroll sideways when they do not fit. Buttons at both ends show it; each is disabled, never
  // hidden, at its end, so an extra tap lands on the dead button and not on a tab that slid under the finger.
  const FADE = 20;
  let row = $state<HTMLElement>();
  let fits = $state(true);
  let atStart = $state(true);
  let atEnd = $state(true);
  const box = (el: HTMLElement) => ({ scrollLeft: el.scrollLeft, clientWidth: el.clientWidth, scrollWidth: el.scrollWidth });
  const items = (el: HTMLElement): Item[] => [...el.querySelectorAll<HTMLElement>('.navl')].map((a) => ({ left: a.offsetLeft - el.offsetLeft, width: a.offsetWidth }));
  const measure = () => {
    if (!row) return;
    const e = edges(box(row));
    // the buttons come or go: once they are drawn, the row is narrower or wider, so bring the open tab back in view
    if (fits !== !e.overflow) tick().then(() => open(false));
    fits = !e.overflow;
    atStart = e.atStart;
    atEnd = e.atEnd;
  };
  const smooth = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const go = (dir: 1 | -1) => {
    if (!row) return;
    row.scrollTo({ left: step(items(row), box(row), dir, FADE), behavior: smooth() ? 'smooth' : 'auto' });
  };

  $effect(() => {
    const el = row;
    if (!el) return;
    measure();
    // the view names are in the page fonts: measure again once they are in
    document.fonts?.ready.then(() => {
      measure();
      open(false);
    });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', measure);
    };
  });

  // the open view's tab comes into view on load (at once) and on every change (smoothly), moving only the row
  const open = (animate: boolean) => {
    if (!row) return;
    const i = views.findIndex((v) => v.id === view);
    const to = i < 0 ? null : reveal(items(row)[i], box(row), FADE);
    if (to !== null) row.scrollTo({ left: to, behavior: animate && smooth() ? 'smooth' : 'auto' });
  };
  let shown: string | null = null;
  $effect(() => {
    if (!row) return;
    open(shown !== null && shown !== view);
    shown = view;
    measure();
  });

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
    <a class="brand" href="#{views[0].id}" aria-label="Lens, {views[0].label}">
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 28 28"><circle cx="11" cy="14" r="8" class="c1" /><circle cx="17" cy="14" r="8" class="c2" /></svg>
      <span>Lens</span>
    </a>
    <div class="tabs" class:fits class:at-start={atStart} class:at-end={atEnd}>
    {#if !fits}<button type="button" class="arrow" aria-hidden="true" tabindex="-1" disabled={atStart} onclick={() => go(-1)}><svg width="16" height="16" viewBox="0 0 16 16"><path d="M10 3 5 8l5 5" /></svg></button>{/if}
    <nav aria-label="Views" bind:this={row}>
      {#each views as v}
        {#if v.built}
          <a class="navl" href="#{v.id}{shared.period && (v.id === 'doing' || v.id === 'drove') ? `?period=${shared.period}` : ''}" aria-current={v.id === view ? 'page' : undefined}>{v.label}</a>
        {:else}
          <span class="navl soon" aria-disabled="true" title="Coming soon">{v.label}<span class="sr-only">, coming soon</span></span>
        {/if}
      {/each}
    </nav>
    {#if !fits}<button type="button" class="arrow" aria-hidden="true" tabindex="-1" disabled={atEnd} onclick={() => go(1)}><svg width="16" height="16" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5" /></svg></button>{/if}
    </div>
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
  .tabs {
    order: 3;
    flex: 1 0 100%;
    min-width: 0;
    display: flex;
    align-items: center;
    margin: 0 -10px;
  }
  nav {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    gap: 0 4px;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    white-space: nowrap;
    scrollbar-width: none;
    scroll-padding-inline: 20px;
    /* a fade only at an end where more tabs follow, from the same state as the buttons */
    --fade-start: 20px;
    --fade-end: 20px;
    -webkit-mask-image: linear-gradient(to right, transparent, #000 var(--fade-start), #000 calc(100% - var(--fade-end)), transparent);
    mask-image: linear-gradient(to right, transparent, #000 var(--fade-start), #000 calc(100% - var(--fade-end)), transparent);
  }
  nav::-webkit-scrollbar {
    display: none;
  }
  .at-start nav,
  .fits nav {
    --fade-start: 0px;
  }
  .at-end nav,
  .fits nav {
    --fade-end: 0px;
  }
  .fits nav {
    -webkit-mask-image: none;
    mask-image: none;
  }
  .arrow {
    flex: none;
    display: grid;
    place-items: center;
    width: 32px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    color: var(--ink);
  }
  .arrow svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .arrow:disabled {
    color: var(--ink-3);
    opacity: 0.4;
    cursor: default;
  }
  @media (hover: hover) {
    .arrow:not(:disabled):hover {
      background: var(--toggle-bg);
    }
  }
  .navl {
    position: relative;
    flex: none;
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
  /* the smallest phones: tighter tracking, so the longest view name fits between the fades */
  @media (max-width: 359px) {
    .navl {
      letter-spacing: 0.05em;
    }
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
    .tabs {
      order: 0;
      flex: 1 1 auto;
      margin: 0;
    }
    /* centred while the tabs fit; auto margins, unlike centring, never cut off the first tab when they do not */
    .navl:first-child {
      margin-left: auto;
    }
    .navl:last-child {
      margin-right: auto;
    }
    .navl {
      min-height: 48px;
    }
    .navl::after {
      bottom: 11px;
    }
  }
</style>
