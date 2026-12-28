<script lang="ts">
  import type { PageData } from '../lib/data';
  import type { Owned } from '../lib/own';
  import { find, indexOf, SHORTEST, type Entry } from '../lib/find';
  import { money } from '../lib/format';
  import { holdSentence, notFoundWords, smallShare } from '../lib/words';
  import Num from './Num.svelte';

  // "Do I hold ...?" (change add-company-search). The answer has a frame of fixed height, so typing moves nothing below.
  let { data, owned, text, onchange }: { data: PageData; owned: Owned; text: string; onchange: (text: string) => void } = $props();

  const MOST = 8;
  const index = $derived(indexOf(data, owned));
  const asked = $derived(text.trim());
  const hits = $derived(find(index, text));
  let picked = $state<string | null>(null);
  const hit = $derived<Entry | null>(hits.length === 1 ? hits[0] : (hits.find((h) => h.key === picked) ?? null));
  const missing = $derived(asked.length >= SHORTEST && !hits.length ? notFoundWords(asked, index) : null);
  const partMax = $derived(hit?.parts[0]?.share || 1);
  const how = (e: Entry) => {
    if (e.kind === 'fund') return 'a fund you hold';
    const direct = e.parts.some((p) => p.direct);
    const funds = e.parts.some((p) => !p.direct);
    return direct && funds ? 'directly and through funds' : direct ? 'directly' : 'through funds';
  };

  let field: HTMLInputElement;
  let answer: HTMLDivElement;
  function type(value: string) {
    picked = null;
    onchange(value);
  }
  function pick(key: string | null) {
    picked = key;
    // the pressed button is gone: keep the keyboard in the answer
    answer.focus({ preventScroll: true });
    answer.scrollTop = 0;
  }

  // read out once the person pauses, not on every letter
  const spoken = $derived(hit ? holdSentence(hit) : hits.length > 1 ? `${hits.length} matches.` : missing ? `${missing.answer} ${missing.sure}` : '');
  let said = $state('');
  $effect(() => {
    const next = spoken;
    const timer = setTimeout(() => (said = next), 700);
    return () => clearTimeout(timer);
  });
</script>

