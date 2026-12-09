<script lang="ts">
  import type { PageData } from '../lib/data';
  import { benchmarkOf } from '../lib/data';
  import { owned as ownedOf } from '../lib/own';
  import { maxAmount, outcome, parseTrade, step, switchOf, tryHoldings, type Side, type Trade } from '../lib/trade';
  import { money, percent, points } from '../lib/format';
  import { business } from '../lib/words';
  import { keep } from '../lib/route';
  import Num from '../components/Num.svelte';

  // Try it: pick a holding, sell part of it or buy more, and see what would change (change add-new-page-try-view).
  let { data, params }: { data: PageData; params: URLSearchParams } = $props();

  const SHOWN = 8;
  const holdings = $derived(tryHoldings(data));
  const owned = $derived(ownedOf(data));
  const currency = $derived(data.performance.reportingCurrency ?? 'EUR');
  const bench = $derived(benchmarkOf(data));
  const benchName = $derived(bench?.name ?? bench?.isin ?? 'the benchmark');

  // the trade, from the address at first
  const start = () => {
    const list = tryHoldings(data);
    const t = parseTrade(params, list);
    return { t, more: list.findIndex((h) => h.uuid === t?.holding.uuid) >= SHOWN };
  };
  let trade = $state<Trade | null>(start().t);
  let more = $state(start().more);

  function change(next: Trade) {
    trade = next;
    keep('try', { period: null, h: next.holding.uuid, do: next.side, amount: String(next.amount) });
  }
  function pick(uuid: string) {
    if (!trade) return;
    const holding = holdings.find((h) => h.uuid === uuid)!;
    const s = step(holding.value);
    change({ holding, side: trade.side, amount: Math.min(maxAmount(holding), Math.max(s, Math.round(holding.value / 4 / s) * s)) });
  }
  // the slider moves in steps; its last notch is all of the holding, which need not be a whole step
  const notches = $derived(trade ? Math.ceil(maxAmount(trade.holding) / step(trade.holding.value)) : 1);
  const amountAt = (n: number) => (!trade || n >= notches ? maxAmount(trade!.holding) : n * step(trade.holding.value));
  const side = (s: Side) => trade && change({ ...trade, side: s });

  const eur = (v: number) => money(v, currency, { decimals: 0 });
  const pct = (v: number) => percent(v, { decimals: 1 });
  const result = $derived(trade ? outcome(data, owned, trade) : null);
  const all = $derived(!!trade && trade.side === 'sell' && trade.amount >= maxAmount(trade.holding));
  const amountText = $derived(trade ? eur(trade.amount) : '');
  const valueText = $derived(trade ? (all ? `All of it, ${eur(trade.amount)}` : eur(trade.amount)) : '');
  const sentence = $derived(
    trade ? `${trade.side === 'sell' ? 'Sell' : 'Buy'} ${eur(trade.amount)} ${trade.side === 'sell' ? 'of' : 'more of'} ${trade.holding.name}${all ? ', which is all you have.' : '.'}` : ''
  );

  interface Row {
    label: string;
    now: number;
    after: number;
    nowText: string;
    afterText: string;
    change: string;
    same: boolean;
    note: string;
  }
  const row = (label: string, now: number, after: number, kind: 'money' | 'share', note = ''): Row => {
    const d = after - now;
    const same = kind === 'share' ? Math.abs(d) < 0.0005 : Math.abs(d) < 0.5;
    const text = kind === 'share' ? pct : eur;
    return {
      label,
      now,
      after,
      nowText: text(now),
      afterText: text(after),
      change: same ? 'no change' : kind === 'share' ? points(d) : money(d, currency, { signed: true, decimals: 0 }),
      same,
      note
    };
  };
  const rows = $derived.by((): Row[] => {
    if (!result || !trade) return [];
    const out: Row[] = [row('Money invested', result.invested.now, result.invested.after, 'money', 'Everything you own, cash included; money from a sale counts as gone')];
    const c = result.company;
    out.push(
      c
        ? row('Biggest company', c.now.share, c.after.share, 'share', c.now.label === c.after.label ? `${c.now.label}, through all funds and directly` : `${c.after.label} would take over from ${c.now.label} as your biggest company`)
        : row('Biggest company', 0, 0, 'share', 'Appears once Lens has looked through your funds')
    );
    const b = result.business;
    out.push(
      b
        ? row('Biggest line of business', b.now.share, b.after.share, 'share', b.now.label === b.after.label ? `The companies in ${business(b.now.label)}, as a share of everything` : `${business(b.after.label)} would take over from ${business(b.now.label)} as your biggest line of business`)
        : row('Biggest line of business', 0, 0, 'share', 'Appears once Lens has looked through your funds')
    );
    const f = result.fees;
    out.push(
      f
        ? row('Fund fees a year', f.now, f.after, 'money', f.unknown.length ? `Without ${f.unknown.join(', ')} (costs unknown)` : 'What the funds take out of your money each year')
        : row('Fund fees a year', 0, 0, 'money', 'Lens does not know the running costs of your funds yet')
    );
    const t = result.tax;
    if (trade.side === 'buy') out.push(row('Tax due on this trade', 0, 0, 'money', 'A purchase is not taxed'));
    else if (t === 'no-lots' || t === null) out.push(row('Tax due on this trade', 0, 0, 'money', 'Lens has no purchases on record for this holding, so it cannot estimate the tax'));
    else if (t.tax === null) out.push({ ...row('Tax due on this trade', 0, 0, 'money', 'Set your tax rate (LENS_TAX_RATE) to see an estimate'), afterText: '?', change: 'rate needed', same: true });
    else {
      const how = `About, at ${percent(t.rate!, { decimals: 2 })} ${t.set ? 'as set' : 'as Lens inferred it'}, on a gain of ${eur(t.gain)}, oldest purchases first`;
      const offsets = t.offsets.names.length && t.tax > 0 ? `. Losses of ${eur(t.offsets.loss)} in ${list(t.offsets.names)} could offset it` : '';
      out.push(row('Tax due on this trade', 0, t.tax, 'money', how + offsets));
    }
    return out;
  });
  const list = (names: string[]) => (names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`);

  const swap = $derived(trade && trade.holding.kind === 'FUND' ? switchOf(data, trade.holding.uuid) : null);
  const swapLine = $derived.by(() => {
    if (!trade) return null;
    if (!swap)
      return trade.holding.kind === 'FUND'
        ? `Lens works out what switching to ${benchName} instead would cost only for funds whose purchases it has on record.`
        : `For a share, switching to ${benchName} instead costs the tax of selling it, shown above.`;
    const p2 = (v: number) => percent(Math.abs(v), { decimals: 2 });
    const parts = [`Switching all of ${trade.holding.name} to ${benchName} instead would cost about ${eur(swap.taxNow)} in tax now`];
    if (swap.costDifference != null && Math.abs(swap.costDifference) >= 0.00005)
      parts[0] += swap.costDifference > 0 ? ` and save ${eur(swap.costDifference * trade.holding.value)} a year in fees` : ` and cost ${eur(-swap.costDifference * trade.holding.value)} a year more in fees`;
    parts[0] += '.';
    const b = swap.breakEven;
    if (b != null)
      parts.push(
        Math.abs(b) < 0.0005
          ? `Over 10 years, keeping it pays off if it does at least as well as ${benchName}.`
          : b < 0
            ? `Over 10 years, keeping it comes out ahead unless it trails ${benchName} by more than ${p2(b)} a year.`
            : `Over 10 years, keeping it pays off only if it beats ${benchName} by more than ${p2(b)} a year.`
      );
    return parts.join(' ');
  });
</script>

<main>
{#if !trade || !result}
  <div class="grid">
    <section class="card s12 empty-state">
      <h1 class="display">Try a change</h1>
      <p>Lens has no holdings with a value for this portfolio yet. Try it appears after a run that reads your holdings from Portfolio Performance.</p>
    </section>
  </div>
{:else}
  <div class="grid">
    <section class="card s5 controls" aria-label="Try a change">
      <div>
        <h1 class="display h1">Try a change</h1>
        <p class="intro">See what a trade would do before you make it. This page works it out on its own and sends nothing anywhere.</p>
      </div>
      <div class="step">
        <span class="step-label" id="try-holding">1 · Which holding</span>
        <div class="chips" role="group" aria-labelledby="try-holding">
          {#each holdings.slice(0, more ? holdings.length : SHOWN) as h (h.uuid)}
            <button type="button" class="chip" aria-pressed={h.uuid === trade.holding.uuid} onclick={() => pick(h.uuid)}>
              <span class="nm" title={h.name}>{h.name}</span>
              <span class="v"><Num text={eur(h.value)} /></span>
            </button>
          {/each}
        </div>
        {#if holdings.length > SHOWN}
          <button type="button" class="more" aria-expanded={more} onclick={() => (more = !more)}>{more ? 'Fewer holdings' : `More holdings (${holdings.length - SHOWN})`}</button>
        {/if}
      </div>
      <div class="step">
        <span class="step-label" id="try-side">2 · Sell or buy</span>
        <div class="seg" role="group" aria-labelledby="try-side">
          <button type="button" aria-pressed={trade.side === 'sell'} onclick={() => side('sell')}>Sell</button>
          <button type="button" aria-pressed={trade.side === 'buy'} onclick={() => side('buy')}>Buy more</button>
        </div>
      </div>
      <div class="step">
        <label for="try-amount" class="amount-label"><span class="step-label">3 · How much</span><span class="amount"><Num text={amountText} /></span></label>
        <input
          id="try-amount"
          type="range"
          min="1"
          max={notches}
          step="1"
          value={trade.amount >= maxAmount(trade.holding) ? notches : Math.max(1, Math.round(trade.amount / step(trade.holding.value)))}
          aria-valuetext={valueText}
          oninput={(e) => trade && change({ ...trade, amount: amountAt(Number((e.currentTarget as HTMLInputElement).value)) })}
        />
        <div class="ends"><Num text={eur(step(trade.holding.value))} /><Num text={eur(maxAmount(trade.holding))} /></div>
      </div>
      <p class="sentence" aria-live="polite">{sentence}</p>
    </section>

    <section class="card s7 change" aria-labelledby="change-title">
      <div class="head">
        <h2 class="card-title" id="change-title">What would change</h2>
        <div class="legend"><span><i class="k now"></i>Now</span><span><i class="k after"></i>After the trade</span></div>
      </div>
      {#each rows as r (r.label)}
        {@const max = Math.max(r.now, r.after) * 1.1 || 1}
        <div class="row">
          <div class="line">
            <span class="label">{r.label}</span>
            <span class="vals">
              <span class="was"><Num text={r.nowText} /></span>
              <span aria-hidden="true">→</span>
              <strong><Num text={r.afterText} /></strong>
              <span class="delta" class:same={r.same}><Num text={r.change} /></span>
            </span>
          </div>
          <div class="bars" aria-hidden="true">
            <span class="track"><span class="bar now" style="width:{(r.now / max) * 100}%"></span></span>
            <span class="track"><span class="bar after" style="width:{(r.after / max) * 100}%"></span></span>
          </div>
          <p class="note">{r.note}</p>
        </div>
      {/each}
    </section>

    <p class="card s12 swap">{swapLine}</p>
    <p class="s12 foot">Before costs of the trade itself. The tax is an estimate: no church tax, allowances or loss pots. Lens shows what would change. It does not tell you what to do.</p>
  </div>
{/if}
</main>

<style>
  .empty-state {
    padding: var(--pad-lg);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .empty-state p {
    margin: 0;
    color: var(--ink-2);
    line-height: 1.5;
  }
  .controls {
    padding: var(--pad-lg);
    display: flex;
    flex-direction: column;
    gap: 22px;
    min-width: 0;
  }
  .h1 {
    margin: 0;
    font-size: clamp(26px, 7vw, 32px);
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: -0.02em;
  }
  .intro {
    margin: 8px 0 0;
    font-size: var(--fs-body);
    line-height: 1.45;
    color: var(--ink-2);
  }
  .step {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .step-label {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--ink-3);
  }
  .chips {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .chip {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    min-height: 58px;
    border: 0;
    border-radius: var(--radius-control);
    padding: 9px 12px;
    text-align: left;
    background: var(--sunken);
    color: var(--ink-2);
    font: inherit;
    font-size: var(--fs-small);
    cursor: pointer;
  }
  .chip .nm {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    font-weight: 500;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }
  .chip .v {
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .chip[aria-pressed='true'] {
    background: var(--accent-soft);
    color: var(--ink);
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  .chip[aria-pressed='true'] .nm {
    font-weight: 600;
  }
  .more {
    align-self: flex-start;
    border: 0;
    background: none;
    padding: 4px 0;
    font: inherit;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--accent);
    cursor: pointer;
  }
  .seg {
    display: flex;
    background: var(--sunken);
    border-radius: var(--radius-control);
    padding: 3px;
  }
  .seg button {
    flex: 1;
    border: 0;
    background: none;
    border-radius: var(--radius-control);
    padding: 9px;
    font: inherit;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--ink-2);
    cursor: pointer;
  }
  .seg button[aria-pressed='true'] {
    background: var(--thumb);
    color: var(--ink);
    box-shadow: var(--shadow-thumb);
  }
  .amount-label {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
  }
  .amount {
    font-family: var(--font-display);
    font-variant-numeric: lining-nums;
    font-weight: 700;
    font-size: 22px;
    color: var(--ink);
    white-space: nowrap;
    min-width: 4.4em;
    text-align: right;
  }
  input[type='range'] {
    width: 100%;
    height: 28px;
    margin: 0;
    accent-color: var(--accent);
  }
  .ends {
    display: flex;
    justify-content: space-between;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .sentence {
    margin: auto 0 0;
    padding-top: 18px;
    border-top: 1px solid var(--line);
    font-size: var(--fs-lead);
    line-height: 1.45;
    font-weight: 600;
    /* two lines, so a longer sentence does not grow the card */
    min-height: calc(2lh + 19px);
  }
  .change {
    padding: var(--pad) 0 14px;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .head {
    padding: 0 var(--pad) 8px;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    margin-top: 10px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .legend span {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .k {
    width: 12px;
    height: 12px;
    border-radius: var(--radius-bar);
  }
  .k.now,
  .bar.now {
    background: var(--bench);
  }
  .k.after,
  .bar.after {
    background: var(--you);
  }
  .row {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    padding: 14px var(--pad);
  }
  .row:nth-child(odd) {
    background: var(--stripe);
  }
  .line {
    display: flex;
    flex-direction: column;
    gap: 4px 12px;
  }
  @media (min-width: 560px) {
    .line {
      flex-direction: row;
      justify-content: space-between;
      align-items: baseline;
    }
  }
  .label {
    font-size: var(--fs-body);
    font-weight: 600;
  }
  .vals {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px;
    font-size: var(--fs-body);
    color: var(--ink-2);
  }
  .vals strong {
    color: var(--ink);
  }
  /* fixed widths, so the figures change without moving anything */
  .was,
  .vals strong {
    display: inline-block;
    min-width: 5.2em;
    text-align: right;
  }
  .delta {
    display: inline-block;
    box-sizing: border-box;
    width: 6.8em;
    text-align: center;
    white-space: nowrap;
  }
  .delta {
    font-size: var(--fs-label);
    font-weight: 600;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    background: var(--accent-soft);
    color: var(--accent);
  }
  .delta.same {
    background: var(--sunken);
    color: var(--ink-3);
  }
  .bars {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin-top: 8px;
  }
  .track {
    height: 8px;
  }
  .bar {
    display: block;
    height: 8px;
    border-radius: 0 var(--radius-bar) var(--radius-bar) 0;
  }
  .note {
    margin: 6px 0 0;
    font-size: var(--fs-label);
    line-height: 1.4;
    color: var(--ink-3);
    min-height: 4.2em;
  }
  .swap {
    margin: 0;
    min-height: calc(2lh + 2 * var(--pad));
    padding: var(--pad);
    font-size: var(--fs-body);
    line-height: 1.5;
    color: var(--ink-2);
  }
  .foot {
    margin: 0;
    font-size: var(--fs-label);
    line-height: 1.5;
    color: var(--ink-3);
  }
</style>
