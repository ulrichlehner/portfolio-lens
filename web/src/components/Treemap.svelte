<script lang="ts">
  import type { Box, By, Owned } from '../lib/own';
  import { tree, neighbour } from '../lib/own';
  import { money, percent } from '../lib/format';
  import { benchmarkSentence, business, groupName, OTHER_WORDS } from '../lib/words';
  import Segmented from './Segmented.svelte';
  import Num from './Num.svelte';

  // Everything owned as one picture: boxes grouped by line of business or country, sized by value. Selecting a box
  // fills the panel beside it. The frame keeps its size whatever changes, so nothing on the page moves.
  let {
    owned,
    benchmark,
    by,
    zoom,
    selected,
    onchange
  }: {
    owned: Owned;
    benchmark: string | null;
    by: By;
    zoom: string | null;
    selected: string | null;
    onchange: (s: { by: By; zoom: string | null; selected: string | null }) => void;
  } = $props();

  let width = $state(0);
  let height = $state(0);
  let frame: HTMLDivElement | undefined = $state();

  const minArea = $derived(width < 640 ? 0.0025 : 0.0012);
  const map = $derived(width > 0 && height > 0 ? tree(owned, by, { w: width, h: height }, minArea, zoom) : { groups: [], boxes: [] });
  // reading and Tab order: largest first
  const ordered = $derived(map.boxes.slice().sort((a, b) => b.share - a.share));
  const company = $derived(owned.companies.find((c) => c.key === selected) ?? null);
  // the box that holds the selection: the company's own box, or the merged box it sits in
  const active = $derived(
    map.boxes.find((b) => b.key === selected) ??
      (company ? map.boxes.find((b) => b.members?.some((m) => m.key === company.key)) : undefined) ??
      null
  );
  const shown = $derived(company ? null : (active ?? map.boxes.find((b) => b.key === selected) ?? null));
  const zoomGroup = $derived(zoom ? map.groups.find((g) => g.key === zoom) : undefined);

  const pct = (share: number) => percent(share, { decimals: share >= 0.1 ? 0 : 1 });
  const about = (share: number) => money(Math.round((share * owned.total) / 10) * 10, owned.currency, { decimals: 0 });
  const nameOf = (g: { key: string; label: string } | null) => (g ? groupName(g.key, g.label, by) : '');

  const pick = (b: Box) => onchange({ by, zoom, selected: b.key });

  function keys(e: KeyboardEvent) {
    if (e.key === 'Escape' && zoom) {
      e.preventDefault();
      onchange({ by, zoom: null, selected });
      return;
    }
    const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!dir) return;
    const at = (document.activeElement as HTMLElement | null)?.dataset.key;
    const from = map.boxes.find((b) => b.key === at) ?? active ?? ordered[0];
    if (!from) return;
    e.preventDefault();
    const next = neighbour(map.boxes, from, dir[0], dir[1]);
    if (next) frame?.querySelector<HTMLElement>(`[data-key="${CSS.escape(next.key)}"]`)?.focus();
  }

  const at = (r: { x: number; y: number; w: number; h: number }) =>
    `left:${(r.x / width) * 100}%;top:${(r.y / height) * 100}%;width:${(r.w / width) * 100}%;height:${(r.h / height) * 100}%`;
  const fill = (b: Box) =>
    b.kind === 'company'
      ? `background:var(--tm${b.level});color:var(--tmi${b.level})`
      : b.kind === 'rest'
        ? 'background:var(--tm-rest);color:var(--tm-rest-ink)'
        : b.other?.kind === 'UNRESOLVED'
          ? 'background:var(--tm-rest);color:var(--tm-rest-ink)'
          : 'background:var(--tm-other);color:var(--tm-other-ink)';
  const boxName = (b: Box) =>
    b.kind === 'company' ? b.label : b.kind === 'rest' ? `${b.members!.length.toLocaleString('en-US')} smaller` : OTHER_WORDS[b.other!.kind].label;
  // what a screen reader hears after the visible name
  const boxMore = (b: Box) => (b.kind === 'rest' ? ` companies in ${nameOf(b.group)}` : '');
  // whether the box is the first of its group at the group's top left, under the group's label
  // whether the box sits at its group's top edge under the group's label (an estimate of the label's width)
  const labelWidth = (g: { key: string; label: string; rect: { w: number } }) =>
    Math.min(g.rect.w, 28 + nameOf(g).length * 7.2 + (g.rect.w > 150 ? 36 : 0));
  const underLabel = (b: Box) =>
    !!b.group?.header && Math.abs(b.rect.y - b.group.rect.y) < 0.5 && b.rect.x < b.group.rect.x + labelWidth(b.group);
</script>

