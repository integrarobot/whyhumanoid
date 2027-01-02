/* The index contains source metadata, not copies of papers or company filings. */
(function(){
 'use strict';
 const {one,all,esc:e,norm,fmt}=window.ResearchUI;
 const input=one('#find-text'),select=one('#find-kind'),count=one('#find-count'),body=one('#find-hits'),pages=one('#find-pages');
 const box=one('#find'),link=one('#find-link');
 let rows,index,loading=false;
 const priority=['Guide','Hospital profiles','Programme histories','Hospital observations','Experience','Press','Operating measures','Manufacturer','Manufacturer PDFs','Clinical registries','SEC filings','SEC accounts','Instruments','Recalls','US clearances','US identifiers','Directory leads','US transfers','TED notices','Distributor reports','US contracts','PubMed'];
 const n=x=>norm(x).replace(/[\u2018\u2019’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 function start(){
   if(index||loading)return;
   loading=true;
   count.textContent='Opening the research index…';
   const asset=document.createElement('script');
   asset.src=box.dataset.src;
   asset.onerror=()=>{
     asset.remove();loading=false;
     count.textContent='Index unavailable. Keep the data folder with the pages and try another search. The chapters can still be read.';
   };
   asset.onload=()=>{
     rows=window.irData?.lookup;
     if(!Array.isArray(rows)){asset.onerror();return}
     index=rows.map(([g,t,c,path,extra],i)=>{
       const title=n(t),by=n(c),text=title+' '+by+' '+n(extra)+' '+n(g);
       return {g,title,by,text,i,order:priority.indexOf(g)};
     });
     loading=false;search();
   };
   document.head.appendChild(asset);
 }
 const aliases={
   precio:'price',precios:'prices',coste:'cost',costes:'costs',compra:'purchase',contrato:'contract',contratos:'contracts',arrendamiento:'lease',ingresos:'revenue',
   financiacion:'financing',inversion:'investment',margen:'margin',acciones:'shares',accionistas:'shareholders',beneficio:'income',
   quirofano:'theatre',cirugia:'surgery',formacion:'training',medico:'clinician',medicos:'clinicians',cirujano:'surgeon',paciente:'patient',pacientes:'patients',
   entrega:'delivery',integracion:'integration',instalacion:'installation',hospitales:'hospitals',mantenimiento:'maintenance',
   españa:'spain',espana:'spain',japon:'japan',alemania:'germany',reino:'united',unido:'kingdom',casos:'cases',seguridad:'safety',riesgo:'risk',opiniones:'experience',
   proveedores:'suppliers',pruebas:'testing',repuestos:'parts',evidencia:'evidence',uso:'use',recompra:'repurchase'
 };
 const limit=8;
 let matches=[],offset=0;
 function page(){
   const list=matches.slice(offset,offset+limit);
   count.textContent=matches.length?fmt(offset+1)+'–'+fmt(offset+list.length)+' of '+fmt(matches.length)+' matching entries':'No matches. Try a shorter term or change the source.';
   body.innerHTML=list.map(({r})=>{
     const [kind,title,by,path]=rows[r.i],pos=path.indexOf('#'),slug=path.slice(0,pos);
     if(!/^[a-z-]*$/.test(slug)||pos<0)return '';
     const ref=(slug?slug+'/':'')+(location.protocol==='file:'?'index.html':'')+path.slice(pos);
     return `<a class="ir-match" href="${e(ref)}"><span class="ir-k">${e(kind)}</span><div><b>${e(title)}</b><p>${e(by)}</p></div><i aria-hidden="true">↗</i></a>`;
   }).join('');
   pages.hidden=matches.length<=limit;
   pages.innerHTML=pages.hidden?'':`<button class="ir-btn" type="button" ${offset?'':'disabled'}>← Previous</button><span>${offset/limit+1} / ${Math.ceil(matches.length/limit)}</span><button class="ir-btn" type="button" ${offset+limit<matches.length?'':'disabled'}>Next →</button>`;
   all('button',pages).forEach((b,i)=>b.onclick=()=>{offset+=(i?1:-1)*limit;page();body.querySelector('a')?.focus({preventScroll:true});count.scrollIntoView({block:'start'})});
 }
 function search(){
   const original=n(input.value).slice(0,200),kind=select.value;
   link.hidden=true;
   if(!kind&&!original){count.textContent='';pages.hidden=true;body.replaceChildren();return}
   if(!index){start();return}
   const params=new URLSearchParams({find:input.value.slice(0,200).trim()});
   if(kind)params.set('group',kind);
   link.href='#'+params;link.hidden=false;
   const words=original.split(' ').filter(Boolean).map(w=>aliases[w]?[w,aliases[w]]:[w]);
   const whole=/^(?:x|5|xi|si|sp|ion|irs|ir|us|uk|eu|10|q|k|4)$/;
   const found=(text,w)=>whole.test(w)?(' '+text+' ').includes(' '+w+' '):text.includes(w);
   matches=[];offset=0;
   for(const r of index){
     if(kind&&kind!==r.g)continue;
     let score=0,ok=true;
     for(const alts of words){
       let best=0;
       for(const w of alts){
         const points=found(r.title,w)?12:found(r.by,w)?7:found(r.text,w)?1:0;
         if(points>best)best=points;
       }
       if(!best){ok=false;break}
       score+=best;
     }
     if(!ok)continue;
     if(original&&r.title===original)score+=50;
     else if(original&&r.title.includes(original))score+=10;
     if(original&&r.by.includes(original))score+=4;
     matches.push({r,score});
   }
   matches.sort((a,b)=>b.score-a.score||a.r.order-b.r.order||a.r.i-b.r.i);
   page();
 }
 input.oninput=select.onchange=search;
 one('#find-clear').onclick=()=>{input.value='';select.value='';search();input.focus()};
 for(const b of all('[data-term]'))b.onclick=()=>{input.value=b.dataset.term;select.value='';search();input.focus()};
 input.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();one('a',body)?.focus()}});
 window.addEventListener('pageshow',search);
 box.addEventListener('focusin',start);
 box.addEventListener('pointerdown',start);
 function locate(){
   const params=new URLSearchParams(location.hash.slice(1));
   if(!params.has('find'))return;
   if(location.hash!=='#find'){
     input.value=params.get('find').slice(0,200);
     select.value=params.get('group')||'';
     if(select.selectedIndex<0)select.value='';
     search();
     box.scrollIntoView({block:'start'});
   }
   input.focus({preventScroll:true});start();
 }
 window.addEventListener('hashchange',locate);search();locate();
})();
