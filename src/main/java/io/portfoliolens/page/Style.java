package io.portfoliolens.page;

/**
 * The inline stylesheet of the page: light and dark palettes through the system color scheme, a
 * bar that stays at the top, and two panes on wide screens. Rules under {@code .js} apply only
 * when scripts run; without them the charts are shown below each other and nothing is sticky.
 * <p>
 * The rules of the page's design are the guide {@code openspec/specs/page-design/spec.md}: one alignment line per
 * card with controls and markers in the gutter, three emphasis levels, the type scale, the spacing groups, and
 * tokens before values. This comment only names where things are:
 * <ul>
 * <li>Tokens on {@code :root}, each with a light and a dark value:
 * <ul>
 * <li>surfaces {@code --bg}, {@code --panel}, {@code --line}, {@code --hover}, {@code --row-alt} for row stripes</li>
 * <li>text by emphasis: {@code --fg}, {@code --muted}, {@code --faint}</li>
 * <li>{@code --accent} for everything interactive, {@code --on-accent} on it</li>
 * <li>state colours {@code --good}, {@code --bad} for text and {@code --good-bg}, {@code --bad-bg}, {@code --good-line}, {@code --bad-line} for the lead card, and its text levels {@code --good-fg}, {@code --good-muted}, {@code --bad-fg}, {@code --bad-muted}</li>
 * <li>type {@code --fs-*}, spacing {@code --sp-*}, radii {@code --r}, {@code --r-l}, {@code --r-pill}, control height
 * {@code --ctl-h}, {@code --shadow}, column widths {@code --w-*}</li>
 * <li>data colours {@code --c-*}, {@code --tm-*}, {@code --cov-*}, {@code --mx-*}, never used for controls</li>
 * </ul>
 * </li>
 * <li>Building blocks: controls, cards, chips, tabs, tiles, disclosure (one chevron), small charts as backgrounds of
 * one element ({@code Charts}).</li>
 * </ul>
 */
final class Style
{
    private Style()
    {
    }

