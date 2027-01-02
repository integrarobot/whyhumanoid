/* No storage or network calls. Data filters and scenarios live only in this page. */
(function(){
 'use strict';
 const doc=document,one=(s,p=doc)=>p.querySelector(s),all=(s,p=doc)=>Array.from(p.querySelectorAll(s));
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=(n,d=0)=>!Number.isFinite(n)?'n/a':n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
 const norm=x=>String(x??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/ł/g,'l').replace(/[\s\/_.–-]+/g,' ').trim();
 const url=(href,label)=>/^https?:\/\//.test(href)?`<a class="ir-out" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`:esc(label);
 const save=(file,data,type='application/json')=>{
  const blob=new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)],{type});
  const a=doc.createElement('a');a.href=URL.createObjectURL(blob);a.download=file;
  doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
 };
 const exportCSV=(file,data)=>{
   const cell=x=>{let s=String(x??'');if(typeof x==='string'&&/^[\s]*[-+=@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
   save(file,'\ufeff'+data.map(row=>row.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
 };
 const sec=(acc)=>'https://www.sec.gov/Archives/edgar/data/1035267/'+acc.replaceAll('-','')+'/'+acc+'-index.html';
 const table=(headers,rows,caption='',css='')=>`<div class="ir-scroll" tabindex="0" role="region" aria-label="${esc(caption||headers[0])}"><table class="ir-t ${css}">${caption?'<caption>'+esc(caption)+'</caption>':''}<thead><tr>${headers.map(x=>`<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>!i?`<th scope="row">${v}</th>`:`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 const numbers=items=>`<div class="ir-numbers ir-n${items.length}">${items.map(([v,label,caption])=>`<div><p class="ir-k">${esc(label)}</p><strong>${esc(v)}</strong><small>${esc(caption)}</small></div>`).join('')}</div>`;
 const gallery=one('.ir-gallery');
 if(gallery){
  const frames=all('.ir-frame',gallery),controls=one('.ir-controls',gallery);
  controls.hidden=false;let current=0;
  all('button',controls).forEach((b,i)=>b.onclick=()=>{
    frames[current].hidden=true;current=(current+(i?1:-1)+frames.length)%frames.length;frames[current].hidden=false;
    const t=one('img',frames[current]);t.loading='eager';
    gallery.setAttribute('aria-label',t.alt+' '+(current+1)+' of '+frames.length);
  });
 }
 function renderList(key,{items,fields=[],hay=x=>x.flat(2).join(' '),view,size=12,download,plural='records',hook,exactId,exactGroup}){
   const bar=one('[data-search="'+key+'"]'),input=one('input',bar),selects=all('select',bar);
   const body=one('[data-show="'+key+'"]'),count=one('[data-count="'+key+'"]'),pages=one('[data-nav="'+key+'"]');
   const records=items.map(x=>({x,q:norm(hay(x)),keys:fields.map(fn=>[fn(x)].flat().map(v=>String(v??'')))}));
   let results=items,offset=0;
   selects.forEach((s,i)=>{
     const values=Array.from(new Set(records.flatMap(r=>r.keys[i]).filter(Boolean)));
     values.sort((a,b)=>/^\d{4}$/.test(a)&&/^\d{4}$/.test(b)?Number(b)-Number(a):a.localeCompare(b,'en',{numeric:true}));
     s.options[0].value='';for(const k of values)s.add(new Option(k,k));
   });
   function paint(){
     const end=Math.min(results.length,offset+size);
     count.textContent=results.length?`${fmt(offset+1)}–${fmt(end)} of ${fmt(results.length)} ${plural}`:'No matches';
     body.innerHTML=results.length?view(results.slice(offset,end)):'<p class="ir-empty">Try a shorter name or clear the filters.</p>';
     if(pages){
       pages.hidden=results.length<=size;
       pages.innerHTML=`<button type="button" class="ir-btn" ${offset?'':'disabled'}>← Previous</button><span>${Math.floor(offset/size)+1} / ${Math.ceil(results.length/size)}</span><button type="button" class="ir-btn" ${end===results.length?'disabled':''}>Next →</button>`;
       all('button',pages).forEach((b,i)=>b.onclick=()=>{offset+=(i?1:-1)*size;paint();count.tabIndex=-1;count.focus({preventScroll:true});bar.scrollIntoView({block:'start'});});
     }
     if(hook)hook(results);
   }
   function refresh(){
     const terms=norm(input.value).split(' ').filter(Boolean);
     const exactMatch=exactId&&input.value.startsWith('#')?input.value.slice(1).trim():null;
     const group=exactGroup&&input.value.startsWith('=')?input.value.slice(1).trim():null;
     results=records.filter(r=>(group?exactGroup(r.x)===group:exactMatch?exactId(r.x)===exactMatch:terms.every(t=>r.q.includes(t)))&&selects.every((s,i)=>!s.value||r.keys[i].includes(s.value))).map(r=>r.x);
     offset=0;paint();
   }
   input.oninput=refresh;for(const s of selects)s.onchange=refresh;
   one('[data-reset]',bar).onclick=()=>{input.value='';selects.forEach(s=>s.selectedIndex=0);refresh();input.focus()};
   if(download&&one('[data-download]',bar))one('[data-download]',bar).onclick=()=>download(results);
   paint();return {refresh,results:()=>results,reset:()=>one('[data-reset]',bar).click()};
 }
 function filterCards(key,selector='[data-record]'){
  const bar=one('[data-search="'+key+'"]');if(!bar)return;
  const items=all(selector,one('[data-cards="'+key+'"]')),input=one('input',bar),selects=all('select',bar),count=one('[data-count="'+key+'"]');
  const records=items.map(el=>({el,q:norm(el.textContent+' '+(el.dataset.record||'')),keys:(el.dataset.filter||'').split('|')}));
  selects.forEach((s,i)=>{s.options[0].value='';Array.from(new Set(records.flatMap(r=>r.keys[i]).filter(Boolean))).sort().forEach(x=>s.add(new Option(x,x)))});
  const refresh=()=>{
   const ts=norm(input.value).split(' ').filter(Boolean);let n=0;
   for(const r of records){r.el.hidden=!(ts.every(t=>r.q.includes(t))&&selects.every((s,i)=>!s.value||s.value===r.keys[i]));if(!r.el.hidden)n++}
   count.textContent=n?n+' of '+records.length+' records':'No matches. Clear filters or try a shorter term.';
  };
  one('[data-reset]',bar).onclick=()=>{input.value='';selects.forEach(s=>s.selectedIndex=0);refresh();input.focus()};
  selects.forEach(s=>s.onchange=refresh);input.oninput=refresh;refresh();
 }
 all('[data-cards]').forEach(x=>filterCards(x.dataset.cards));
 function reveal(){const el=doc.getElementById(location.hash.slice(1));if(!el)return;
   if(el.matches('details'))el.open=true;
   let d=el.parentElement?.closest('details');while(d){d.open=true;d=d.parentElement?.closest('details')}
 }
 reveal();window.addEventListener('hashchange',reveal);
 // Run after the page-specific, deferred list scripts have created their filters.
 function lookup(){
  const p=new URLSearchParams(location.hash.slice(1)),key=p.get('lookup');
  if(!key||!/^[a-z]+$/.test(key)||!p.has('q'))return;
  const bar=one('[data-search="'+key+'"]');if(!bar)return;
  const input=one('input',bar);if(!input?.oninput)return;
  all('select',bar).forEach((s,i)=>{
    const val=p.get('f'+i);s.selectedIndex=0;if(val&&Array.from(s.options).some(o=>o.value===val))s.value=val;
  });input.value=p.get('q').slice(0,700);input.oninput();
  let block=bar.closest('details');while(block){block.open=true;block=block.parentElement?.closest('details')}
  bar.scrollIntoView({block:'start'});input.focus({preventScroll:true});
 }
 window.addEventListener('hashchange',lookup);
 doc.addEventListener('DOMContentLoaded',lookup);
 // Keep long case histories navigable at small widths. The native chapter links
 // and headings remain the primary navigation if scripting is unavailable.
 function readingGuide(){
   const nav=one('#ir-top'),content=one('.ir[data-chapter]'),head=one('.top');
   if(!nav||!content)return;
   const topics=all('section[id].ir-section,section#find',content);
   if(!topics.length)return;
   const chapter=one('[data-route-list] a[aria-current]',nav).textContent.trim().replace(/^\d+\s+/,'');
   const links=one('[data-route-list]',nav).cloneNode(true),guide=doc.createElement('nav');
   guide.className='ir-guide ir-no-print';guide.setAttribute('aria-label','Reading guide');guide.hidden=true;
   const shortLabels=new Map(all('.ir-jumps a',content).map(el=>[el.hash.slice(1),el.firstChild.textContent.trim()]));
   const sections=topics.map(node=>({name:one('h2',node)?.textContent||node.getAttribute('aria-label')||node.id,node,short:shortLabels.get(node.id)}));
   guide.innerHTML=`<div class="ir-guide-bar"><details><summary aria-label="Switch chapter, currently ${esc(chapter)}"><b>${esc(chapter)}</b></summary></details>
    <details><summary><span class="ir-guide-pos"></span><b>Sections</b></summary><div class="ir-guide-list">${sections.map(({name,node},i)=>`<a href="#${esc(node.id)}"><span>${String(i+1).padStart(2,'0')}</span>${esc(name)}</a>`).join('')}</div></details>
    <a class="ir-guide-top" href="#ir-top" aria-label="Back to chapter navigation">↑</a></div>`;
   const panels=all('details',guide),title=one('summary b',panels[1]),position=one('.ir-guide-pos',guide),anchors=all('.ir-guide-list a',guide);
   links.removeAttribute('data-route-list');links.className='ir-guide-list ir-guide-chapters';panels[0].append(links);
   // The overview's short menu sits above the stock chart. Constrain sticky
   // positioning to the article readers are scrolling, on all routes.
   content.prepend(guide);
   const close=(except)=>panels.forEach(el=>{if(el!==except)el.open=false;});
   panels.forEach(el=>el.addEventListener('toggle',()=>{if(el.open)close(el);}));
   doc.addEventListener('click',ev=>{if(!guide.contains(ev.target)||ev.target.closest('a'))close();});
   doc.addEventListener('focusin',ev=>{if(!guide.contains(ev.target))close();});
   guide.addEventListener('keydown',ev=>{
      if(ev.key!=='Escape')return;
      const active=panels.find(x=>x.open);
      if(active){close();one('summary',active).focus({preventScroll:true});}
   });
   let current=-2,queued=false;
   const draw=()=>{
     queued=false;
     const top=head?.getBoundingClientRect().bottom??100;
     guide.hidden=nav.getBoundingClientRect().bottom>top||content.getBoundingClientRect().top>top||content.getBoundingClientRect().bottom<=top+90;
     if(guide.hidden){close();return;}
     let index=-1;
     for(let i=0;i<sections.length;i++){
       if(!sections[i].node.getClientRects().length)continue;
       if(sections[i].node.getBoundingClientRect().top<=top+120)index=i;
       else break;
     }
     if(index===current)return;
     current=index;
     title.textContent=sections[index]?.short||sections[index]?.name||'Sections';
     position.textContent=(index<0?'':String(index+1).padStart(2,'0')+' / ')+String(sections.length).padStart(2,'0');
     title.parentElement.setAttribute('aria-label','Sections in this chapter, '+(sections[index]?.name||'introduction'));
     anchors.forEach((a,i)=>i===index?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
   };
   const queue=()=>{if(!queued){queued=true;requestAnimationFrame(draw);}};
   window.addEventListener('scroll',queue,{passive:true});
   window.addEventListener('resize',queue);window.addEventListener('load',queue);
   if(window.ResizeObserver)new ResizeObserver(queue).observe(content);
   draw();
 }
 readingGuide();
 let closed=[];
 window.addEventListener('beforeprint',()=>{closed=all('.ir-detail:not([open])');closed.forEach(d=>d.open=true)});
 window.addEventListener('afterprint',()=>{closed.forEach(d=>d.open=false);closed=[]});
 all('[data-print]').forEach(b=>b.onclick=()=>window.print());
 window.ResearchUI={one,all,esc,fmt,norm,url,save,exportCSV,sec,table,numbers,renderList,filterCards};
})();
