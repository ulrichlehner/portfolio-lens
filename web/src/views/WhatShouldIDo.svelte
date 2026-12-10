<script lang="ts">
  import { untrack } from 'svelte';
  import type { PageData } from '../lib/data';
  import { benchmarkOf } from '../lib/data';
  import { owned as ownedOf } from '../lib/own';
  import { outcome, tryHoldings } from '../lib/trade';
  import { advise, type Step } from '../lib/actions';
  import { betOf, choices, exitStatus, monthlySwing, positionsOf, PRESETS, replay, whipsaw, type ExitStatus } from '../lib/exit';
  import { csv, ordersOf, text as ordersText } from '../lib/orders';
  import { activePlan, copyPlan, freeName, holdingsOf, loadPlans, newId, notInPlan, parsePlanFile, planFileText, problems, savePlans, valuesOf, type ExitRules, type GroupNode, type HoldingNode, type PlanFile, type PlanNode } from '../lib/plan';
  import { day, money, percent } from '../lib/format';
  import Num from '../components/Num.svelte';

  // What should I do? (change add-action-plan): the steps that bring the portfolio back to the person's own plan, the
  // orders that protect each bet, and the plan itself. Everything is computed here; the plan stays in this browser.
  let { data }: { data: PageData } = $props();

  const currency = $derived(data.performance.reportingCurrency ?? 'EUR');
  const holdings = $derived(tryHoldings(data));
  const owned = $derived(ownedOf(data));
  const positions = $derived(positionsOf(data));
  const bench = $derived(benchmarkOf(data));
  const benchName = $derived(bench?.name ?? bench?.isin ?? 'the benchmark');
  const today = $derived((data.performance.valuationDate ?? data.generatedAt).slice(0, 10));
  const cash = $derived(((data.run as { accountCash?: { amount: number } }).accountCash?.amount ?? 0) as number);

  let file = $state<PlanFile>(untrack(() => loadPlans(data)));
  $effect(() => savePlans($state.snapshot(file) as PlanFile));
  const plan = $derived(activePlan(file));

  const eur = (v: number) => money(v, currency, { decimals: 0 });
  const eur2 = (v: number) => money(v, currency, { decimals: 2 });
  const pct = (v: number) => percent(v, { decimals: 1 });
  const value = (uuid: string) => holdings.find((h) => h.uuid === uuid)?.value ?? 0;
  const kinds = $derived(new Map(holdings.map((h) => [h.uuid, h.kind])));

  // the bets: holdings with exit rules, and the holdings Lens counts as bets
  const coreNames = $derived(new Set((data.strategy?.bets?.rows ?? []).filter((r) => r.core).flatMap((r) => r.members.map((m) => m.name))));
  const ruleOf = (uuid: string): ExitRules | undefined => holdingsOf(plan.root).find((h) => h.uuid === uuid)?.exit;
  // bets with a rule first, then single shares, then the largest
  const betPositions = $derived(
    positions
      .filter((p) => ruleOf(p.uuid) || (coreNames.size ? !coreNames.has(p.name) : kinds.get(p.uuid) !== 'FUND'))
      .sort((a, b) => Number(!!ruleOf(b.uuid)) - Number(!!ruleOf(a.uuid)) || Number(kinds.get(a.uuid) === 'FUND') - Number(kinds.get(b.uuid) === 'FUND') || b.value - a.value)
  );
  const BETS_SHOWN = 4;
  let allBets = $state(false);
  const statuses = $derived(
    betPositions.map((p) => {
      const bet = betOf(data, p);
      const rules = ruleOf(p.uuid);
      return rules ? exitStatus(bet, rules, today, currency) : ({ bet, instructions: [], step: null, stop: null } as ExitStatus);
    })
  );

  const taxOf = (uuid: string, amount: number) => {
    const h = holdings.find((x) => x.uuid === uuid);
    if (!h) return null;
    const t = outcome(data, owned, { holding: h, side: 'sell', amount }).tax;
    return t && t !== 'no-lots' ? t.tax : null;
  };
  const advice = $derived(advise(plan, { holdings, cash, owned, taxOf, exits: statuses.flatMap((s) => (s.step ? [s.step] : [])) }));
  const orders = $derived(ordersOf(advice.steps, statuses, positions, kinds));
  const outside = $derived(notInPlan(plan, holdings));
  const broken = $derived(problems(plan.root));

  const verdict = $derived(advice.steps.length === 0 ? 'Nothing to do' : advice.steps.length === 1 ? 'One step brings you back to your plan' : `${advice.steps.length} steps bring you back to your plan`);
  const stepTax = (s: Step) => {
    if (s.side !== 'sell') return null;
    const h = holdings.find((x) => x.uuid === s.uuid);
    if (!h) return null;
    return outcome(data, owned, { holding: h, side: 'sell', amount: s.amount }).tax;
  };
  const sellReasons = $derived(new Set(advice.steps.filter((s) => s.side === 'sell').flatMap((s) => s.reasons.map((r) => r.text))));
  const sold = $derived(advice.steps.filter((s) => s.side === 'sell').reduce((a, s) => a + s.amount, 0));
  const bought = $derived(advice.steps.filter((s) => s.side === 'buy').reduce((a, s) => a + s.amount, 0));
  const taxTotal = $derived(advice.steps.reduce((a, s) => a + (s.side === 'sell' ? taxOf(s.uuid, s.amount) ?? 0 : 0), 0));
  const tryLink = (s: Step) => `#try?h=${encodeURIComponent(s.uuid)}&do=${s.side}&amount=${s.amount}`;

  // the last stop shown per holding, so the view can say when it rose
  const SHOWN_KEY = 'lens-stops';
  const shownStops: Record<string, number> = (() => {
    try {
      return JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '{}');
    } catch {
      return {};
    }
  })();
  $effect(() => {
    const next: Record<string, number> = {};
    for (const s of statuses) if (s.stop !== null) next[s.bet.position.uuid] = Math.round(s.stop * 100) / 100;
    try {
      localStorage.setItem(SHOWN_KEY, JSON.stringify({ ...shownStops, ...next }));
    } catch {
      // the note on a raised stop is lost, nothing else
    }
  });
  const raised = (s: ExitStatus) => {
    const before = shownStops[s.bet.position.uuid];
    return s.stop !== null && before !== undefined && s.stop > before + 0.005 ? before : null;
  };

  // editing
  const touch = () => (file = { ...file });
  function setRules(uuid: string, rules: ExitRules | undefined) {
    let node = holdingsOf(plan.root).find((h) => h.uuid === uuid);
    if (!node) {
      const h = holdings.find((x) => x.uuid === uuid);
      if (!h) return;
      node = { kind: 'holding', id: newId(), uuid, name: h.name };
      plan.root.children.push(node);
    }
    node.exit = rules;
    touch();
  }
  const presetIndex = (rules: ExitRules | undefined) => PRESETS.findIndex((p) => JSON.stringify(p.rules) === JSON.stringify(rules ?? null));
  const groups = (root: GroupNode): GroupNode[] => [root, ...root.children.flatMap((c) => (c.kind === 'group' ? groups(c) : []))];
  const parentOf = (root: GroupNode, id: string): GroupNode | null => {
    for (const c of root.children) {
      if (c.id === id) return root;
      if (c.kind === 'group') {
        const p = parentOf(c, id);
        if (p) return p;
      }
    }
    return null;
  };
  function moveTo(node: PlanNode, groupId: string) {
    const from = parentOf(plan.root, node.id);
    const to = groups(plan.root).find((g) => g.id === groupId);
    if (!to || from === to) return;
    if (from) from.children = from.children.filter((c) => c.id !== node.id);
    to.children.push(node);
    touch();
  }
  function addHolding(uuid: string, groupId: string) {
    const h = holdings.find((x) => x.uuid === uuid);
    const to = groups(plan.root).find((g) => g.id === groupId);
    if (!h || !to) return;
    to.children.push({ kind: 'holding', id: newId(), uuid, name: h.name });
    touch();
  }
  function addGroup(parent: GroupNode) {
    parent.children.push({ kind: 'group', id: newId(), name: 'New group', children: [] });
    touch();
  }
  function removeGroup(node: GroupNode) {
    const parent = parentOf(plan.root, node.id);
    if (!parent) return;
    parent.children = [...parent.children.filter((c) => c.id !== node.id), ...node.children];
    touch();
  }
  const percentIn = (v: number | undefined) => (v === undefined ? '' : String(Math.round(v * 1000) / 10));
  const percentOut = (text: string): number | undefined => {
    const n = Number(text.replace(',', '.'));
    return text.trim() === '' || !Number.isFinite(n) ? undefined : Math.min(100, Math.max(0, n)) / 100;
  };
  function newScenario() {
    const name = freeName(file, plan.name);
    file = { ...file, plans: [...file.plans, copyPlan($state.snapshot(plan) as typeof plan, name)], active: name };
  }
  function removeScenario() {
    if (file.plans.length < 2) return;
    const rest = file.plans.filter((p) => p.name !== plan.name);
    file = { ...file, plans: rest, active: rest[0].name };
  }
  function renameScenario(name: string) {
    const clean = name.trim();
    if (!clean || file.plans.some((p) => p !== plan && p.name === clean)) return;
    const old = plan.name;
    plan.name = clean;
    file = { ...file, active: file.active === old ? clean : file.active };
  }
  let loadNote = $state('');
  async function load(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    const parsed = parsePlanFile(await f.text());
    if (parsed) {
      file = parsed;
      loadNote = `Loaded ${parsed.plans.length === 1 ? 'one plan' : `${parsed.plans.length} plans`}.`;
    } else loadNote = 'That file is not a Lens plan.';
  }
  function download(name: string, body: string, type: string) {
    const url = URL.createObjectURL(new Blob([body], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    a.click();
    URL.revokeObjectURL(url);
  }
  let copied = $state(false);
  async function copyOrders() {
    try {
      await navigator.clipboard.writeText(ordersText(orders, currency));
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      copied = false;
    }
  }

  // scenarios side by side
  const compare = $derived(
    file.plans.map((p) => {
      const a = advise(p, { holdings, cash, owned, taxOf, exits: [] });
      const tax = a.steps.reduce((sum, s) => sum + (s.side === 'sell' ? taxOf(s.uuid, s.amount) ?? 0 : 0), 0);
      return { name: p.name, steps: a.steps.length, moved: a.steps.filter((s) => s.side === 'sell').reduce((sum, s) => sum + s.amount, 0), tax };
    })
  );

  const REPLAYED = PRESETS.filter((x) => x.rules.trailing !== undefined || x.rules.stopLoss !== undefined || x.rules.takeProfit !== undefined);
  const total = $derived(holdings.reduce((a, h) => a + h.value, 0));
  const values = $derived(valuesOf(plan.root, value));
  const nextText = $derived(
    advice.next ? `A step will be due when ${advice.next.name} ${advice.next.direction === 'above' ? 'passes' : 'falls below'} ${pct(advice.next.edge)}; it is ${pct(advice.next.share)} now.` : null
  );
  const swingText = (s: ExitStatus, d: number) => {
    const w = whipsaw(s.bet, d);
    if (w.years < 0.5) return null;
    return w.hits === 0 ? `A stop ${pct(d)} below the high was never hit at month ends.` : `At month ends, a stop ${pct(d)} below the high was hit ${w.hits} ${w.hits === 1 ? 'time' : 'times'} in ${Math.max(1, Math.round(w.years))} ${Math.round(w.years) <= 1 ? 'year' : 'years'}; ${w.recovered} of them came back above the old high.`;
  };
</script>

<main>
  <div class="grid">
    <section class="card s5 verdict" aria-labelledby="do-title">
      <h1 class="display h1" id="do-title">What should I do?</h1>
      <p class="big" aria-live="polite">{verdict}</p>
      <p class="sub">
        By your plan "{plan.name}", with the prices of {day(today)}.
        {#if advice.steps.length === 0 && nextText}{nextText}{/if}
      </p>
      {#if advice.steps.length}
        <dl class="sum">
          <div><dt>Sell</dt><dd><Num text={eur(sold)} /></dd></div>
          <div><dt>Buy</dt><dd><Num text={eur(bought)} /></dd></div>
          <div><dt>Tax about</dt><dd><Num text={eur(taxTotal)} /></dd></div>
        </dl>
      {/if}
      {#if file.plans.length > 1}
        <label class="field">
          <span>Plan</span>
          <select aria-label="Plan" value={file.active} onchange={(e) => (file = { ...file, active: (e.currentTarget as HTMLSelectElement).value })}>
            {#each file.plans as p (p.name)}<option value={p.name}>{p.name}</option>{/each}
          </select>
        </label>
      {/if}
      {#if broken.length}
        <p class="warn">The targets inside {broken.map((b) => `${b.name} add up to ${pct(b.sum)}`).join(', ')}, not 100%. Fix them in your plan below.</p>
      {/if}
      {#if outside.length}
        <p class="warn">{outside.length === 1 ? `${outside[0].name} is` : `${outside.length} holdings are`} not in your plan and get no step.</p>
      {/if}
    </section>

    <section class="card s7 steps" aria-labelledby="steps-title">
      <h2 class="card-title" id="steps-title">Steps</h2>
      {#if advice.steps.length === 0}
        <p class="empty">Your portfolio is within your plan. {nextText ?? ''}</p>
      {:else}
        <ol>
          {#each advice.steps as s (s.uuid)}
            {@const tax = stepTax(s)}
            <li>
              <div class="what">
                <strong class:sell={s.side === 'sell'} class:buy={s.side === 'buy'}>{s.side === 'sell' ? 'Sell' : 'Buy'} <Num text={eur(s.amount)} /></strong>
                <span class="nm" title={s.name}>of {s.name}</span>
                <a class="try" href={tryLink(s)}>Try it</a>
              </div>
              {#if s.side === 'buy' && s.reasons.every((r) => sellReasons.has(r.text))}
                <p class="why">With the money from the sales above, kept in the same part of your plan</p>
              {:else}
                {#each s.reasons as r}<p class="why">{r.text}</p>{/each}
              {/if}
              {#if tax && tax !== 'no-lots'}
                <p class="tax">{tax.tax === null ? 'Set your tax rate to see the tax' : tax.tax > 0 ? `Tax about ${eur(tax.tax)} on a gain of ${eur(tax.gain)}` : tax.gain < 0 ? `Realizes a loss of ${eur(-tax.gain)}: no tax` : 'No tax'}</p>
              {/if}
            </li>
          {/each}
        </ol>
      {/if}
    </section>

    <section class="card s12 bets" aria-labelledby="bets-title">
      <h2 class="card-title" id="bets-title">Your bets</h2>
      <p class="card-sub">For each bet, pick when to get out. Lens tells you the order to keep at your broker and when to change it. Lens never trades: only the order at your broker sells between runs.</p>
      {#if statuses.length === 0}
        <p class="empty">Lens sees no bets: every holding is part of your core. A holding gets exit rules once you pick one here, so add a bet to your plan first.</p>
      {/if}
      <div class="bet-grid">
        {#each allBets ? statuses : statuses.slice(0, BETS_SHOWN) as s (s.bet.position.uuid)}
          {@const p = s.bet.position}
          {@const rules = ruleOf(p.uuid)}
          <article class="bet">
            <header>
              <h3 title={p.name}>{p.name}</h3>
              <p class="facts">
                <span>Price <Num text={eur2(p.price)} /></span>
                {#if s.bet.paid !== null}<span>Paid <Num text={eur2(s.bet.paid)} /> a share</span>{/if}
                <span>High <Num text={eur2(s.bet.high.price)} /></span>
                {#if s.bet.excess !== null}<span>{s.bet.excess < 0 ? 'Behind' : 'Ahead of'} {benchName} by {pct(Math.abs(s.bet.excess))}</span>{/if}
              </p>
            </header>
            <label class="field">
              <span>Exit rule</span>
              <select
                value={String(presetIndex(rules))}
                onchange={(e) => {
                  const i = Number((e.currentTarget as HTMLSelectElement).value);
                  setRules(p.uuid, i >= 0 ? { ...PRESETS[i].rules } : undefined);
                }}
              >
                <option value="-1">{rules && presetIndex(rules) < 0 ? 'Your own rule' : 'No rule yet'}</option>
                {#each PRESETS as preset, i}<option value={String(i)}>{preset.label}</option>{/each}
              </select>
            </label>
            {#if rules}
              {#each s.instructions as i}
                <div class="instr" class:fired={i.fired}>
                  <p class="order">{i.fired ? 'Your rule fires: sell (see Steps)' : i.text}{#if i.kind === 'stop' && !i.fired && raised(s) !== null} <span class="up">up from {eur2(raised(s)!)}</span>{/if}</p>
                  <p class="rule">{i.rule}</p>
                </div>
              {/each}
            {:else}
              {@const c = choices(data, s.bet)}
              <div class="choices">
                <div><span class="ch">Hold</span><span>No tax now. You keep the bet{s.bet.excess !== null ? `, ${s.bet.excess < 0 ? 'behind' : 'ahead of'} ${benchName} by ${pct(Math.abs(s.bet.excess))} so far` : ''}.</span></div>
                <div>
                  <span class="ch">Sell now</span>
                  <span>
                    {#if c.gain === null}Lens has no purchases on record for it, so it cannot tell the gain or the tax.{:else}
                      {c.gain < 0 ? `Realizes a loss of ${eur(-c.gain)}` : `Realizes a gain of ${eur(c.gain)}`}{c.tax !== null && c.tax > 0 ? `, tax about ${eur(c.tax)}` : ''}.
                      {#if c.offset && c.offset.gains > 0}It could offset {eur(Math.min(-c.gain, c.offset.gains))} of the {eur(c.offset.gains)} you gained this year{c.offset.saves !== null ? `, which saves about ${eur(c.offset.saves)} in tax` : ''}.{/if}
                    {/if}
                  </span>
                </div>
                <div><span class="ch">Move into your core</span><span>The same tax as selling now; the money then follows your plan.</span></div>
              </div>
              <p class="ask">Pick a rule above. Lens does not choose between these for you.</p>
            {/if}
            {#if p.history.length > 3}
              <details>
                <summary>What each rule would have done (hindsight)</summary>
                <table>
                  <thead><tr><th>Rule</th><th>Sold</th><th class="r">Against holding</th></tr></thead>
                  <tbody>
                    {#each REPLAYED as preset}
                      {@const r = replay(s.bet, preset.rules)}
                      <tr>
                        <td>{r.rule}</td>
                        <td>{r.sold ? `${day(r.sold.date)} at ${eur2(r.sold.price)}` : 'Never'}</td>
                        <td class="r"><Num text={r.sold ? money(r.againstHold, currency, { signed: true, decimals: 0 }) : '–'} /></td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
                <p class="note">
                  Replayed on month-end prices since you bought, so it misses moves within a month. A rule picked because it would have worked on this past curve may not work on the next one.
                  {#if monthlySwing(s.bet) !== null}This holding usually moves about {pct(monthlySwing(s.bet)!)} in a month.{/if}
                  {swingText(s, rules?.trailing ?? 0.15) ?? ''}
                </p>
              </details>
            {/if}
          </article>
        {/each}
      </div>
      {#if statuses.length > BETS_SHOWN}
        <button type="button" class="link more" aria-expanded={allBets} onclick={() => (allBets = !allBets)}>{allBets ? 'Show fewer bets' : `Show all ${statuses.length} bets`}</button>
      {/if}
    </section>

    <section class="card s5 money" aria-labelledby="money-title">
      <h2 class="card-title" id="money-title">New money</h2>
      <label class="field">
        <span>You invest each month</span>
        <input type="number" min="0" step="50" inputmode="decimal" value={plan.monthly || ''} placeholder="0" oninput={(e) => { plan.monthly = Math.max(0, Number((e.currentTarget as HTMLInputElement).value) || 0); touch(); }} />
      </label>
      {#if cash > 0}<p class="sub">Cash in your accounts: <Num text={eur(cash)} /></p>{/if}
      {#if advice.newMoney && advice.newMoney.split.length}
        <p class="lead">Put your next <Num text={eur(advice.newMoney.amount)} /> into</p>
        <ul class="split">
          {#each advice.newMoney.split as x (x.uuid)}<li><span class="nm" title={x.name}>{x.name}</span><Num text={eur(x.amount)} /></li>{/each}
        </ul>
        <p class="note">Buying alone moves your mix toward the plan, with no sale and no tax.</p>
      {:else}
        <p class="empty">Enter what you invest each month, and Lens splits it so that buying alone moves your mix toward your plan.</p>
      {/if}
    </section>

    <section class="card s7 orders" aria-labelledby="orders-title">
      <h2 class="card-title" id="orders-title">Orders for your broker</h2>
      {#if orders.length === 0}
        <p class="empty">No orders today.</p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="table-wrap" tabindex="0" role="region" aria-label="Orders">
          <table>
            <thead><tr><th>Order</th><th>Holding</th><th class="r">Amount or shares</th><th class="r">Price</th></tr></thead>
            <tbody>
              {#each orders as o}
                <tr>
                  <td>{o.side} · {o.type === 'Market or limit' ? 'now' : o.type.toLowerCase()}</td>
                  <td><span class="nm" title={o.name}>{o.name}</span>{#if o.isin}<span class="isin">{o.isin}</span>{/if}</td>
                  <td class="r"><Num text={o.amount !== null ? eur(o.amount) : `${o.shares} shares`} />{#if o.amount !== null && o.shares}<span class="isin">about {o.shares} shares</span>{/if}</td>
                  <td class="r"><Num text={o.type === 'Market or limit' ? (o.limit !== null ? `limit ${eur2(o.limit)}` : '–') : eur2(o.price ?? 0)} /></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div class="actions">
          <button type="button" onclick={copyOrders}>{copied ? 'Copied' : 'Copy'}</button>
          <button type="button" onclick={() => window.print()}>Print</button>
          <button type="button" onclick={() => download(`lens-orders-${today}.csv`, csv(orders, currency), 'text/csv')}>Download CSV</button>
        </div>
        <p class="note">Prices of {day(today)}. Limits are a suggestion, 1% beyond the last price. Type the orders into your broker yourself; Lens sends nothing.</p>
      {/if}
    </section>

    <section class="card s12 plan" aria-labelledby="plan-title">
      <div class="plan-head">
        <h2 class="card-title" id="plan-title">Your plan</h2>
        <div class="actions">
          <button type="button" onclick={newScenario}>New plan from this one</button>
          {#if file.plans.length > 1}<button type="button" onclick={removeScenario}>Delete this plan</button>{/if}
          <button type="button" onclick={() => download('lens-plan.json', planFileText($state.snapshot(file) as PlanFile), 'application/json')}>Save to a file</button>
          <label class="file-btn">Load a file<input type="file" accept="application/json,.json" onchange={load} /></label>
        </div>
      </div>
      {#if loadNote}<p class="note" role="status">{loadNote}</p>{/if}
      <label class="field name">
        <span>Name</span>
        <input type="text" value={plan.name} onchange={(e) => renameScenario((e.currentTarget as HTMLInputElement).value)} />
      </label>
      <p class="card-sub">Each group gets a target share of the group above it, with a band around it, or only a maximum share of all your money. Steps keep every level within its band, from the top down.</p>
      <div class="tree">
        {#snippet node(n: PlanNode, depth: number)}
          {#if n.kind === 'group'}
            <div class="g" style="--depth:{depth}">
              <div class="row">
                {#if depth > 0}
                  <input class="gname" type="text" aria-label="Group name" value={n.name} onchange={(e) => { n.name = (e.currentTarget as HTMLInputElement).value || n.name; touch(); }} />
                {:else}
                  <strong class="gname">All your money</strong>
                {/if}
                <span class="now"><Num text={pct(total > 0 ? (values.get(n.id) ?? 0) / total : 0)} /> now</span>
                {#if depth > 0}
                  <label class="mini"><span>Target %</span><input type="text" inputmode="decimal" value={percentIn(n.target)} onchange={(e) => { n.target = percentOut((e.currentTarget as HTMLInputElement).value); touch(); }} /></label>
                  <label class="mini"><span>± pp</span><input type="text" inputmode="decimal" value={percentIn(n.band ?? 0.05)} onchange={(e) => { n.band = percentOut((e.currentTarget as HTMLInputElement).value); touch(); }} /></label>
                  <label class="mini"><span>Max %</span><input type="text" inputmode="decimal" value={percentIn(n.max)} onchange={(e) => { n.max = percentOut((e.currentTarget as HTMLInputElement).value); touch(); }} /></label>
                {/if}
                <button type="button" class="link" onclick={() => addGroup(n)}>Add group</button>
                {#if depth > 0}<button type="button" class="link" onclick={() => removeGroup(n)}>Remove</button>{/if}
              </div>
              {#each n.children as c (c.id)}{@render node(c, depth + 1)}{/each}
            </div>
          {:else}
            <div class="h row" style="--depth:{depth}">
              <span class="nm" title={n.name}>{n.name}</span>
              <span class="now"><Num text={pct(total > 0 ? value(n.uuid) / total : 0)} /></span>
              <label class="mini"><span>Max %</span><input type="text" inputmode="decimal" value={percentIn(n.max)} onchange={(e) => { (n as HoldingNode).max = percentOut((e.currentTarget as HTMLInputElement).value); touch(); }} /></label>
              <label class="mini move"><span>Move to</span>
                <select value={parentOf(plan.root, n.id)?.id ?? ''} onchange={(e) => moveTo(n, (e.currentTarget as HTMLSelectElement).value)}>
                  {#each groups(plan.root) as g (g.id)}<option value={g.id}>{g === plan.root ? 'All your money' : g.name}</option>{/each}
                </select>
              </label>
            </div>
          {/if}
        {/snippet}
        {@render node(plan.root, 0)}
      </div>
      {#if outside.length}
        <h3 class="sub-title">Not in your plan</h3>
        <ul class="outside">
          {#each outside as h (h.uuid)}
            <li>
              <span class="nm" title={h.name}>{h.name}</span>
              <Num text={eur(h.value)} />
              <select aria-label="Add {h.name} to" value="" onchange={(e) => addHolding(h.uuid, (e.currentTarget as HTMLSelectElement).value)}>
                <option value="" disabled>Add to …</option>
                {#each groups(plan.root) as g (g.id)}<option value={g.id}>{g === plan.root ? 'All your money' : g.name}</option>{/each}
              </select>
            </li>
          {/each}
        </ul>
      {/if}
      <div class="limits">
        <label class="mini"><span>Largest company, max %</span><input type="text" inputmode="decimal" value={percentIn(plan.limits.company)} onchange={(e) => { plan.limits.company = percentOut((e.currentTarget as HTMLInputElement).value) ?? 1; touch(); }} /></label>
        <label class="mini"><span>Largest line of business, max %</span><input type="text" inputmode="decimal" value={percentIn(plan.limits.business)} onchange={(e) => { plan.limits.business = percentOut((e.currentTarget as HTMLInputElement).value) ?? 1; touch(); }} /></label>
        <label class="mini"><span>Smallest position, %</span><input type="text" inputmode="decimal" value={percentIn(plan.limits.smallest)} onchange={(e) => { plan.limits.smallest = percentOut((e.currentTarget as HTMLInputElement).value) ?? 0; touch(); }} /></label>
        <label class="check"><input type="checkbox" checked={plan.newMoneyFirst} onchange={(e) => { plan.newMoneyFirst = (e.currentTarget as HTMLInputElement).checked; touch(); }} /> New money before sales, within {plan.horizon} months</label>
      </div>
      {#if file.plans.length > 1}
        <h3 class="sub-title">Your plans side by side</h3>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="table-wrap" tabindex="0" role="region" aria-label="Your plans side by side">
          <table>
            <thead><tr><th>Plan</th><th class="r">Steps</th><th class="r">Sold</th><th class="r">Tax now</th></tr></thead>
            <tbody>
              {#each compare as c (c.name)}
                <tr class:active={c.name === file.active}><td>{c.name}</td><td class="r"><Num text={String(c.steps)} /></td><td class="r"><Num text={eur(c.moved)} /></td><td class="r"><Num text={eur(c.tax)} /></td></tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
      <p class="note">Your plans stay in this browser. Save them to a file to keep them or to use them on another device.</p>
    </section>

    <p class="s12 foot">
      Lens does not time the market. Most gaps between a portfolio and its benchmark are within the usual swings, so your plan, not today's price, decides a step.
      These steps follow the rules you set. They are not personal investment advice. Tax is an estimate at your rate, oldest purchases first; check your country's rules.
    </p>
  </div>
</main>

<style>
  .verdict,
  .steps,
  .bets,
  .money,
  .orders,
  .plan {
    padding: var(--pad-lg);
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }
  .h1 {
    margin: 0;
    font-size: clamp(26px, 7vw, 32px);
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: -0.02em;
  }
  .big {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(22px, 5vw, 28px);
    font-weight: 600;
    line-height: 1.2;
    color: var(--ink);
  }
  .sub,
  .card-sub,
  .empty,
  .note {
    margin: 0;
    font-size: var(--fs-small);
    line-height: 1.45;
    color: var(--ink-2);
  }
  .note {
    color: var(--ink-3);
  }
  .warn {
    margin: 0;
    padding: 10px 12px;
    border-radius: var(--radius-control);
    background: var(--bad-soft);
    color: var(--ink);
    font-size: var(--fs-small);
  }
  .card-title {
    margin: 0;
  }
  .sum {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin: 4px 0 0;
  }
  .sum div {
    padding: 10px 12px;
    border-radius: var(--radius-control);
    background: var(--sunken);
  }
  .sum dt {
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .sum dd {
    margin: 2px 0 0;
    font-family: var(--font-display);
    font-weight: 600;
    font-size: 18px;
    color: var(--ink);
  }
  ol,
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .steps li {
    padding: 12px 0;
    border-top: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .what {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 8px;
  }
  .what strong {
    font-family: var(--font-display);
    font-size: 18px;
  }
  .sell {
    color: var(--bad);
  }
  .buy {
    color: var(--good);
  }
  .nm {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .what .nm {
    flex: 1 1 12ch;
  }
  .try {
    margin-left: auto;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--accent);
  }
  .why,
  .tax,
  .rule {
    margin: 0;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .tax {
    color: var(--ink-3);
  }
  .bet-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--gap);
  }
  @media (min-width: 720px) {
    .bet-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  .bet {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: var(--pad);
    border-radius: var(--radius-tile);
    background: var(--sunken);
    min-width: 0;
  }
  .bet h3 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 18px;
    overflow-wrap: anywhere;
  }
  .facts {
    margin: 4px 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .instr {
    padding: 10px 12px;
    border-radius: var(--radius-control);
    background: var(--surface);
  }
  .instr.fired {
    box-shadow: inset 0 0 0 2px var(--bad);
  }
  .order {
    margin: 0 0 2px;
    font-weight: 600;
    color: var(--ink);
  }
  .up {
    font-weight: 500;
    color: var(--good);
    font-size: var(--fs-small);
  }
  .choices {
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .choices > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 12px;
    border-radius: var(--radius-control);
    background: var(--surface);
  }
  .ch {
    font-weight: 600;
    color: var(--ink);
  }
  .ask {
    margin: 0;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--ink-2);
  }
  details summary {
    cursor: pointer;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--accent);
    padding: 4px 0;
  }
  details .note {
    margin-top: 8px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-small);
  }
  th {
    text-align: left;
    font-weight: 600;
    color: var(--ink-3);
    padding: 6px 8px;
  }
  td {
    padding: 8px;
    vertical-align: top;
    color: var(--ink-2);
  }
  tbody tr:nth-child(odd) td {
    background: var(--stripe);
  }
  tr.active td {
    color: var(--ink);
    font-weight: 600;
  }
  .r {
    text-align: right;
    white-space: nowrap;
  }
  .table-wrap {
    overflow-x: auto;
  }
  .isin {
    display: block;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: var(--fs-small);
    color: var(--ink-3);
  }
  select,
  input[type='text'],
  input[type='number'] {
    font: inherit;
    font-size: var(--fs-body);
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-control);
    padding: 8px 10px;
    min-width: 0;
    max-width: 100%;
  }
  .bet select {
    width: 100%;
  }
  .lead {
    margin: 4px 0 0;
    font-weight: 600;
    color: var(--ink);
  }
  .split li,
  .outside li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 8px 0;
    border-top: 1px solid var(--line);
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .outside li .nm {
    flex: 1;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .actions button,
  .file-btn {
    border: 0;
    border-radius: var(--radius-control);
    padding: 8px 14px;
    background: var(--sunken);
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-small);
    font-weight: 600;
    cursor: pointer;
  }
  .file-btn input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }
  .file-btn {
    position: relative;
  }
  .file-btn:focus-within {
    outline: 2px solid var(--accent);
  }
  .plan-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px 16px;
  }
  .name input {
    max-width: 24rem;
  }
  .tree {
    display: flex;
    flex-direction: column;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    padding: 8px 0 8px calc(var(--depth, 0) * 16px);
    border-top: 1px solid var(--line);
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .g > .row {
    color: var(--ink);
  }
  .gname {
    flex: 1 1 10rem;
    font-weight: 600;
  }
  .h .nm {
    flex: 1 1 10rem;
  }
  .now {
    color: var(--ink-3);
    white-space: nowrap;
  }
  .mini {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--fs-label);
    color: var(--ink-3);
  }
  .mini input {
    width: 4.5em;
    padding: 6px 8px;
  }
  .move select {
    padding: 6px 8px;
    max-width: 12rem;
  }
  .link {
    border: 0;
    background: none;
    padding: 4px 0;
    font: inherit;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--accent);
    cursor: pointer;
  }
  .more {
    align-self: flex-start;
  }
  .limits {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 20px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .sub-title {
    margin: 8px 0 0;
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--ink);
  }
  .foot {
    margin: 0;
    font-size: var(--fs-small);
    line-height: 1.5;
    color: var(--ink-3);
  }
  @media print {
    .verdict,
    .steps,
    .bets,
    .money,
    .plan,
    .foot {
      display: none;
    }
    .orders .actions {
      display: none;
    }
  }
</style>
