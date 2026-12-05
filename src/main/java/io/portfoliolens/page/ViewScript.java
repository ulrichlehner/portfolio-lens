package io.portfoliolens.page;

/**
 * The part of the inline script that switches the views (design D1, D2). It sets {@code data-view} on the root
 * element and {@code current} on the section of the view, so the style shows one view at a time; without it every
 * view is shown and the tabs are links to the headings. The view is kept in the page address next to the other
 * state. Links that lead into another view (tabs, the data quality line, signal chips) switch the view and move to
 * their target in one update of the address, so the other state, such as the grouping, stays as it is. It runs
 * before the other parts and needs only {@code Lens}, so a failure later in the script cannot hide a view.
 */
final class ViewScript
{
    private ViewScript()
    {
    }

    static final String JS = """
                    (function(){
                    'use strict';
                    var root=document.documentElement,nav=document.querySelector('nav.sections');
                    var tabs=nav?Array.prototype.slice.call(nav.querySelectorAll('a[data-view]')):[];
                    var views=Lens.views,scrolls={},current=null;
                    if(nav)nav.setAttribute('role','tablist');
                    tabs.forEach(function(t){t.setAttribute('role','tab');t.setAttribute('aria-controls',t.dataset.view);});
                    // the tab title names the view; on Exposure the heading of the grouping, which its script keeps
                    function retitle(){var t=tabs.filter(function(x){return x.dataset.view===current;})[0];
                      var name=t&&t.firstChild?t.firstChild.textContent.trim():'';
                      var h=document.getElementById('heading');
                      if(current==='exposure'&&h&&h.textContent)name=h.textContent;
                      document.title=name?'Portfolio Lens \u00b7 '+name:'Portfolio Lens';}
                    Lens.retitle=retitle;
                    function setView(id){
                      if(views.indexOf(id)<0)id=views[0];
                      if(current)scrolls[current]=window.pageYOffset;
                      current=id;root.dataset.view=id;retitle();
                      views.forEach(function(v){var s=document.getElementById(v);if(s)s.classList.toggle('current',v===id);});
                      tabs.forEach(function(t){var on=t.dataset.view===id;t.setAttribute('aria-selected',on?'true':'false');
                        t.tabIndex=on?0:-1;});
                      return id;}
                    // the view and, optionally, an element of it in one update; the rest of the address stays
                    function go(id,targetId){
                      var changed=current!==id;
                      history.replaceState(null,'',Lens.withState(location.hash,{view:id}));
                      setView(id);
                      var el=targetId?document.getElementById(targetId):null;
                      if(el){
                        if(el.classList.contains('signal')){
                          document.querySelectorAll('.selected').forEach(function(e){e.classList.remove('selected');});
                          el.classList.add('selected');}
                        el.scrollIntoView({block:'start'});}
                      else if(changed)window.scrollTo(0,scrolls[id]||0);}
                    // the guide switches views the same way (change add-page-guide)
                    Lens.go=go;
                    function fromAddress(initial){
                      var h=location.hash,id=Lens.viewOfHash(h),el=null,bare=null;
                      // a bare id (a row, a signal) shows the view that holds it
                      if(/^#[^=&]+$/.test(h)){try{bare=decodeURIComponent(h.slice(1));}catch(e){bare=null;}}
                      if(bare&&views.indexOf(bare)<0){el=document.getElementById(bare);
                        var sec=el&&el.closest('.page-section');if(sec&&views.indexOf(sec.id)>=0)id=sec.id;}
                      var changed=current!==id;setView(id);
                      if(el)el.scrollIntoView({block:'start'});
                      else if(initial)window.scrollTo(0,0);
                      else if(changed)window.scrollTo(0,scrolls[id]||0);}
                    document.addEventListener('click',function(ev){var t=ev.target;
                      if(!t.closest||ev.defaultPrevented||ev.button||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey)return;
                      var link=t.closest('a[data-view],a[data-signal]');if(!link)return;
                      ev.preventDefault();
                      if(link.dataset.signal)go('review',link.dataset.signal);
                      else go(link.dataset.view,link.dataset.target||null);});
                    if(nav)nav.addEventListener('keydown',function(ev){var n=tabs.indexOf(ev.target);if(n<0)return;
                      if(ev.key===' '){ev.preventDefault();go(tabs[n].dataset.view,null);return;}
                      var to=ev.key==='ArrowRight'?n+1:ev.key==='ArrowLeft'?n-1:ev.key==='Home'?0:ev.key==='End'?tabs.length-1:null;
                      if(to==null)return;ev.preventDefault();
                      var tab=tabs[(to+tabs.length)%tabs.length];go(tab.dataset.view,null);tab.focus();});
                    window.addEventListener('hashchange',function(){fromAddress(false);});
                    fromAddress(true);
                    })();
                    """;
}