<section class="card s12 tm" aria-labelledby="tm-title">
  <div class="head">
    <div>
      <h2 class="card-title" id="tm-title">Everything you own, as one picture</h2>
      <p class="note">The bigger the box, the more of your money is in it. Select a box to see how you hold it.</p>
    </div>
    <Segmented label="Group by" options={[{ id: 'sector', label: 'Business' }, { id: 'country', label: 'Country' }]} value={by} onpick={(id) => onchange({ by: id as By, zoom: null, selected })} />
  </div>
  <div class="crumbs">
    {#if zoomGroup}
      <button type="button" class="back" onclick={() => onchange({ by, zoom: null, selected })}><span aria-hidden="true">←</span> Everything</button>
      <span class="here">{nameOf(zoomGroup)} · <Num text={pct(zoomGroup.share)} /> of your money</span>
    {:else}
      <span class="hint">Select a group’s name to see it alone.</span>
    {/if}
  </div>
  <div class="body">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="frame" bind:this={frame} bind:clientWidth={width} bind:clientHeight={height} onkeydown={keys}>
      <div class="boxes" role="list" aria-label="Boxes, largest first">
        <!-- a new grouping or zoom draws new boxes instead of moving the old ones, which would count as layout shifts -->
        {#key `${by}|${zoom}`}
          {#each ordered as b (b.key)}
            {@const room = b.rect.w >= 56 && b.rect.h >= 26}
            <div class="slot" role="listitem" style={at(b.rect)}>
              <button
                type="button"
                class="box {b.kind}"
                class:on={active?.key === b.key}
                class:tiny={!room}
                class:big={b.rect.w >= 130 && b.rect.h >= 70}
                class:under={underLabel(b)}
                style={fill(b)}
                data-key={b.key}
                aria-pressed={active?.key === b.key}
                onclick={() => pick(b)}
              >
                {#if b.directFraction > 0}<span class="hatch" style="width:{b.directFraction * 100}%"></span>{/if}
                <span class="name" class:sr-only={!room}>{boxName(b)}</span><span class="sr-only">{boxMore(b)}, </span>
                <span class="pct" class:sr-only={!room || b.rect.h < 44}><Num text={pct(b.share)} /></span><span class="sr-only">{b.kind === 'rest' ? ' together' : ' of everything you own'}</span>
              </button>
            </div>
          {/each}
        {/key}
      </div>
      {#each map.groups.filter((g) => g.header) as g (`${by}|${zoom}|${g.key}`)}
        <button type="button" class="glabel" style="left:{(g.rect.x / width) * 100}%;top:{(g.rect.y / height) * 100}%;max-width:{(g.rect.w / width) * 100}%" onclick={() => onchange({ by, zoom: g.key, selected })}>
          <span class="sr-only">Show alone: </span>{nameOf(g)}{#if g.rect.w > 150}&nbsp;<span class="gpct"><Num text={pct(g.share)} /></span>{/if}
        </button>
      {/each}
    </div>

    <div class="panel" aria-live="polite">
      <!-- new text for a new selection, so no line counts as moved -->
      {#key `${selected}|${by}`}
      {#if company}
        <div class="kicker">{company.sector ? business(company.sector.label) : 'Business not known yet'} · {company.country?.label ?? 'Country not known yet'}</div>
        <h3 class="pname display">{company.label}</h3>
        <div class="pfig"><span class="display big"><Num text={pct(company.share)} /></span> <span class="muted">of everything you own, about <Num text={about(company.share)} /></span></div>
        <h4>How you hold it</h4>
        <ul class="rows">
          {#each company.contributions as c}
            <li>
              <span class="rl">{c.direct ? 'Your own shares' : c.origin}</span>
              <span class="rv"><Num text={percent(c.share, { decimals: c.share < 0.001 ? 2 : 1 })} /></span>
              <span class="rb"><span class:direct={c.direct} style="width:{Math.max(2, (c.share / company.share) * 100)}%"></span></span>
            </li>
          {/each}
        </ul>
        {#if benchmark && company.benchmarkShare != null}
          <p class="pnote">{benchmarkSentence(company.label, company.share, company.benchmarkShare, benchmark)}</p>
        {/if}
      {:else if shown?.kind === 'rest'}
        {@const members = shown.members ?? []}
        <div class="kicker">{nameOf(shown.group)}</div>
        <h3 class="pname display">{members.length.toLocaleString('en-US')} smaller companies</h3>
        <div class="pfig"><span class="display big"><Num text={pct(shown.share)} /></span> <span class="muted">of everything you own together, about <Num text={about(shown.share)} /></span></div>
        <h4>The largest of them</h4>
        <ul class="rows">
          {#each members.slice(0, 3) as m}
            <li>
              <span class="rl">{m.label}</span>
              <span class="rv"><Num text={percent(m.share, { decimals: 2 })} /></span>
              <span class="rb"><span style="width:{Math.max(2, (m.share / members[0].share) * 100)}%"></span></span>
            </li>
          {/each}
        </ul>
        <p class="pnote">None of them is more than {percent(members[0]?.share ?? 0, { decimals: 2 })} of your money, so no single one can move it much.</p>
      {:else if shown?.kind === 'other'}
        {@const words = OTHER_WORDS[shown.other!.kind]}
        <div class="kicker">Not a company</div>
        <h3 class="pname display">{words.label}</h3>
        <div class="pfig"><span class="display big"><Num text={pct(shown.share)} /></span> <span class="muted">of everything you own, about <Num text={about(shown.share)} /></span></div>
        <p class="pnote">{words.note}</p>
      {/if}
      {/key}
    </div>
  </div>
  <ul class="legend" aria-label="What the boxes show">
    <li><span class="sw" style="background:var(--tm2)"></span>A company</li>
    <li><span class="sw hatched" style="background:var(--tm2)"></span>The part you hold directly</li>
    <li><span class="sw" style="background:var(--tm-rest)"></span>Many small companies together</li>
    <li><span class="sw" style="background:var(--tm-other)"></span>Cash and other assets</li>
  </ul>
</section>

<style>
  .tm {
    padding: var(--pad) 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-end;
    gap: 12px 24px;
    padding: 0 var(--pad);
  }
  .note {
    margin: 3px 0 0;
    font-size: var(--fs-small);
    color: var(--ink-3);
  }
  .crumbs {
    min-height: 32px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 var(--pad);
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .hint {
    color: var(--ink-3);
  }
  .back {
    min-height: 32px;
    padding: 0 12px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-control);
    background: var(--surface);
    font-weight: 600;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 0 var(--pad);
  }
  .frame {
    position: relative;
    width: 100%;
    aspect-ratio: 3 / 5;
    outline: none;
  }
  @media (min-width: 640px) {
    .frame {
      aspect-ratio: 16 / 10;
    }
  }
  @media (min-width: 1040px) {
    .body {
      flex-direction: row;
      align-items: stretch;
    }
    .frame {
      flex: 1 1 auto;
      min-width: 0;
    }
    .panel {
      flex: 0 0 300px;
    }
  }
  .slot {
    position: absolute;
    padding: 1px;
  }
  .box {
    position: relative;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 2px;
    padding: 6px 7px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-start;
    gap: 1px;
    overflow: hidden;
    text-align: left;
  }
  .box.under {
    padding-top: 28px;
  }
  .box.tiny {
    padding: 0;
  }
  .box.on {
    z-index: 2;
    box-shadow:
      0 0 0 2px var(--surface),
      0 0 0 4px var(--ink);
  }
  .box:focus-visible {
    z-index: 3;
    outline-offset: 0;
  }
  .hatch {
    position: absolute;
    right: 0;
    top: 0;
    bottom: 0;
    background-image: repeating-linear-gradient(135deg, var(--tm-hatch) 0 2px, transparent 2px 6px);
    border-left: 1px solid var(--tm-hatch);
  }
  .name:not(.sr-only) {
    position: relative;
    max-width: 100%;
    font-size: var(--fs-label);
    font-weight: 600;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pct:not(.sr-only) {
    position: relative;
    font-size: var(--fs-label);
  }
  .boxes {
    position: absolute;
    inset: 0;
  }
  .big .name {
    font-size: 15px;
  }
  .big .pct {
    font-size: 14px;
  }
  .glabel {
    position: absolute;
    z-index: 4;
    margin: 4px;
    padding: 2px 8px;
    border: 0;
    border-radius: var(--radius-control);
    background: var(--surface);
    color: var(--ink);
    box-shadow: var(--shadow-card);
    font-size: var(--fs-label);
    font-weight: 600;
    line-height: 18px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .gpct {
    font-weight: 500;
    color: var(--ink-3);
  }
  .panel {
    min-height: 330px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 4px;
  }
  .kicker {
    font-size: var(--fs-small);
    color: var(--ink-3);
  }
  .pname {
    font-size: var(--fs-h2);
    font-weight: 700;
    line-height: 1.15;
  }
  .pfig {
    margin-bottom: 10px;
    font-size: var(--fs-small);
  }
  .pfig .big {
    font-size: 28px;
    font-weight: 700;
  }
  .muted {
    color: var(--ink-3);
  }
  h4 {
    margin: 4px 0 2px;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--ink-2);
  }
  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .rows li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 4px 12px;
    font-size: var(--fs-small);
  }
  .rl {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .rv {
    font-weight: 600;
  }
  .rb {
    grid-column: 1 / -1;
    height: 8px;
  }
  .rb span {
    display: block;
    height: 8px;
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
    background: var(--tm3);
  }
  .rb span.direct {
    background: var(--tm1);
  }
  .pnote {
    margin: 10px 0 0;
    padding-top: 10px;
    border-top: 1px solid var(--line);
    font-size: var(--fs-small);
    line-height: 1.5;
    color: var(--ink-2);
  }
  .legend {
    list-style: none;
    margin: 0;
    padding: 4px var(--pad) 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .sw {
    width: 14px;
    height: 14px;
    border-radius: 2px;
  }
  .sw.hatched {
    background-image: repeating-linear-gradient(135deg, var(--tm-hatch) 0 2px, transparent 2px 6px) !important;
    background-color: var(--tm2);
  }
</style>