<section class="card s12 hold" aria-labelledby="hold-title">
  <div class="ask">
    <h2 class="card-title" id="hold-title">Do I hold it?</h2>
    <label for="hold-field">Company name, stock symbol, ISIN or WKN</label>
    <div class="field">
      <input
        id="hold-field"
        type="text"
        inputmode="search"
        enterkeyhint="search"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        bind:this={field}
        value={text}
        oninput={(e) => type(e.currentTarget.value)}
        onkeydown={(e) => {
          if (e.key === 'Escape' && text) type('');
        }}
      />
      {#if text}<button type="button" class="clear" onclick={() => { type(''); field.focus(); }}><span aria-hidden="true">×</span><span class="sr-only">Clear the search</span></button>{/if}
    </div>
    <p class="hint">Looks through all <Num text={index.companies.toLocaleString('en-US')} /> companies you own, directly or inside your funds.</p>
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="answer" role="region" aria-label="Answer" tabindex="0" bind:this={answer}>
    {#if hit}
      {#if hits.length > 1}<button type="button" class="back" onclick={() => pick(null)}><span aria-hidden="true">←</span> All {hits.length.toLocaleString('en-US')} matches</button>{/if}
      <p class="says">{holdSentence(hit)}</p>
      {#if hit.kind !== 'unvalued'}
        <p class="sum"><span class="display big"><Num text={smallShare(hit.share)} /></span> <span class="muted">of everything you own, about <Num text={money(hit.value, owned.currency, { decimals: 0 })} /></span></p>
      {/if}
      {#if hit.kind !== 'unvalued' && (hit.parts.length > 1 || !hit.parts[0].direct)}
        <ul class="rows">
          {#each hit.parts as p}
            <li>
              <span class="rl">{p.direct ? 'Held directly' : p.name}</span>
              <span class="rm"><Num text={money(p.value, owned.currency, { decimals: 0 })} /></span>
              <span class="rv"><Num text={smallShare(p.share)} /></span>
              <span class="rb" aria-hidden="true"><span class:direct={p.direct} style="width:{Math.max(2, (p.share / partMax) * 100)}%"></span></span>
            </li>
          {/each}
        </ul>
      {/if}
    {:else if hits.length}
      <p class="says">{hits.length.toLocaleString('en-US')} matches. Which one do you mean?</p>
      <ul class="picks">
        {#each hits.slice(0, MOST) as h (h.key)}
          <li>
            <button type="button" onclick={() => pick(h.key)}>
              <span class="rl">{h.label}</span><span class="rm">{how(h)}</span><span class="rv"><Num text={smallShare(h.share)} /></span>
            </button>
          </li>
        {/each}
      </ul>
      {#if hits.length > MOST}<p class="muted">And {(hits.length - MOST).toLocaleString('en-US')} more. Type more of the name.</p>{/if}
    {:else if missing}
      <p class="says">{missing.answer}</p>
      <p class="muted">{missing.sure}</p>
      {#if missing.tip}<p class="muted">{missing.tip}</p>{/if}
    {:else}
      <p class="muted">The answer shows here: whether you hold it, through which funds, and how much.</p>
    {/if}
  </div>
  <p class="sr-only" role="status">{said}</p>
</section>

<style>
  .hold {
    position: relative;
    padding: var(--pad);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
  .ask {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  label {
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .field {
    position: relative;
  }
  input {
    width: 100%;
    height: 44px;
    box-sizing: border-box;
    padding: 0 44px 0 12px;
    font: inherit;
    /* 16px keeps phones from zooming in */
    font-size: var(--fs-lead);
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-control);
  }
  .clear {
    position: absolute;
    right: 0;
    top: 0;
    width: 44px;
    height: 44px;
    border: 0;
    background: none;
    font-size: 20px;
    color: var(--ink-2);
  }
  .hint,
  .muted {
    margin: 0;
    font-size: var(--fs-small);
    line-height: 1.45;
    color: var(--ink-3);
  }
  .answer {
    height: 236px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    border-top: 1px solid var(--line);
    padding-top: 16px;
    overflow-wrap: anywhere;
  }
  .answer > * {
    flex: none;
  }
  .says {
    margin: 0;
    font-size: var(--fs-lead);
    font-weight: 600;
    line-height: 1.4;
  }
  .sum {
    margin: 0;
  }
  .big {
    font-size: 26px;
    font-weight: 700;
  }
  .rows,
  .picks {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .rows li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto 5.5em;
    gap: 4px 12px;
    padding: 6px 0;
    font-size: var(--fs-small);
  }
  .rl {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .rm {
    color: var(--ink-3);
  }
  .rv {
    text-align: right;
    font-weight: 600;
  }
  .rb {
    grid-column: 1 / -1;
    height: 6px;
  }
  .rb span {
    display: block;
    height: 100%;
    background: var(--tm3);
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  .rb .direct {
    background: var(--tm1);
  }
  .picks button {
    width: 100%;
    min-height: 40px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto 4em;
    align-items: center;
    gap: 12px;
    padding: 4px 8px;
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    text-align: left;
    font-size: var(--fs-small);
  }
  .picks li:nth-child(odd) button {
    background: var(--stripe);
  }
  .picks button:hover {
    background: var(--accent-soft);
  }
  .picks .rl {
    font-weight: 600;
  }
  .picks button:focus-visible,
  .back:focus-visible {
    outline-offset: -2px;
  }
  .back {
    align-self: flex-start;
    min-height: 28px;
    padding: 0;
    border: 0;
    background: none;
    font-size: var(--fs-small);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  /* on a phone the name has the row to itself, with how it is held below */
  @media (max-width: 719px) {
    .picks button {
      grid-template-columns: minmax(0, 1fr) 4em;
      gap: 0 12px;
      padding: 6px 8px;
    }
    .picks .rm {
      grid-column: 1;
      grid-row: 2;
    }
    .picks .rv {
      grid-column: 2;
      grid-row: 1 / 3;
    }
  }
  @media (min-width: 1040px) {
    .hold {
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
      gap: 32px;
    }
    .answer {
      /* cuts the fourth row, which shows that the list scrolls */
      height: 200px;
      border-top: 0;
      border-left: 1px solid var(--line);
      padding: 0 0 0 32px;
    }
  }
</style>
