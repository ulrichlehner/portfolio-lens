package io.portfoliolens.page;

/**
 * The part of the inline script that belongs to the Performance section. The server writes the default period
 * as HTML. This script builds the other periods from the embedded data ({@code perf-data}), which holds
 * finished text and a sort key per cell, switches the period tabs, and sorts tables. The period and the sort
 * of the instrument table are kept in the page address next to the other state ({@link Script#LAYOUT}). The
 * section works without it for the default period.
 */
final class PerformanceScript
{
    private PerformanceScript()
    {
    }

    static final String JS = """
                    (function(){
                    'use strict';
                    var node=document.getElementById('perf-data'),panel=document.getElementById('perf-panel');
                    if(!node||!panel)return;
                    var P=JSON.parse(node.textContent);
                    var tabs=Array.prototype.slice.call(document.querySelectorAll('#perf-tabs [role=tab]:not(:disabled)'));
                    var shown=P.def,sorts={};
                    function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;
                      if(text!=null)e.textContent=text;return e;}
                    function hint(text){var d=el('details','hint'),s=el('summary',null,String.fromCharCode(9432));
                      s.setAttribute('aria-label','Explanation');d.appendChild(s);d.appendChild(el('p',null,text));return d;}
                    function summary(items){var box=el('div','summary perf-summary'),dl=el('dl');
                      items.forEach(function(it){var d=el('div'),dd=el('dd');d.appendChild(el('dt',null,it[0]));
                        dd.appendChild(el('span',null,it[1]));if(it[3])dd.appendChild(hint(it[3]));
                        if(it[2])dd.appendChild(el('small',null,it[2]));d.appendChild(dd);dl.appendChild(d);});
                      box.appendChild(dl);return box;}
                    function rows(t,list,cls){var b=el('tbody',cls);
                      list.forEach(function(r){var tr=el('tr',r[0]||null);
                        r[1].forEach(function(c,i){var col=t.cols[i],td=el('td',col[1]?'num':null);
                          td.appendChild(document.createTextNode(c[0]));
                          if(col[2]&&c[1]!=null)td.dataset.v=c[1];
                          (c[2]||[]).forEach(function(m){td.appendChild(el('span','mark',m));});
                          (c[3]||[]).forEach(function(m){var a=el('a','chip',m[0]);a.href='#'+m[1];a.dataset.signal=m[1];td.appendChild(a);});
                          tr.appendChild(td);});b.appendChild(tr);});return b;}
                    function mark(table,i,dir){
                      Array.prototype.forEach.call(table.querySelectorAll('th'),function(h){delete h.dataset.dir;h.removeAttribute('aria-sort');});
                      var th=table.querySelector('th[data-sort="'+i+'"]');if(!th)return null;
                      th.dataset.dir=dir;th.setAttribute('aria-sort',dir==='asc'?'ascending':'descending');return th;}
                    function table(t){var box=el('div','perf-block'),h=el('h3',null,t.title);box.id='perf-'+t.id;
                      if(t.hint)h.appendChild(hint(t.hint));box.appendChild(h);
                      if(!t.rows.length&&!t.fixed.length&&t.empty){box.appendChild(el('p','empty',t.empty));return box;}
                      if(t.unit)box.appendChild(el('p','table-unit',t.unit));
                      var wrap=el('div','perf-scroll'),tb=el('table','perf'),head=el('thead'),tr=el('tr');tb.dataset.id=t.id;
                      t.cols.forEach(function(c,i){var th=el('th',c[1]?'num':null,c[0]);
                        if(c[2]){th.dataset.sort=i;th.tabIndex=0;}tr.appendChild(th);});
                      head.appendChild(tr);tb.appendChild(head);tb.appendChild(rows(t,t.rows,null));
                      if(t.fixed.length)tb.appendChild(rows(t,t.fixed,'fixed'));
                      if(t.sort)mark(tb,t.sort[0],t.sort[1]);
                      wrap.appendChild(tb);box.appendChild(wrap);return box;}
                    function sortTable(tb,i,dir){var th=mark(tb,i,dir);if(!th)return;
                      var num=th.classList.contains('num'),body=tb.tBodies[0];
                      function key(r){var v=r.cells[i].dataset.v;if(v===undefined||v==='')return null;return num?parseFloat(v):v;}
                      var list=Array.prototype.slice.call(body.rows);
                      list.sort(function(a,b){var x=key(a),y=key(b);if(x===null||y===null)return x===y?0:(x===null?1:-1);
                        var r=num?x-y:String(x).localeCompare(String(y));return dir==='asc'?r:-r;});
                      list.forEach(function(r){body.appendChild(r);});}
                    function build(kind){var p=P.periods[kind];panel.textContent='';
                      var h=el('h3','perf-period',p.label);h.appendChild(el('span','perf-range',p.range));panel.appendChild(h);
                      panel.appendChild(summary(p.items));if(p.notice)panel.appendChild(el('p','view-notice',p.notice));
                      p.tables.forEach(function(t){var box=table(t);panel.appendChild(box);
                        var s=sorts[t.id],tb=box.querySelector('table');if(s&&tb)sortTable(tb,s[0],s[1]);});}
                    function setPeriod(kind,focus){if(!P.periods[kind])kind=P.def;
                      if(kind!==shown){shown=kind;build(kind);}
                      panel.setAttribute('aria-labelledby','perf-tab-'+kind);
                      tabs.forEach(function(b){var on=b.dataset.period===kind;b.setAttribute('aria-selected',on?'true':'false');
                        b.tabIndex=on?0:-1;if(on&&focus)b.focus();});}
                    function writeHash(){var a=Lens.parseAddress(location.hash),s=sorts.instruments;
                      a.g=a.g||'COMPANY';a.period=shown===P.def?null:shown;a.psort=s?'instruments.'+s[0]+'.'+s[1]:null;
                      history.replaceState(null,'',Lens.formatAddress(a));}
                    function fromAddress(){var a=Lens.parseAddress(location.hash),m=/^([a-z]+)[.]([0-9]+)[.](asc|desc)$/.exec(a.psort||'');
                      if(m){sorts[m[1]]=[+m[2],m[3]];
                        var tb=panel.querySelector('table[data-id="'+m[1]+'"]');if(tb)sortTable(tb,+m[2],m[3]);}
                      setPeriod(a.period||P.def,false);}
                    tabs.forEach(function(b,n){
                      b.addEventListener('click',function(){setPeriod(b.dataset.period,false);writeHash();});
                      b.addEventListener('keydown',function(ev){var to=ev.key==='ArrowRight'?n+1:ev.key==='ArrowLeft'?n-1:
                        ev.key==='Home'?0:ev.key==='End'?tabs.length-1:null;if(to==null)return;ev.preventDefault();
                        setPeriod(tabs[(to+tabs.length)%tabs.length].dataset.period,true);writeHash();});});
                    function headerSort(th){var tb=th.closest('table'),i=+th.dataset.sort,num=th.classList.contains('num');
                      var dir=th.dataset.dir?(th.dataset.dir==='asc'?'desc':'asc'):(num?'desc':'asc');
                      sortTable(tb,i,dir);sorts[tb.dataset.id]=[i,dir];writeHash();}
                    var section=document.getElementById('performance');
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