    static final String CSS = """
                    :root{color-scheme:light dark;--bg:#fbfbfa;--fg:#1d2125;--muted:#5d646b;--line:#d9dcdf;--panel:#ffffff;
                    --c-direct:#2CA02C;--c-indirect:#1F77B4;--tm-bg:#1F77B4;--tm-label:#ffffff;--tm-other:#7d9bb8;
                    --cov-companies:#7b5ea7;--cov-ungrouped:#a3b84a;--cov-cash:#9aa1a8;--cov-unverified:#e0a43a;
                    --cov-unresolved:#c4473a;--warn-bg:#fff4dc;--warn-line:#d79a1e;--info-bg:#eef4fb;--target:#fff1b8;
                    --mx-0:#eef3f8;--mx-1:#1f4e89;--mx-on:#ffffff;--on-accent:#ffffff;--faint:#666d73;--c-pos:#2e9a50;--c-neg:#d2462e;--c-bench:#6250d6;--c-share:#2a78d6;--c-share-2:#9cc3ef;--good:#2f6b1f;--bad:#a32d2d;--good-bg:#d4ecd0;--bad-bg:#f8d2ce;--good-line:#9ccd94;--bad-line:#e9a39b;--good-fg:#14260f;--bad-fg:#3a1411;--good-muted:#3d5c38;--bad-muted:#76403b;--c-port:#1d2125;--c-gold:#9a6f00;--row-alt:#f6f7f8;--c-cost:#8a8f95;--hover:#f1f2f3;--bar-h:68px;
                    --accent:#2563a8;--r:6px;--r-l:10px;--r-pill:999px;--ctl-h:30px;--shadow:0 4px 14px rgba(0,0,0,.18);
                    --tool-h:40px;--stick:var(--bar-h);
                    --fs-s:12px;--fs-m:14px;--fs-l:17px;--fs-xl:22px;--sp-1:4px;--sp-2:8px;--sp-3:16px;--sp-4:32px;
                    --font:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--font-mono:ui-monospace,Menlo,Consolas,monospace;
                    --lh-1:1;--lh-2:1.25;--lh-3:1.3;--lh-4:1.4;--lh-5:1.45;--w-page:1680px;--w-hint:420px;
                    --z-head:5;--z-hint:15;--z-tool:19;--z-bar:20;--z-guide:30;--scrim:rgba(16,20,24,.45);--ring:#2563a8;--dur-1:.15s;--ease:ease;--tm-halo:rgba(0,0,0,.25);
                    --w-name:16em;--w-rank:calc(4ch + 16px);--w-cnt:calc(7ch + 16px);--w-amt:calc(16ch + 16px);
                    --w-amtm:calc(27ch + 16px);--w-pct:calc(12ch + 16px);--w-pp:calc(11ch + 16px);
                    --w-date:calc(12ch + 16px);--w-chips:calc(11ch + 16px)}
                    @media (prefers-color-scheme:dark){:root{--bg:#15181b;--fg:#e6e8ea;--muted:#a1a8af;--line:#33393f;
                    --panel:#1d2125;--tm-other:#3f566e;
                    --cov-companies:#a58ad6;--cov-ungrouped:#b9cc5c;--cov-cash:#7c848c;--cov-unverified:#e8b45a;
                    --cov-unresolved:#e0675a;--warn-bg:#3a2e12;--warn-line:#d79a1e;--info-bg:#1c2b3b;--target:#4a4214;
                    --mx-0:#22303e;--mx-1:#8db8f2;--mx-on:#15181b;--on-accent:#15181b;--faint:#858c93;--c-pos:#4cbf78;--c-neg:#ec7356;--c-bench:#a99ff0;--c-share:#5b9be6;--c-share-2:#2d4f78;--good:#5cc884;--bad:#f2836a;--good-bg:#173d25;--bad-bg:#4a201b;--good-line:#2f6b42;--bad-line:#83403a;--good-fg:#e1f3e5;--bad-fg:#fde6e2;--good-muted:#a6d2b1;--bad-muted:#e3aba3;--c-port:#e6e8ea;--c-gold:#e0b341;--row-alt:#212529;--c-cost:#9aa1a8;--hover:#1f2428;--accent:#8db8f2;--shadow:0 4px 14px rgba(0,0,0,.5);--tm-halo:rgba(0,0,0,.25);--scrim:rgba(0,0,0,.6);--ring:#8db8f2}}
                    *{box-sizing:border-box}
                    html{scrollbar-gutter:stable}
                    body{margin:0 auto;max-width:var(--w-page);padding:0 var(--sp-3) var(--sp-3);background:var(--bg);color:var(--fg);
                    font:var(--fs-m)/var(--lh-5) var(--font)}
                    h1{font-size:var(--fs-l);margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
                    h2{font-size:var(--fs-l);margin:0 0 6px}
                    table,.summary dd{font-variant-numeric:tabular-nums}
                    [hidden]{display:none!important}
                    html:not(.js) .needs-js{display:none}
                    :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
                    .topbar{position:sticky;top:0;z-index:var(--z-bar);height:var(--bar-h);margin:0 -16px 12px;padding:var(--sp-2) var(--sp-3) 0;
                    background:var(--bg);border-bottom:1px solid var(--line)}
                    .bar-main{display:flex;align-items:center;gap:10px;height:32px}
                    .bar-main h1{flex:0 1 auto;min-width:0;margin-right:var(--sp-2)}
                    .js .bar-main h1{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
                    select,input[type=search],.back,.show-more{font:inherit;height:var(--ctl-h);padding:0 10px;
                    color:var(--fg);background-color:var(--panel);border:1px solid var(--line);border-radius:var(--r)}
                    select,.back,.show-more{cursor:pointer}
                    select:hover,input[type=search]:hover,.back:hover,.show-more:hover{border-color:var(--muted)}
                    select:focus-visible,input[type=search]:focus-visible{outline-offset:-1px}
                    select{appearance:none;-webkit-appearance:none;padding-right:28px;font-weight:600;
                    background-image:linear-gradient(45deg,transparent 50%,var(--muted) 50%),
                    linear-gradient(135deg,var(--muted) 50%,transparent 50%);
                    background-position:calc(100% - 15px) 50%,calc(100% - 10px) 50%;background-size:5px 5px;
                    background-repeat:no-repeat}
                    .back,.show-more{height:22px;padding:0 var(--sp-2);font-size:var(--fs-s)}
                    #search{flex:0 1 240px;min-width:90px}
                    .sections{display:flex;gap:var(--sp-4);margin-left:auto;min-width:0;white-space:nowrap;overflow-x:auto;
                    scrollbar-width:none;padding-top:6px;margin-top:-6px}
                    .js .sections{margin-left:0}
                    /* one tab design for view, period, sub-view and chart tabs (change view-tabs, D2): no padding and no
                       background, so the first tab starts at the content edge; the selected tab has the accent underline
                       and the text colour, at the same weight, so no tab changes its width */
                    .sections a,.tabs button{display:inline-flex;align-items:center;gap:6px;flex:none;height:var(--ctl-h);
                    margin:0 0 -1px;padding:0;font:inherit;font-weight:400;color:var(--muted);background:none;border:0;
                    border-bottom:2px solid transparent;text-decoration:none;cursor:pointer}
                    .sections a:hover,.tabs button:hover{color:var(--fg)}
                    .sections a[aria-selected=true],.tabs button[aria-selected=true]{color:var(--fg);border-bottom-color:var(--accent)}
                    .sections a:focus-visible,.tabs button:focus-visible{outline-offset:2px}
                    .sections .count{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;
                    padding:0 5px;border-radius:var(--r-pill);background:var(--accent);color:var(--on-accent);font-size:var(--fs-s);
                    font-weight:600;line-height:var(--lh-1);font-variant-numeric:tabular-nums;transform:translateY(-6px)}
                    /* the scrolling tab row clips what lies outside its box: its top padding is the badge's lift, taken
                       back by a negative margin, so the badge shows whole and the bar keeps its height (change
                       lead-card-layout, D4) */
                    .page-section{scroll-margin-top:calc(var(--bar-h) + 8px);margin-top:24px;padding-top:14px;
                    border-top:1px solid var(--line)}
                    #overview{margin-top:0;padding-top:0;border-top:0}
                    html[data-view] .page-section:not(.current),.js:not([data-view]) .page-section:not(#overview){display:none}
                    .js .page-section{margin-top:0;padding-top:0;border-top:0}
                    .toolbar{position:sticky;top:var(--bar-h);z-index:var(--z-tool);display:flex;align-items:center;gap:10px;
                    height:var(--tool-h);margin:0 -16px 12px;padding:0 var(--sp-3);background:var(--bg);border-bottom:1px solid var(--line)}
                    .toolbar label{color:var(--muted);white-space:nowrap}
                    .toolbar .tabs{align-self:stretch;margin:0;border-bottom:0}
                    .toolbar .tabs button{height:calc(var(--tool-h) - 1px);margin:0}
                    .js #exposure{--stick:calc(var(--bar-h) + var(--tool-h))}
                    .stack{display:grid}
                    .stack>.variant{grid-area:1/1;min-width:0;visibility:hidden}
                    .stack>.variant.current{visibility:visible}
                    html:not(.js) .stack{display:block}
                    html:not(.js) .stack>.variant{visibility:visible}
                    html:not(.js) .stack>.variant:not(.current){display:none}
                    .page-section>h2{font-size:var(--fs-xl);line-height:var(--lh-2);margin:var(--sp-2) 0 var(--sp-3)}
                    .meta{color:var(--faint);margin:2px 0 0;height:22px;line-height:22px;white-space:nowrap;overflow:hidden;
                    text-overflow:ellipsis;font-size:var(--fs-s)}
                    .stale{background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:var(--r-pill);color:var(--fg);padding:0 var(--sp-2);
                    margin-right:var(--sp-2)}
                    .banner{padding:10px 14px;margin:0 0 12px;border-radius:var(--r-l)}
                    .banner p{margin:2px 0}
                    .banner.warning{background:var(--warn-bg);border-left:5px solid var(--warn-line);font-weight:600}
                    .banner.info{background:var(--info-bg)}
                    code{font:var(--fs-s) var(--font-mono);background:var(--panel);padding:2px 5px;border-radius:4px}
                    .summary dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:var(--sp-2);margin:0}
                    .summary dl>div{position:relative;min-width:0;padding:var(--sp-2) 12px;background:var(--panel);
                    border:1px solid var(--line);border-radius:var(--r-l)}
                    .summary dt{color:var(--muted);font-size:var(--fs-s);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
                    .summary dd{margin:0;font-size:var(--fs-xl);font-weight:600;line-height:var(--lh-3);font-variant-numeric:tabular-nums}
                    .summary dl>div.na dd{color:var(--faint);font-weight:400}
                    .summary dd small{display:block;font-size:var(--fs-s);font-weight:400;color:var(--muted);white-space:nowrap;
                    overflow:hidden;text-overflow:ellipsis}
                    .hint{display:inline-block;font-size:var(--fs-s);font-weight:400;vertical-align:2px;margin-left:2px}
                    .status .hint{position:relative}
                    .hint>summary{list-style:none;display:inline-block;color:var(--muted);padding:0 3px;border-radius:var(--r)}
                    .hint>summary::-webkit-details-marker{display:none}
                    .hint>summary:hover,.hint[open]>summary{color:var(--fg);background:var(--line)}
                    .hint>p{position:absolute;z-index:var(--z-hint);left:0;top:100%;margin:var(--sp-1) 0 0;width:min(var(--w-hint),80vw);
                    padding:var(--sp-2) 10px;background:var(--panel);border:1px solid var(--line);border-radius:var(--r-l);
                    box-shadow:var(--shadow);white-space:pre-line;color:var(--fg);font-size:var(--fs-s);line-height:var(--lh-4)}
                    .summary dl>div:nth-last-child(-n+3):not(:nth-child(-n+2)) .hint>p{left:auto;right:0}
                    .chip{display:inline-flex;align-items:center;gap:6px;margin-top:var(--sp-2);padding:1px 10px;font-size:var(--fs-s);
                    color:var(--muted);background:var(--panel);border:1px solid var(--line);border-radius:var(--r-pill);text-decoration:none}
                    a.chip:hover{border-color:var(--muted)}
                    .chip.attention{color:var(--fg);background:var(--warn-bg);border-color:var(--warn-line)}
                    .card-mark{color:var(--warn-line);margin-right:var(--sp-1)}
                    .notices{margin:10px 0 0;padding:var(--sp-2) var(--sp-3) var(--sp-2) var(--sp-3);list-style-position:outside;max-width:900px;font-size:var(--fs-s);color:var(--muted);
                    background:var(--panel);border:1px solid var(--line);border-radius:var(--r-l)}
                    .notices li{margin:2px 0}
                    .coverage{margin-top:0}.coverage h3{font-size:var(--fs-l);font-weight:600;margin:0 0 var(--sp-2)}
                    svg.bar{width:100%;height:14px;display:block;border-radius:4px}
                    .legend{list-style:none;padding:0;margin:5px 0 0;display:flex;flex-wrap:wrap;gap:var(--sp-1) 18px}
                    .legend-amount{color:var(--muted)}
                    .swatch{display:inline-block;width:11px;height:11px;border-radius:2px;margin-right:5px;vertical-align:-1px}
                    .cov-companies{fill:var(--cov-companies);background:var(--cov-companies)}
                    .cov-ungrouped-equity{fill:var(--cov-ungrouped);background:var(--cov-ungrouped)}
                    .cov-cash-or-other{fill:var(--cov-cash);background:var(--cov-cash)}
                    .cov-unverified{fill:var(--cov-unverified);background:var(--cov-unverified)}
                    .cov-unresolved{fill:var(--cov-unresolved);background:var(--cov-unresolved)}
                    .swatch.direct{background:var(--c-direct)}.swatch.indirect{background:var(--c-indirect)}
                    main.panes{border-top:1px solid var(--line);margin-top:12px;padding-top:12px;display:grid;
                    grid-template-columns:minmax(0,1fr);gap:var(--sp-3) 24px;align-items:start}
                    .chart-pane,.table-pane{min-width:0}
                    .table-pane{container-type:inline-size}
                    @media (min-width:1100px){main.panes{grid-template-columns:minmax(0,5fr) minmax(0,6fr)}
                    .js .chart-pane{position:sticky;top:calc(var(--stick) + 12px);
                    max-height:calc(100vh - var(--stick) - 20px);overflow:auto}}
                    .tabs{display:flex;gap:var(--sp-4);border-bottom:1px solid var(--line);margin-bottom:var(--sp-2)}
                    figure.chart{margin:0 0 var(--sp-3)}
                    .js figure.chart{margin:0}
                    @media (min-height:960px) and (min-width:1100px){.js .chart-pane .tabs{display:none}
                    .js .chart-pane[data-tab] figure.chart:is([data-chart=treemap],[data-chart=bars]){display:block}
                    .js .chart-pane figure.chart[data-chart=bars]{margin-top:var(--sp-3)}
                    .js .chart-pane figure.chart[data-chart=treemap] .chart-caption{display:inline}}
                    .js .chart-pane[data-tab=treemap] .chart:not([data-chart=treemap]),
                    .js .chart-pane[data-tab=bars] .chart:not([data-chart=bars]),
                    .js .chart-pane[data-tab=overlap] .chart:not([data-chart=overlap]){display:none}
                    .chart-head{display:flex;align-items:center;gap:var(--sp-2);height:24px;font-size:var(--fs-s);overflow:hidden;white-space:nowrap}
                    .chart-caption{font-weight:600;font-size:var(--fs-l)}
                    .js .chart-caption{display:none}
                    .js .chart-head.overview .chart-caption,.js .chart[data-chart=bars] .chart-caption,
                    .js .chart[data-chart=overlap] .chart-caption{display:inline}
                                        .crumbs{overflow:hidden;text-overflow:ellipsis}
                    .crumb{font:inherit;background:none;border:0;padding:0;color:var(--accent);text-decoration:underline;cursor:pointer}
                    .crumb-current{font-weight:600}
                    .chart-box{aspect-ratio:640/380;width:100%;overflow:auto}
                    .chart-box svg{width:100%;height:100%;display:block}
                    .chart-box .empty{padding:24px 0}
                    .chart-legend{margin:6px 0 0;height:20px;overflow:hidden;font-size:var(--fs-s);color:var(--fg);display:flex;
                    align-items:center;gap:6px;white-space:nowrap}
                    .chart-note{margin:2px 0 0;height:18px;overflow:hidden;font-size:var(--fs-s);color:var(--faint);white-space:nowrap;
                    text-overflow:ellipsis}
                    .coverage .chart-note{height:auto;white-space:normal}
                    .legend-caption{color:var(--muted)}.gradient{display:inline-block;width:120px;height:11px;border-radius:2px}
                    .chart-legend .gradient{background:linear-gradient(to right,var(--c-direct),var(--c-indirect))}
                    .tm-bg,.tm-group{fill:var(--tm-bg)}.tm-group{stroke:var(--bg);stroke-width:1.5}
                    .tm-tile{fill:color-mix(in srgb,var(--c-direct) var(--d),var(--c-indirect));stroke:var(--bg);stroke-width:1;vector-effect:non-scaling-stroke}
                    .tm-tile.tm-other{fill:var(--tm-other)}
                    .tm-merged[role=button]{cursor:zoom-in}.tm-merged:focus{outline:none}
                    .tm-merged[role=button]:focus rect.tm-other,.tm-merged[role=button]:hover rect.tm-other{stroke:var(--fg);stroke-width:2}
                    .tm-merged-label{font-weight:600}
                    .tm-overlay{fill:transparent;stroke:none;cursor:zoom-in;vector-effect:non-scaling-stroke}
                    a.tm-zoom:focus{outline:none}
                    a.tm-zoom:hover .tm-overlay,a.tm-zoom:focus .tm-overlay,.tm-overlay.selected{stroke:var(--fg);stroke-width:2.5}
                    a:hover .tm-tile,a:focus .tm-tile,.tm-tile.selected{stroke:var(--fg);stroke-width:2}
                    .tm-label,.tm-share,.tm-group-label{font-size:11px;fill:var(--tm-label);pointer-events:none;paint-order:stroke;stroke:var(--tm-halo);stroke-width:2px}
                    .tm-group-label{font-weight:600}.tm-share{opacity:.85}
                    .bar-label,.bar-value,.mx-label{font-size:11px;fill:var(--fg)}.bar-value{fill:var(--muted)}
                    .bar-direct{fill:var(--c-direct)}.bar-indirect{fill:var(--c-indirect)}
                    a:hover .bar-label{text-decoration:underline}
                    .bars a .selected{stroke:var(--fg);stroke-width:1.5}
                    .mx-cell{fill:color-mix(in srgb,var(--mx-1) calc(var(--shade)*85%),var(--mx-0))}
                    .mx-text,.mx-detail{font-size:12px;text-anchor:middle;fill:var(--fg);paint-order:stroke;stroke:var(--bg);stroke-width:2px}
                    .mx-detail{font-size:10px}
                    .mx-text.on,.mx-detail.on{fill:var(--mx-on);stroke:none}
                    table{border-collapse:collapse;width:100%;margin:0 0 var(--sp-3);table-layout:fixed}
                    th,td{padding:var(--sp-1) var(--sp-2);border-bottom:1px solid var(--line);vertical-align:top;text-align:left;
                    overflow-wrap:anywhere}
                    th{font-size:var(--fs-s);color:var(--muted);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
                    table.perf th{white-space:normal;overflow:visible;overflow-wrap:normal;vertical-align:bottom}
                    table.breakdown thead th{position:sticky;top:var(--stick);background:var(--bg);z-index:var(--z-head)}
                    th[data-sort]{cursor:pointer}th[data-sort]:hover{color:var(--fg)}
                    th[data-dir=asc]::after{content:" \\25B4"}th[data-dir=desc]::after{content:" \\25BE"}
                    .num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
                    th.rank{width:calc(4ch + 16px)}th.num{width:calc(12ch + 16px)}th.num.share{width:calc(7ch + 16px)}
                    td.rank{color:var(--muted);white-space:nowrap;overflow-wrap:normal;font-variant-numeric:tabular-nums}
                    table.breakdown tr.top,table.breakdown tr.child{scroll-margin-top:calc(var(--stick) + 34px);scroll-margin-bottom:110px}
                    tr:target,tr.selected{background:var(--target)}
                    tbody.fixed td{color:var(--muted)}
                    details>summary{cursor:pointer}
                    tr.detail{display:none}tr.detail td{border-bottom:1px solid var(--line);padding-top:0}
                    tr:has(details[open])+tr.detail,tr.open+tr.detail{display:table-row}
                    tr:has(details[open])>td,tr.open>td{border-bottom-color:transparent}
                    @supports not selector(:has(*)){html:not(.js) tr.detail{display:table-row}}
                    .contrib{margin:0 0 var(--sp-1) 18px;padding:0;font-size:var(--fs-s);color:var(--muted)}
                    .contrib.sums{list-style:none;margin:0 0 var(--sp-1);padding:0;font-size:var(--fs-s)}
                    .contrib.sums li{display:grid;font-weight:600;grid-template-columns:1fr calc(12ch + 16px) calc(12ch + 16px) calc(12ch + 16px) calc(7ch + 16px)}
                    .contrib.sums li>span{font-weight:400}.contrib.sums li>.num{padding-right:var(--sp-2)}.contrib.sums li>span:first-child{padding-left:var(--sp-3)}
                    tr.detail td:has(>.contrib.sums){padding-right:0}
                    .contrib li.direct::marker{color:var(--c-direct)}.detail p.detail,p.detail{font-size:var(--fs-s);color:var(--muted);margin:0 0 2px}
                    .toggle{font:inherit;background:none;border:0;padding:0;color:inherit;cursor:pointer;text-align:left}
                    td>details>summary,.status details:not(.hint)>summary,.sigs>details>summary{list-style:none}
                    td>details>summary::-webkit-details-marker,.status details:not(.hint)>summary::-webkit-details-marker,
                    .sigs>details>summary::-webkit-details-marker{display:none}
                    td>details>summary,.toggle,.status details:not(.hint)>summary{position:relative;padding-left:var(--sp-3)}
                    td:first-child>details>summary,#quality>.status>details:not(.hint)>summary{position:static;padding-left:0}
                    td:first-child>details,#quality>.status>details:not(.hint){position:relative}
                    table.perf td.name:has(>details),table.funds tr.top>td:first-child{overflow:visible}
                    td>details>summary::before,.toggle::before,.status details:not(.hint)>summary::before,.sigs>details>summary::after{
                    content:"";box-sizing:border-box;width:7px;height:7px;border:solid var(--muted);border-width:0 1.5px 1.5px 0;
                    transition:transform var(--dur-1) var(--ease)}
                    td>details>summary::before,.toggle::before,.status details:not(.hint)>summary::before{position:absolute;left:2px;
                    top:calc(.7em - 4px);transform:rotate(-45deg)}
                    td>details[open]>summary::before,.toggle[aria-expanded=true]::before,
                    .status details:not(.hint)[open]>summary::before{transform:rotate(45deg)}
                    @media (prefers-reduced-motion:reduce){td>details>summary::before,.toggle::before,
                    .status details:not(.hint)>summary::before,.sigs>details>summary::after{transition:none}}
                    td:first-child>details>summary::before,#quality>.status>details:not(.hint)>summary::before{left:-14px}
                    /* a scroll container clips its overflow, so in a card it reaches into the gutter to keep the chevrons */
                    .perf-block .perf-scroll{margin-left:calc(-1 * var(--sp-3));padding-left:var(--sp-3)}
                    tr:has(>td:first-child>details>summary):hover>td:first-child{box-shadow:calc(-1 * var(--sp-3)) 0 0 var(--hover)}
                    tr:has(>td>details>summary):hover>td,tr:has(>td>.toggle):hover>td,.status details:not(.hint)>summary:hover,
                    .sigs>details>summary:hover{background-color:var(--hover)}
                    .show-more{margin-left:var(--sp-2)}
                    tr.child td:nth-child(2){padding-left:26px}
                    table.searching tbody:not(.result){display:none}
                    tbody.result.info td{color:var(--muted)}
                    .view-notice{color:var(--muted);margin:0 0 var(--sp-2)}.empty{color:var(--muted)}
                    .status{margin-top:var(--sp-3)}
                    .table-unit{margin:0 0 var(--sp-1);font-size:var(--fs-s);color:var(--faint);height:18px}
                    .funds-overlap{max-width:720px}.funds-overlap .chart-box{aspect-ratio:auto}.funds-overlap .chart-box svg{height:auto}
                    .status summary{font-weight:600;padding:var(--sp-1) 0}.status #data-status>summary.warning{color:var(--warn-line)}
                    .status table summary{font-weight:400}
                    .status-line,.status-explanation{color:var(--faint);font-size:var(--fs-s);margin:6px 0}
                    .status-explanation{white-space:pre-line}
                    .status-warning{background:var(--warn-bg);padding:6px 10px;border-radius:var(--r);margin:6px 0}
                    table.funds th.num{width:10em}table.funds th.retrieved{width:13em}
                    /* Fund and Status share what the fixed columns (about 54em with the count chip column) leave, at least
                       12em each */
                    table.funds{min-width:78em}
                    table.funds tr.top>td:first-child,table.funds td:first-child summary{white-space:nowrap;overflow:hidden;
                    text-overflow:ellipsis}
                    table.funds tr.top>td:nth-child(7){white-space:nowrap}table.securities th.state{width:60%}
                    .health-ok{color:var(--cov-companies)}.health-warning{color:var(--warn-line)}.health-error{color:var(--cov-unresolved)}
                    .tabs button:disabled{opacity:.45;cursor:not-allowed}.tabs button:disabled:hover{color:var(--muted)}
                    .perf-period{font-size:var(--fs-m);margin:var(--sp-3) 0 var(--sp-2)}.perf-range{margin-left:var(--sp-2);font-size:var(--fs-s);font-weight:400;color:var(--faint)}
                    .perf-summary{margin:0}
                    ul.signals a{color:var(--fg);text-decoration:none}
                    .summary dt a{color:inherit;text-decoration:none}
                    ul.signals a:hover,.summary dt a:hover{text-decoration:underline}
                    .perf-block>h3{display:flex;align-items:baseline;gap:var(--sp-2);font-size:var(--fs-l);margin:0 0 var(--sp-1)}.perf-block .hint{position:relative}
                    .perf-block,#funds>.perf-scroll,figure.funds-overlap,#quality>.coverage,#quality>.status,.lead{margin:var(--sp-3) 0 0;padding:var(--sp-3);background:var(--panel);border:1px solid var(--line);border-radius:var(--r-l)}
                    .perf-block table.perf,.perf-block .table-unit{margin-bottom:0}
                    /* one alignment line per card (guide "One alignment line per card"): the outer cells of a table in a card
                       have no outer padding, so text starts on the card's content edge and figures end on the other */
                    .perf-block table th:first-child,.perf-block table td:first-child,#funds>.perf-scroll table th:first-child,
                    #funds>.perf-scroll table td:first-child,.table-pane table th:first-child,.table-pane table td:first-child{padding-left:0}
                    .perf-block table th:last-child,.perf-block table td:last-child,#funds>.perf-scroll table th:last-child,
                    #funds>.perf-scroll table td:last-child,.table-pane table th:last-child,.table-pane table td:last-child{padding-right:0}
                    a.to-view{margin-left:auto;font-size:var(--fs-s);font-weight:400;color:var(--accent);text-decoration:none;white-space:nowrap}
                    a.to-view::after{content:" \\203A"}a.to-view:hover{text-decoration:underline}
                    /* the period is chosen in the Performance view, so the Overview keeps only the shown period in the layout */
                    #overview-periods>.variant:not(.current){display:none}
                    .lead{margin-top:0}.verdict{margin:0;font-size:var(--fs-xl);font-weight:600;line-height:var(--lh-2)}.verdict .hint{position:relative}
                    /* the state of the result leads the eye: only the lead card carries a state background (guide "State colours") */
                    .lead.pos,.lead.neg{padding:var(--sp-3) calc(var(--sp-3) + var(--sp-2))}
                    .lead.pos{background:var(--good-bg);border-color:var(--good-line)}.lead.neg{background:var(--bad-bg);border-color:var(--bad-line)}
                    .lead.pos{--fg:var(--good-fg);--muted:var(--good-muted);color:var(--fg)}.lead.neg{--fg:var(--bad-fg);--muted:var(--bad-muted);color:var(--fg)}
                    /* faint falls below 4.5:1 on the state tints, so the card uses the muted level instead (change lead-card-look, D3) */
                    .lead.pos .vs.alt,.lead.neg .vs.alt,.lead.pos .table-unit,.lead.neg .table-unit{color:var(--muted)}
                    .lead.pos .lead-compare th,.lead.pos .lead-compare td,.lead.pos .lead-sources{border-color:var(--good-line)}
                    .lead.neg .lead-compare th,.lead.neg .lead-compare td,.lead.neg .lead-sources{border-color:var(--bad-line)}
                    .lead.pos .verdict,.lead .good{color:var(--good)}.lead.neg .verdict,.lead .bad{color:var(--bad)}
                    .lead .bench{color:var(--fg)}.lead .even{color:var(--fg)}
                    /* the lead card in four parts (change lead-card-layout, D1): the table and the lists keep the card's
                       alignment line, figures end on the right content edge */
                    .lead-compare,.lead-why,.lead-sources,.lead .table-unit{max-width:760px}
                    .lead-compare{width:100%;margin:var(--sp-3) 0 0;border-collapse:collapse;font-variant-numeric:tabular-nums}
                    .lead-compare th,.lead-compare td{padding:var(--sp-2) 0 var(--sp-2) var(--sp-4);text-align:right;white-space:nowrap;font-weight:400;border-top:1px solid var(--line);border-bottom:0}
                    .lead-compare tbody th{color:var(--fg);font-size:var(--fs-m)}
                    .lead-compare th:first-child{padding-left:0;text-align:left;white-space:normal}
                    .lead-compare thead th{border-top:0;padding-top:0;color:var(--muted);font-size:var(--fs-m);white-space:normal;overflow:visible;overflow-wrap:normal;word-break:normal}
                    /* fixed columns sized by the width tokens, money and points in columns of their own, so the Difference
                       column fits its figures and they align across the rows; fixed, so a period switch moves no column */
                    .lead-compare col.pct{width:var(--w-pct)}.lead-compare col.amt{width:var(--w-amt)}.lead-compare col.pp{width:var(--w-pp)}
                    /* the headline row is bold, the second row stays regular in the label level (change lead-card-look, D5) */
                    .lead-compare tbody tr:not(.alt)>*{font-weight:600}.lead-compare .rate{font-weight:400}
                    .lead-compare tr.alt th,.lead-compare tr.alt td{color:var(--muted)}.lead-compare .rate{color:var(--muted);font-size:var(--fs-s)}
                    .lead-why{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:var(--sp-2) var(--sp-4);margin-top:var(--sp-3)}
                    .lead-why ul{margin:0;padding:0;list-style:none}
                    .lead-why li{display:flex;justify-content:space-between;gap:var(--sp-3);padding:var(--sp-1) 0}
                    .lead-why li>span:last-child{white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:600}
                    .lead-h{margin:0 0 var(--sp-1);color:var(--muted);font-size:var(--fs-m)}.lead .table-unit{margin:var(--sp-1) 0 0}
                    .lead-sources{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:2px var(--sp-3);margin:var(--sp-3) 0 0;
                    padding-top:var(--sp-2);border-top:1px solid var(--line);font-size:var(--fs-s)}
                    /* the growth chart next to the table on wide screens, below it on narrow ones (lead-chart-and-gold, D4) */
                    .lead-body.with-chart{display:grid;grid-template-columns:minmax(0,760px) minmax(280px,1fr);gap:var(--sp-4);align-items:start}
                    @media (max-width:1100px){.lead-body.with-chart{grid-template-columns:minmax(0,1fr)}}
                    .growth{margin:var(--sp-3) 0 0;min-width:0}.growth figcaption{display:flex;align-items:baseline;gap:var(--sp-1);color:var(--muted);font-size:var(--fs-m)}
                    .growth .hint{position:relative}
                    .growth-legend{display:flex;flex-wrap:wrap;gap:var(--sp-1) var(--sp-3);margin:var(--sp-1) 0 var(--sp-2);padding:0;list-style:none;font-size:var(--fs-s);color:var(--muted)}
                    .growth-legend li::before,.growth-end::before{content:"";display:inline-block;width:16px;margin-right:6px;vertical-align:middle}
                    .growth-end::before{width:10px;margin-right:var(--sp-1)}
                    .growth .port::before{border-top:3px solid var(--c-port)}.growth .bench::before{border-top:2px dashed var(--c-bench)}.growth .gold::before{border-top:3px dotted var(--c-gold)}
                    .growth-plot{position:relative;height:200px;padding-right:9ch}
                    .growth-plot svg{display:block;width:100%;height:100%;overflow:visible}
                    .growth-plot line.base{stroke:var(--muted);stroke-width:1;stroke-dasharray:2 4}
                    .growth-plot polyline{fill:none;stroke-linejoin:round;stroke-linecap:round}
                    .growth-plot polyline.port{stroke:var(--c-port);stroke-width:2.5}.growth-plot polyline.bench{stroke:var(--c-bench);stroke-width:1.75;stroke-dasharray:7 5}
                    .growth-plot polyline.gold{stroke:var(--c-gold);stroke-width:2.5;stroke-dasharray:0.5 5}
                    .growth-end{position:absolute;right:0;transform:translateY(-50%);font-size:var(--fs-s);font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--fg)}
                    .growth-axis{display:flex;justify-content:space-between;padding-right:9ch;margin-top:var(--sp-1);font-size:var(--fs-s);color:var(--muted)}
                    .growth-values{margin-top:var(--sp-2);font-size:var(--fs-s)}.growth-values>summary{color:var(--muted);cursor:pointer}
                    .growth-values table{margin:var(--sp-1) 0 0}.growth-values th,.growth-values td{text-align:right;padding:2px 0 2px var(--sp-2)}
                    .growth-values th:first-child,.growth-values td:first-child{text-align:left;padding-left:0}
                    .lead-gold{display:flex;align-items:baseline;gap:var(--sp-1);margin:var(--sp-2) 0 0;font-size:var(--fs-m)}.lead-gold .hint{position:relative}.lead-cov{color:var(--muted);font-size:var(--fs-s)}
                    /* a number whose sign means good or bad has the colour of its sign; the sign stays in the text (guide "Meaning
                       markers") */
                    .up{color:var(--good)}.down{color:var(--bad)}
                    .lead-sources>div{display:contents}.lead-sources dt{color:var(--muted)}.lead-sources dd{margin:0;color:var(--fg)}
                    @media (max-width:640px){.lead-compare,.lead-compare thead,.lead-compare tbody{display:block}.lead-compare colgroup{display:none}.lead-compare tr{display:grid;grid-template-columns:minmax(min-content,1fr) minmax(min-content,1fr) auto;column-gap:var(--sp-3);row-gap:2px;padding:var(--sp-2) 0;border-top:1px solid var(--line)}.lead.pos .lead-compare tr{border-color:var(--good-line)}.lead.neg .lead-compare tr{border-color:var(--bad-line)}.lead-compare thead tr{border-top:0;padding-top:0}.lead-compare thead th:first-child{display:none}.lead-compare th,.lead-compare td{padding:0;border:0}.lead-compare thead th{font-size:var(--fs-s)}.lead-compare tbody th{grid-column:1/-1;margin-bottom:2px}.lead-compare td.pp{grid-column:3}
                    .lead-sources{grid-template-columns:minmax(0,1fr)}.lead-sources dd+dt,.lead-sources>div+div dt{margin-top:var(--sp-1)}}
                    .lead .vs{margin:var(--sp-1) 0 0;color:var(--muted)}.lead .vs.alt{font-size:var(--fs-s);color:var(--faint)}
                    /* the scale of the usual swings under the verdict: bands and marker from existing tokens (change add-excess-levels) */
                    .scale{max-width:760px;margin:var(--sp-2) 0 0}.scale svg{display:block;width:100%;height:40px;overflow:visible}
                    .scale rect.outer{fill:var(--line)}.scale rect.inner{fill:var(--muted);fill-opacity:.35}
                    .scale line.axis{stroke:var(--muted);stroke-width:1}.scale line.mid{stroke:var(--fg);stroke-width:1}
                    .scale line.marker{stroke:var(--fg);stroke-width:4;stroke-linecap:round}
                    .scale figcaption{display:grid;gap:2px;margin-top:var(--sp-1);font-size:var(--fs-s);color:var(--muted)}
                    .scale-labels{display:flex;justify-content:space-between}
                    #overview-periods .perf-summary{margin-top:var(--sp-3)}
                    .ov-pair{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--sp-3);margin-top:var(--sp-3);align-items:stretch}
                    .ov-pair>.perf-block,.ov-pair>.chip{margin-top:0}
                    @media (min-width:1280px){.ov-pair{grid-template-columns:repeat(2,minmax(0,1fr))}}
                    .periods .legend{margin:0 0 var(--sp-2)}
                    .periods .pr{display:grid;grid-template-columns:8em minmax(0,1fr) 19ch;gap:var(--sp-2);align-items:center;
                    min-height:31px;border-bottom:1px solid var(--line)}
                    .periods .pb{display:block;height:22px}
                    .periods .pv{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
                    .periods .pr.cur .pl,.periods .pr.cur .pv{font-weight:600}
                    .periods .pr.off{color:var(--muted)}.periods .pr.off .pv{grid-column:2/4}
                    .perf-scroll{overflow-x:auto}
                    table.perf{table-layout:fixed;margin:0 0 var(--sp-2)}
                    table.perf:has(>tbody>tr:nth-child(6 of :not(.detail,.group,.total))) tbody>tr:nth-child(even of :not(.detail,.group,.total))>td,table.perf:has(>tbody>tr:nth-child(6 of :not(.detail,.group,.total))) tbody>tr:nth-child(even of :not(.detail,.group,.total))+tr.detail>td{background-color:var(--row-alt)}
                    th.chips{width:var(--w-chips)}
                    table.perf th.rank{width:var(--w-rank)}table.perf th.cnt{width:var(--w-cnt)}
                    table.perf th.amt{width:var(--w-amt)}table.perf th.amtm{width:var(--w-amtm)}
                    table.perf th.pct{width:var(--w-pct)}table.perf th.pp{width:var(--w-pp)}
                    table.perf th.date{width:var(--w-date)}
                    table.perf td{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;overflow-wrap:normal}
                    td.chips{white-space:nowrap;overflow:hidden}
                    table.perf td.name .mark,table.perf td.name .chip.count{float:right;margin:0 0 0 6px}
                    table.perf td.name>details>summary{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
                    table.perf td.dtext{white-space:pre-line;padding:0 0 var(--sp-2);font-size:var(--fs-s);color:var(--muted)}
                    table.perf tbody.sold td{color:var(--muted)}
                    table.perf tbody.sold tr.group td{padding-top:var(--sp-3);font-size:var(--fs-s);font-weight:600;color:var(--fg)}
                    table.perf th[data-sort]:focus-visible{outline-offset:-2px}
                    table.perf tr.sub td,table.perf tr.total td{font-weight:600;color:var(--fg)}
                    table.perf tr.over td:nth-child(2),table.perf tr.over td:nth-child(2) .mark{color:var(--bad)}
                    table.perf tr.nolimit td:last-child{color:var(--muted)}
                    table.perf tr.split td{border-top:2px solid var(--line)}
                    .mark{display:inline-block;margin-left:6px;padding:0 6px;font-size:var(--fs-s);font-weight:400;color:var(--muted);
                    background:var(--panel);border:1px solid var(--line);border-radius:var(--r-pill);white-space:nowrap}
                    td .chip{display:inline-block;margin:0 var(--sp-1) 0 0;padding:0 6px;white-space:nowrap;vertical-align:top}
                    td.bar{background-image:linear-gradient(to right,transparent var(--a),var(--bc) var(--a) var(--b),transparent var(--b)),
                    linear-gradient(to right,transparent calc(var(--z,-9px) - .5px),var(--muted) calc(var(--z,-9px) - .5px)
                    calc(var(--z,-9px) + .5px),transparent calc(var(--z,-9px) + .5px));background-repeat:no-repeat;
                    background-origin:padding-box;background-size:100% 3px,100% 7px;background-position:0 calc(100% - 1px),0 100%;
                    padding-bottom:6px}
                    td.bara.bar{background-size:calc(100% - 13ch - 16px) 10px,calc(100% - 13ch - 16px) 18px;
                    background-position:8px 50%,8px 50%;padding-bottom:var(--sp-1)}
                    table.perf th.bara{width:auto}
                    .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:var(--sp-2);margin:0}
                    a.tile{display:block;min-width:0;padding:var(--sp-2) 12px;color:var(--fg);text-decoration:none;background:var(--panel);
                    border:1px solid var(--line);border-radius:var(--r-l)}
                    a.tile:hover{border-color:var(--muted)}
                    .tile .l{display:block;color:var(--muted);font-size:var(--fs-s);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
                    .tile .f{display:block;font-size:var(--fs-xl);font-weight:600;line-height:var(--lh-3);font-variant-numeric:tabular-nums}
                    .tile .k{display:flex;align-items:baseline;gap:6px;font-size:var(--fs-s);line-height:20px;color:var(--muted);
                    white-space:nowrap}
                    .tile .k::before{content:"";order:1;flex:1;min-width:12px;border-bottom:1px dotted var(--line);
                    transform:translateY(-3px)}
                    .tile .k::after{content:attr(data-n);order:2;color:var(--fg);font-variant-numeric:tabular-nums}
                    .tile .k.off::after,.tile .k[data-n="0"]::after{color:var(--muted)}
                    .tile.muted .f{color:var(--muted)}
                    .review-group{margin:var(--sp-3) 0 0;padding:var(--sp-2) var(--sp-3) var(--sp-1);background:var(--panel);border:1px solid var(--line);
                    border-radius:var(--r-l);scroll-margin-top:calc(var(--bar-h) + 8px)}
                    .review-group>h3{font-size:var(--fs-l);margin:var(--sp-1) 0}
                    /* a heading sits closer to its own content than to the rows before it (guide "Space above headings") */
                    .review-kind{margin:var(--sp-4) 0 0}.legend+.review-kind,h3+.review-kind{margin-top:var(--sp-3)}.review-kind>h4{font-size:var(--fs-m);margin:0 0 2px}.review-kind .hint{position:relative}
                    .legend{display:flex;flex-wrap:wrap;gap:var(--sp-1) var(--sp-3);margin:0 0 var(--sp-1);font-size:var(--fs-s);color:var(--muted)}
                    .legend>span::before{content:"";display:inline-block;width:14px;height:6px;margin-right:6px;vertical-align:1px;
                    background:var(--lc)}
                    .legend>.dot::before{width:8px;height:8px;border-radius:50%}
                    .legend>.dash::before{width:0;height:10px;border-left:1.5px dashed var(--fg);background:none;vertical-align:-1px}
                    .empty-kinds{margin:var(--sp-2) 0 var(--sp-1);padding:6px 0 0;border-top:1px solid var(--line);font-size:var(--fs-s);color:var(--muted)}
                    .sigs{--gut:56px;margin:0;overflow-x:auto}
                    .axis,.sigs>details>summary{display:grid;grid-template-columns:minmax(14em,26em) var(--w-pct) minmax(300px,1fr) 16px;gap:12px}
                    .axis{min-width:600px;height:20px;padding:0;font-size:var(--fs-s);color:var(--faint)}
                    .axis>b{grid-column:3;position:relative;font-weight:400}
                    .axis>b>span{position:absolute;top:4px;white-space:nowrap;transform:translateX(-50%);
                    left:calc(var(--gut) + (100% - var(--gut)) * var(--x))}
                    .axis>b>span::before{content:"";position:absolute;left:50%;top:-4px;height:4px;border-left:1px solid var(--muted)}
                    .axis>b>span.lo{transform:none}.axis>b>span.lo::before{left:0}
                    .axis>b>span.hi{transform:translateX(-100%)}.axis>b>span.hi::before{left:auto;right:0}
                    .sigs>details{min-width:600px;border-top:1px solid var(--line);scroll-margin-top:calc(var(--bar-h) + 8px);
                    font-size:var(--fs-s);color:var(--muted);white-space:pre-line}
                    .sigs>details>summary{align-items:baseline;padding:6px 0;font-size:var(--fs-m);line-height:18px;font-weight:600;
                    color:var(--fg);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
                    .sigs .sc,.sigs>details>summary::after{align-self:center}
                    .sigs>details>summary::after{justify-self:center;transform:rotate(45deg)}
                    .sigs>details[open]>summary::after{transform:rotate(225deg)}
                    .sigs>details[open]{padding:0 0 var(--sp-2)}
                    .sigs>details:target,.sigs>details.selected{background:var(--target)}
                    .sigs .n{font-weight:400;text-align:left;overflow:hidden;text-overflow:ellipsis;line-height:18px}
                    .sigs .n[data-sub]::after{content:attr(data-sub);display:block;font-size:var(--fs-s);color:var(--muted);
                    overflow:hidden;text-overflow:ellipsis}
                    .sigs .sc{position:relative;display:block;height:33px;padding-left:var(--gut);box-sizing:border-box;
                    background-origin:content-box;background-clip:content-box}
                    .sigs .sc[data-tracks]::before{content:attr(data-tracks);position:absolute;left:0;top:0;width:calc(var(--gut) - 8px);
                    white-space:pre;font-size:var(--fs-s);font-weight:400;line-height:11px;color:var(--muted);text-align:left}
                    .sigs>p.group{margin:0;padding:10px 0 2px;font-weight:600;border-top:1px solid var(--line)}
                    .chip .cov{display:inline-block;width:80px;height:8px;border-radius:2px;flex:none}
                    ul.signals{margin:0 0 var(--sp-2);padding:0;list-style:none}
                    /* a signal row like a driver row of the lead card: name regular in --fg, its kind as a label (lead-card-look, D6) */
                    ul.signals li{display:flex;justify-content:space-between;align-items:baseline;gap:var(--sp-3);padding:var(--sp-1) 0}
                    ul.signals li>a{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
                    ul.signals li>small{flex:none;color:var(--muted);font-size:var(--fs-s)}
                    li.signal{margin:0 0 var(--sp-1);padding:2px var(--sp-1);scroll-margin-top:calc(var(--bar-h) + 8px);border-radius:var(--r)}
                    li.signal small{display:block;color:var(--muted);font-size:var(--fs-s)}
                    li.signal:target,li.signal.selected{background:var(--target)}
                    /* the page guide (change add-page-guide): the Guide button and menu in the top bar, the welcome card,
                       the spotlight ring with the scrim around it, the popover of a tour step or concept, marked terms and
                       the "How to read" note of each view; the concepts list is read in place only without scripts */
                    .guide{position:relative;flex:none;order:2;margin-left:auto}
                    .guide-btn{display:inline-flex;align-items:center;gap:var(--sp-1);height:var(--ctl-h);padding:0 var(--sp-2);font:inherit;
                    color:var(--muted);background:none;border:1px solid var(--line);border-radius:var(--r-pill);cursor:pointer}
                    .guide-btn:hover,.guide-btn[aria-expanded=true]{color:var(--fg);border-color:var(--muted)}
                    /* the link to the new page beside this one (change switch-to-new-page, D4) */
                    .newpage{flex:none;order:3;display:inline-flex;align-items:center;height:var(--ctl-h);padding:0 var(--sp-2);
                    color:var(--fg);text-decoration:none;border:1px solid var(--line);border-radius:var(--r-pill);white-space:nowrap}
                    .newpage:hover{border-color:var(--muted)}
                    .guide-menu{position:absolute;right:0;top:calc(100% + var(--sp-1));z-index:var(--z-guide);display:flex;flex-direction:column;
                    min-width:14em;padding:var(--sp-1);background:var(--panel);border:1px solid var(--line);border-radius:var(--r-l);box-shadow:var(--shadow)}
                    .guide-menu button,.guide-list button{min-height:var(--ctl-h);padding:0 var(--sp-2);font:inherit;text-align:left;color:var(--fg);
                    background:none;border:0;border-radius:var(--r);cursor:pointer;white-space:nowrap}
                    .guide-menu button:hover,.guide-menu button:focus-visible,.guide-list button:hover,.guide-list button:focus-visible{background-color:var(--hover)}
                    .guide-welcome{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--sp-3);
                    margin:0 0 var(--sp-3);padding:var(--sp-3);background:var(--info-bg);border:1px solid var(--line);border-radius:var(--r-l)}
                    .guide-welcome>div:first-child{flex:1 1 24em}.guide-welcome p{margin:0}
                    .guide-welcome .guide-welcome-title{margin:0 0 var(--sp-1);font-weight:600}
                    .guide-actions,.guide-foot{display:flex;align-items:center;gap:var(--sp-2);flex:none}
                    .guide-actions button,.guide-foot button,.news-item button{height:var(--ctl-h);padding:0 var(--sp-3);font:inherit;color:var(--fg);
                    background:var(--panel);border:1px solid var(--line);border-radius:var(--r);cursor:pointer}
                    .guide-actions button:hover,.guide-foot button:hover,.news-item button:hover{border-color:var(--muted)}
                    /* what's new (change add-whats-new): the count on the Guide button is the badge of the Signals tab,
                       the New marker a small chip with the accent outline; both are added by the script only */
                    .guide-btn .count{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;
                    padding:0 5px;border-radius:var(--r-pill);background:var(--accent);color:var(--on-accent);font-size:var(--fs-s);
                    font-weight:600;line-height:var(--lh-1);font-variant-numeric:tabular-nums}
                    .new-mark{display:inline-flex;align-items:center;height:18px;margin-left:var(--sp-2);padding:0 var(--sp-2);
                    font:inherit;font-size:var(--fs-s);font-weight:600;line-height:var(--lh-1);color:var(--accent);background:var(--panel);
                    border:1px solid var(--accent);border-radius:var(--r-pill);cursor:pointer;vertical-align:2px}
                    .new-mark:hover{background-color:var(--hover)}
                    .news-item{padding:var(--sp-2) 0;border-bottom:1px solid var(--line)}.news-item:last-child{border-bottom:0}
                    .news-item p{margin:0 0 var(--sp-2)}.news-item .news-title{margin-bottom:var(--sp-1);font-weight:600}
                    .guide-actions .guide-primary,.guide-foot .guide-primary{color:var(--on-accent);background:var(--accent);border-color:var(--accent)}
                    .guide-ring{position:fixed;z-index:var(--z-guide);pointer-events:none;border:2px solid var(--ring);border-radius:var(--r-l);
                    box-shadow:0 0 0 100vmax var(--scrim);transition:top var(--dur-1) var(--ease),left var(--dur-1) var(--ease),
                    width var(--dur-1) var(--ease),height var(--dur-1) var(--ease)}
                    .guide-pop{position:fixed;z-index:calc(var(--z-guide) + 1);width:min(var(--w-hint),calc(100vw - 2 * var(--sp-3)));
                    max-height:calc(100vh - 2 * var(--sp-3));overflow:auto;padding:var(--sp-3);color:var(--fg);background:var(--panel);
                    border:1px solid var(--line);border-radius:var(--r-l);box-shadow:var(--shadow);line-height:var(--lh-4)}
                    .guide-pop:focus{outline:none}
                    .guide-pop h2{margin:0 var(--sp-4) var(--sp-2) 0;font-size:var(--fs-l)}
                    .guide-pop p{margin:0 0 var(--sp-3)}
                    .guide-pop .guide-close{position:absolute;top:var(--sp-2);right:var(--sp-2);height:var(--ctl-h);min-width:var(--ctl-h);padding:0;
                    font:inherit;font-size:var(--fs-l);color:var(--muted);background:none;border:0;border-radius:var(--r);cursor:pointer}
                    .guide-pop .guide-close:hover{color:var(--fg);background-color:var(--hover)}
                    .guide-count{margin-right:auto;color:var(--muted);font-size:var(--fs-s)}
                    .guide-list{display:flex;flex-direction:column;margin:0 0 var(--sp-2)}
                    .guide-pop .guide-back-list{margin-bottom:var(--sp-2);padding:0;font:inherit;font-size:var(--fs-s);color:var(--accent);
                    background:none;border:0;cursor:pointer}
                    a.term{color:inherit;text-decoration:underline dotted var(--muted);text-decoration-thickness:1px;text-underline-offset:3px;cursor:help}
                    a.term:hover,a.term:focus-visible{text-decoration-style:solid;text-decoration-color:var(--fg)}
                    .howto{margin:0 0 var(--sp-2);font-size:var(--fs-s);color:var(--muted)}
                    .howto>summary{display:inline-block;position:relative;padding-left:var(--sp-3);list-style:none;cursor:pointer}
                    .howto>summary::-webkit-details-marker{display:none}
                    .howto>summary:hover,.howto[open]>summary{color:var(--fg)}
                    .howto>summary::before{content:"";box-sizing:border-box;position:absolute;left:2px;top:calc(.7em - 4px);width:7px;height:7px;
                    border:solid var(--muted);border-width:0 1.5px 1.5px 0;transform:rotate(-45deg);transition:transform var(--dur-1) var(--ease)}
                    .howto[open]>summary::before{transform:rotate(45deg)}
                    .howto>p{max-width:60em;margin:var(--sp-1) 0 0;color:var(--fg)}
                    .howto-example{color:var(--muted)}
                    .concepts{margin-top:var(--sp-4)}.concepts dl{margin:0}.concepts dl>div{margin:0 0 var(--sp-2)}
                    .concepts dt{font-weight:600}.concepts dd{margin:0;max-width:60em}
                    .js .concepts{display:none}
                    @media (prefers-reduced-motion:reduce){.guide-ring,.howto>summary::before{transition:none}}
                    footer{border-top:1px solid var(--line);margin-top:var(--sp-4);padding-top:var(--sp-2);color:var(--faint);font-size:var(--fs-s)}
                    @container (max-width:640px){table.breakdown tr.top>td:nth-child(3),table.breakdown tr.top>td:nth-child(4),
                    table.breakdown tr.child>td:nth-child(3),table.breakdown tr.child>td:nth-child(4),
                    table.breakdown th:nth-child(3),table.breakdown th:nth-child(4){width:0;padding:0;font-size:0;
                    overflow:hidden;visibility:hidden}}
                    @media (max-width:700px){:root{--bar-h:98px}.topbar{padding-top:6px}
                    .bar-main{flex-wrap:wrap;height:62px;gap:var(--sp-1) var(--sp-2);align-content:flex-start}
                    .bar-main h1{flex:1 1 60%;height:26px;line-height:26px;margin:0}
                    .js{--bar-h:68px}.js .bar-main{height:32px}.js .sections{flex:1 1 0}
                    .toolbar label{display:none}#grouping{flex:0 1 auto;min-width:0}#search{flex:1 1 90px}
                    .summary dd{font-size:var(--fs-l)}th,td{padding:var(--sp-1)}.contrib.sums li>.num{padding-right:var(--sp-1)}th.rank{width:calc(4ch + 8px)}
                    table.funds{min-width:0}table.funds th.num{width:5.5em}table.funds th:nth-child(6){width:8em}table.funds th.state{width:5.5em}
                    table.funds th:nth-child(2),table.funds th:nth-child(3),table.funds th:nth-child(5),table.funds th:nth-child(7),
                    table.funds tr.top>td:nth-child(2),table.funds tr.top>td:nth-child(3),table.funds tr.top>td:nth-child(5),
                    table.funds tr.top>td:nth-child(7){width:0;padding:0;font-size:0;overflow:hidden;visibility:hidden}
                    .sections{order:1;margin-left:0;flex:1 1 100%;gap:var(--sp-3)}
                    .tabs{min-width:0;max-width:100%;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none;gap:var(--sp-3)}
                    .sections,.tabs{padding-right:var(--sp-4);-webkit-mask-image:linear-gradient(to left,transparent,black var(--sp-4));mask-image:linear-gradient(to left,transparent,black var(--sp-4))}}
                    /* rows that scroll sideways scroll only sideways: no vertical panning or bounce on touch screens, and the
                       swipe does not carry over to the page */
                    .sections,.perf-scroll,.sigs{overflow-y:hidden;overscroll-behavior-x:contain}
                    /* touch screens: targets of at least 40px for tabs and controls, 24px for the info hint, and inputs at
                       17px so the browser does not zoom in on focus */
                    @media (pointer:coarse){:root{--ctl-h:40px;--bar-h:78px}.bar-main{height:42px}select,input[type=search]{font-size:var(--fs-l)}
                    .hint>summary{padding:var(--sp-1) 7px;margin:-4px -4px}.new-mark{height:24px}}
                    @media (pointer:coarse) and (max-width:700px){:root{--bar-h:108px}.bar-main{height:72px}.js{--bar-h:78px}.js .bar-main{height:42px}}
                    """;
}
