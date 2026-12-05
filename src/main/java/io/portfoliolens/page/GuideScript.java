package io.portfoliolens.page;

/**
 * The part of the inline script that runs the page guide (change add-page-guide): the Guide menu, the welcome card,
 * the tour with its spotlight ring and popover, the concept popovers of marked terms, and the guide state in the
 * browser's local storage. The content comes from the page ({@link Guide}); this part only shows, moves and remembers.
 * The pure functions on {@code Lens.guide} (state, steps, placement) run in Node for the tests; the rest needs a
 * document. It runs last and on its own, so a failure here leaves the rest of the page working.
 * <p>
 * The state is one key in local storage, {@code portfolio-lens.guide}: whether the welcome was answered, the tour
 * step to resume at and the page version last seen. It holds nothing of the portfolio. When the browser refuses
 * storage the state lives for the open page only.
 */
final class GuideScript
{
    private GuideScript()
    {
    }

    static final String JS = """
                    (function(){
                    'use strict';
                    var KEY='portfolio-lens.guide',G={};
                    Lens.guide=G;
                    // ---- pure parts (tested in Node)
                    // the stored state; unknown fields and wrong types fall back to the first-use state
                    G.parse=function(text){var s={welcomed:false,step:0,seen:null};if(typeof text!=='string')return s;
                      try{var o=JSON.parse(text);if(o&&typeof o==='object'){s.welcomed=o.welcomed===true;
                        s.step=typeof o.step==='number'&&o.step>0&&o.step%1===0?o.step:0;
                        s.seen=typeof o.seen==='string'?o.seen:null;}}catch(e){}
                      return s;};
                    // only these fields are stored: nothing of the portfolio
                    G.serialize=function(s){return JSON.stringify({v:1,welcomed:!!s.welcomed,step:s.step||0,seen:s.seen||null});};
                    // the version last seen is kept for "what's new"; the page's own version is stored for the next opening
                    G.handOver=function(s,version){return {previous:s.seen,
                      state:{welcomed:s.welcomed,step:s.step,seen:version||s.seen}};};
                    // the steps whose element this page has
                    G.usable=function(steps,has){return steps.filter(function(st){return has(st.target);});};
                    // the step to resume at, or 0 when the tour was done or never started
                    G.resumeAt=function(s,count){return s.step>0&&s.step<count?s.step:0;};
                    G.format=function(pattern,a,b){return pattern.replace('{0}',a).replace('{1}',b);};
                    // the popover below its element, else above it, else at the bottom of the window; always inside it
                    G.place=function(t,p,w,gap){var left=Math.min(t.left,w.width-p.width-gap),top;
                      if(t.bottom+gap+p.height<=w.height-gap)top=t.bottom+gap;
                      else if(t.top-gap-p.height>=gap)top=t.top-gap-p.height;
                      else{top=w.height-p.height-gap;left=(w.width-p.width)/2;}
                      return {left:Math.round(Math.max(gap,left)),top:Math.round(Math.max(gap,top))};};
                    if(typeof document==='undefined')return;
                    // ---- the page
                    var data={};try{data=JSON.parse(document.getElementById('lens-data').textContent);}catch(e){}
                    var cfg=data.guide||{},L=cfg.labels||{},memory=null,root=document.documentElement;
                    var reduce=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
                    function load(){var t=memory;try{t=window.localStorage.getItem(KEY);}catch(e){}return G.parse(t);}
                    function save(s){var t=G.serialize(s);memory=t;try{window.localStorage.setItem(KEY,t);}catch(e){}}
                    var handed=G.handOver(load(),data.version),state=handed.state;
                    G.previousVersion=handed.previous;save(state);
                    var btn=document.getElementById('guide-btn'),menu=document.getElementById('guide-menu');
                    var welcome=document.getElementById('guide-welcome');
                    if(!btn||!menu)return;
                    function item(a){return menu.querySelector('[data-guide-action='+a+']');}
                    function make(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;
                      if(text!=null)e.textContent=text;return e;}
                    function button(label,cls,fn){var b=make('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;}
                    function visible(el){return !!el&&el.getClientRects().length>0;}
                    function has(sel){var el=document.querySelector(sel);return !!el&&!el.closest('[hidden]');}
                    function find(sel){var all=document.querySelectorAll(sel);
                      for(var k=0;k<all.length;k++)if(visible(all[k]))return all[k];return all[0]||null;}
                    function steps(){return G.usable(cfg.steps||[],has);}
                    // ---- menu
                    function items(){return Array.prototype.slice.call(menu.querySelectorAll('button:not([hidden])'));}
                    function openMenu(){var at=G.resumeAt(state,steps().length);
                      item('tour').hidden=at>0;item('resume').hidden=!at;item('restart').hidden=!at;
                      if(at)item('resume').textContent=G.format(L.resume||'',at+1);
                      menu.hidden=false;btn.setAttribute('aria-expanded','true');items()[0].focus();}
                    function closeMenu(focus){if(menu.hidden)return;menu.hidden=true;btn.setAttribute('aria-expanded','false');
                      if(focus)btn.focus();}
                    btn.addEventListener('click',function(){if(menu.hidden){closeAll(false);openMenu();}else closeMenu(true);});
                    menu.addEventListener('keydown',function(ev){var list=items(),n=list.indexOf(document.activeElement);
                      if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();
                        list[(n+(ev.key==='ArrowDown'?1:-1)+list.length)%list.length].focus();}
                      else if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();closeMenu(true);}
                      else if(ev.key==='Tab')closeMenu(false);});
                    // ---- popover and ring
                    var pop=null,ring=null,anchor=null,returnTo=null,mode=null,raf=0;
                    function closeAll(focus){if(pop)pop.remove();if(ring)ring.remove();pop=ring=anchor=null;mode=null;
                      if(focus&&returnTo&&document.contains(returnTo))returnTo.focus();returnTo=null;}
                    // a new dialog for each content, so that assistive technology announces its title and text
                    function fill(title,parts,foot){if(pop)pop.remove();pop=make('div','guide-pop');
                      pop.setAttribute('role','dialog');pop.setAttribute('aria-labelledby','guide-pop-title');pop.tabIndex=-1;
                      var h=make('h2',null,title);h.id='guide-pop-title';pop.appendChild(h);
                      var x=button('\\u00d7','guide-close',function(){closeAll(true);});x.setAttribute('aria-label',L.close||'Close');
                      pop.appendChild(x);parts.forEach(function(n){pop.appendChild(n);});if(foot)pop.appendChild(foot);
                      pop.addEventListener('keydown',onKey);document.body.appendChild(pop);return pop;}
                    function layout(){if(!pop)return;var w={width:root.clientWidth,height:window.innerHeight};
                      var r=anchor&&document.contains(anchor)?anchor.getBoundingClientRect():null;
                      if(ring&&r){ring.style.left=(r.left-4)+'px';ring.style.top=(r.top-4)+'px';
                        ring.style.width=(r.width+8)+'px';ring.style.height=(r.height+8)+'px';}
                      var t=r?{left:r.left,top:r.top,bottom:r.bottom}:{left:w.width,top:w.height,bottom:w.height};
                      var at=G.place(t,{width:pop.offsetWidth,height:pop.offsetHeight},w,12);
                      pop.style.left=at.left+'px';pop.style.top=at.top+'px';}
                    function schedule(){if(!raf)raf=window.requestAnimationFrame(function(){raf=0;layout();});}
                    window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);
                    // brings an element below the top bar; a short one a third down the window
                    function bring(el){if(el.closest('.topbar'))return;var r=el.getBoundingClientRect();
                      var bar=(document.querySelector('.topbar')||{offsetHeight:0}).offsetHeight,room=window.innerHeight-bar;
                      var y=window.pageYOffset+r.top-bar-(r.height<room/2?(room-r.height)/3:16);
                      window.scrollTo({top:Math.max(0,y),behavior:reduce?'auto':'smooth'});}
                    // ---- tour
                    var list=[];
                    function startTour(i){list=steps();if(!list.length)return;closeAll(false);returnTo=btn;mode='tour';
                      if(welcome)welcome.hidden=true;showStep(Math.min(i,list.length-1));}
                    function showStep(i){var st=list[i],last=i===list.length-1;
                      state.step=i;save(state);
                      if(st.view&&Lens.go&&root.dataset.view!==st.view)Lens.go(st.view,null);
                      var el=find(st.target);
                      var text=make('p',null,st.text);text.id='guide-pop-text';
                      var foot=make('div','guide-foot');
                      foot.appendChild(make('span','guide-count',G.format(L.stepOf||'{0} / {1}',i+1,list.length)));
                      if(i>0)foot.appendChild(button(L.back,null,function(){showStep(i-1);}));
                      var next=button(last?L.done:L.next,'guide-primary',function(){if(last)finish();else showStep(i+1);});
                      foot.appendChild(next);
                      fill(st.title,[text],foot).setAttribute('aria-describedby','guide-pop-text');pop.dataset.step=i;
                      if(!ring){ring=make('div','guide-ring');ring.setAttribute('aria-hidden','true');document.body.appendChild(ring);}
                      anchor=el;ring.hidden=!el;if(el)bring(el);layout();next.focus({preventScroll:true});}
                    function finish(){state.step=0;save(state);closeAll(true);if(Lens.go)Lens.go('overview',null);}
                    function onKey(ev){if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();closeAll(true);return;}
                      if(mode!=='tour'||ev.target.tagName==='INPUT')return;var i=+pop.dataset.step;
                      if(ev.key==='ArrowRight'&&i<list.length-1){ev.preventDefault();showStep(i+1);}
                      else if(ev.key==='ArrowLeft'&&i>0){ev.preventDefault();showStep(i-1);}}
                    // ---- concepts
                    function concept(id){var src=document.getElementById('concept-'+id);if(!src)return null;
                      return {name:src.querySelector('dt').textContent,text:src.querySelector('dd').textContent};}
                    function openConcept(id,from,fromList){var c=concept(id);if(!c)return;
                      if(!fromList){closeAll(false);returnTo=from;anchor=from;}mode='concept';
                      var parts=[];
                      if(fromList)parts.push(button('\\u2039 '+(L.concepts||''),'guide-back-list',function(){openPanel(true);}));
                      parts.push(make('p',null,c.text));
                      fill(c.name,parts,null);layout();pop.focus({preventScroll:true});}
                    function openPanel(back){if(!back){closeAll(false);returnTo=btn;anchor=btn;}mode='panel';
                      var listEl=make('div','guide-list');
                      document.querySelectorAll('#concepts dl>div').forEach(function(d){var id=d.id.replace('concept-','');
                        listEl.appendChild(button(d.querySelector('dt').textContent,null,function(){openConcept(id,btn,true);}));});
                      fill(L.concepts||'',[listEl],null);layout();var first=listEl.querySelector('button');
                      (first||pop).focus({preventScroll:true});}
                    function openHowTo(){var note=document.querySelector('details.howto[data-howto="'+root.dataset.view+'"]');
                      if(!note)return;note.open=true;bring(note);note.querySelector('summary').focus({preventScroll:true});}
                    // marked terms open their concept in place; they never sort a column or change the address
                    window.addEventListener('click',function(ev){var t=ev.target.closest&&ev.target.closest('a.term');
                      if(t){ev.preventDefault();ev.stopPropagation();openConcept(t.dataset.concept,t,false);return;}
                      if(!ev.target.closest)return;
                      if(!menu.hidden&&!ev.target.closest('.guide'))closeMenu(false);
                      if(pop&&mode!=='tour'&&!pop.contains(ev.target)&&!ev.target.closest('.guide'))closeAll(false);},true);
                    window.addEventListener('keydown',function(ev){var t=ev.target.closest&&ev.target.closest('a.term');
                      if(t&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();ev.stopPropagation();openConcept(t.dataset.concept,t,false);}},true);
                    // ---- actions of the menu and the welcome card
                    document.addEventListener('click',function(ev){var a=ev.target.closest&&ev.target.closest('[data-guide-action]');
                      if(!a)return;var act=a.dataset.guideAction;closeMenu(false);
                      if(act==='start'||act==='later'){state.welcomed=true;save(state);if(welcome)welcome.hidden=true;}
                      if(act==='start'||act==='tour'||act==='restart')startTour(0);
                      else if(act==='resume')startTour(G.resumeAt(state,steps().length));
                      else if(act==='concepts')openPanel(false);
                      else if(act==='howto')openHowTo();
                      else if(act==='later')btn.focus();});
                    if(welcome&&!state.welcomed)welcome.hidden=false;
                    })();
                    """;
}
