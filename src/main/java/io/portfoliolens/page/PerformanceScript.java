package io.portfoliolens.page;

/**
 * The part of the inline script that belongs to the Performance view. The server writes every available period
 * as a variant of one stacked panel ({@link PerformanceSection}), so this script builds nothing: it switches which
 * variant is visible, sorts the rows of a table body and keeps the period and the sort of the instrument table in
 * the page address next to the other state ({@link Script#LAYOUT}). The sub-tab is one more state of the view, kept
 * across periods and in the address. Without the script the default period is shown, with the sub-tab contents
 * one below the other.
 */
final class PerformanceScript
{
    private PerformanceScript()
    {
    }

    static final String JS = """
                    (function(){
                    'use strict';
                    var panel=document.getElementById('perf-panel'),section=document.getElementById('performance');
                    if(!panel||!section)return;
                    // variants of a period (key figures, instruments, Overview), of a sub-tab and period, or of a sub-tab only
                    var variants=Array.prototype.slice.call(document.querySelectorAll('.variant'));
                    var tabs=Array.prototype.slice.call(document.querySelectorAll('#perf-tabs [role=tab]:not(:disabled)'));
                    var subTabs=Array.prototype.slice.call(document.querySelectorAll('#perf-subtabs [role=tab]'));
                    // the default period is the one the server rendered as current
                    var first=panel.querySelector('.variant.current'),def=first?first.dataset.period:null;
                    var defSub=subTabs.length?subTabs[0].dataset.sub:null;
                    var periods=variants.map(function(v){return v.dataset.period;}).filter(Boolean);
                    var subs=subTabs.map(function(b){return b.dataset.sub;});
                    var shown=def,sub=defSub,sorts={};
                    // variants of another sub-tab leave the stack, so its height is that of the tallest period of the
                    // shown sub-tab and not that of the longest sub-tab
                    function apply(){variants.forEach(function(v){
                      v.classList.toggle('current',Lens.variantOn(v.dataset.period,v.dataset.sub,shown,sub));
                      v.hidden=!!v.dataset.sub&&v.dataset.sub!==sub;});}
                    function setPeriod(kind,focus){kind=Lens.pick(kind,periods,def);shown=kind;apply();
                      panel.setAttribute('aria-labelledby','perf-tab-'+kind);
                      tabs.forEach(function(b){var on=b.dataset.period===kind;b.setAttribute('aria-selected',on?'true':'false');
                        b.tabIndex=on?0:-1;if(on&&focus)b.focus();});}
                    function setSub(name,focus){name=Lens.pick(name,subs,defSub);sub=name;apply();
                      var sp=document.getElementById('perf-subpanel');if(sp)sp.setAttribute('aria-labelledby','perf-sub-'+name);
                      subTabs.forEach(function(b){var on=b.dataset.sub===name;b.setAttribute('aria-selected',on?'true':'false');
                        b.tabIndex=on?0:-1;if(on&&focus)b.focus();});}
                    function mark(table,i,dir){
                      Array.prototype.forEach.call(table.querySelectorAll('th'),function(h){delete h.dataset.dir;h.removeAttribute('aria-sort');});
                      var th=table.querySelector('th[data-sort="'+i+'"]');if(!th)return null;
                      th.dataset.dir=dir;th.setAttribute('aria-sort',dir==='asc'?'ascending':'descending');return th;}
                    // the sort number is the place among the data columns; the chip column is not counted
                    // each group (held, sold) is sorted on its own; the totals stay last, a group heading first, and an
                    // opened row moves with the row it belongs to
                    function sortTable(tb,i,dir){var th=mark(tb,i,dir);if(!th)return;
                      var num=th.classList.contains('num'),at=th.cellIndex;
                      function key(r){var v=r.cells[at].dataset.v;if(v===undefined||v==='')return null;return num?parseFloat(v):v;}
                      Array.prototype.forEach.call(tb.tBodies,function(body){if(body.classList.contains('fixed'))return;
                        var list=Array.prototype.filter.call(body.rows,function(r){
                          return !r.classList.contains('detail')&&!r.classList.contains('group');});
                        list.sort(function(a,b){var x=key(a),y=key(b);if(x===null||y===null)return x===y?0:(x===null?1:-1);
                          var r=num?x-y:String(x).localeCompare(String(y));return dir==='asc'?r:-r;});
                        list.forEach(function(r){var d=r.nextElementSibling;body.appendChild(r);
                          if(d&&d.classList.contains('detail'))body.appendChild(d);});});}
                    // a sort applies to the table of every period
                    function sortAll(id,i,dir){sorts[id]=[i,dir];
                      Array.prototype.forEach.call(section.querySelectorAll('table.perf[data-id="'+id+'"]'),function(tb){sortTable(tb,i,dir);});}
                    function writeHash(){var s=sorts.instruments;
                      history.replaceState(null,'',Lens.withState(location.hash,{view:'performance',
                        period:shown===def?null:shown,sub:sub===defSub?null:sub,psort:s?'instruments.'+s[0]+'.'+s[1]:null}));}
                    function fromAddress(){var a=Lens.parseAddress(location.hash),m=/^([a-z]+)[.]([0-9]+)[.](asc|desc)$/.exec(a.psort||'');
                      if(m)sortAll(m[1],+m[2],m[3]);
                      setPeriod(a.period||def,false);setSub(a.sub||defSub,false);}
                    tabs.forEach(function(b,n){
                      b.addEventListener('click',function(){setPeriod(b.dataset.period,false);writeHash();});
                      b.addEventListener('keydown',function(ev){var to=ev.key==='ArrowRight'?n+1:ev.key==='ArrowLeft'?n-1:
                        ev.key==='Home'?0:ev.key==='End'?tabs.length-1:null;if(to==null)return;ev.preventDefault();
                        setPeriod(tabs[(to+tabs.length)%tabs.length].dataset.period,true);writeHash();});});
                    subTabs.forEach(function(b,n){
                      b.addEventListener('click',function(){setSub(b.dataset.sub,false);writeHash();});
                      b.addEventListener('keydown',function(ev){var to=ev.key==='ArrowRight'?n+1:ev.key==='ArrowLeft'?n-1:
                        ev.key==='Home'?0:ev.key==='End'?subTabs.length-1:null;if(to==null)return;ev.preventDefault();
                        setSub(subTabs[(to+subTabs.length)%subTabs.length].dataset.sub,true);writeHash();});});
                    function headerSort(th){var tb=th.closest('table'),i=+th.dataset.sort,num=th.classList.contains('num');
                      var dir=th.dataset.dir?(th.dataset.dir==='asc'?'desc':'asc'):(num?'desc':'asc');
                      sortAll(tb.dataset.id,i,dir);if(tb.dataset.id==='instruments')writeHash();}
                    section.addEventListener('click',function(ev){var th=ev.target.closest('th[data-sort]');
                      if(th&&th.closest('table.perf'))headerSort(th);});
                    section.addEventListener('keydown',function(ev){if(ev.key!=='Enter'&&ev.key!==' ')return;
                      var th=ev.target.closest&&ev.target.closest('th[data-sort]');
                      if(th&&th.closest('table.perf')){ev.preventDefault();headerSort(th);}});
                    window.addEventListener('hashchange',fromAddress);
                    fromAddress();
                    })();
                    """;
}
