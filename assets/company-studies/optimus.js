/* Enhance the static registers in place. No network, persistence or telemetry. */
(() => {
 'use strict';
 const normal=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff]+/g,' ').trim();
 const matches=q=>{
   const words=normal(q).split(/\s+/).filter(Boolean);
   return text=>words.every(w=>text.includes(w));
 };
 for(const form of document.querySelectorAll('[data-filter]')){
   const list=document.getElementById(form.dataset.filter);
   const all=[...list.children].map(node=>[node,normal(node.textContent+' '+node.dataset.group+' '+node.id)]);
   const input=form.querySelector('input'),choice=form.querySelector('select'),status=form.querySelector('[role=status]');
   function apply(){
     const ok=matches(input.value);
     let n=0;
     for(const [row,terms] of all){
       row.hidden=Boolean(choice?.value&&choice.value!==row.dataset.group)||!ok(terms);
       if(!row.hidden)n++;
     }
     status.textContent=n?n+' of '+all.length:'No match. Try a shorter term or clear the filter.';
   }
   function clear(){input.value='';if(choice)choice.value='';apply();}
   input.addEventListener('input',apply);
   choice?.addEventListener('change',apply);
   form.querySelector('button').addEventListener('click',()=>{clear();input.focus();});
   window.addEventListener('hashchange',()=>{
     const dest=document.getElementById(location.hash.slice(1));
     if(dest?.hidden&&list.contains(dest)){clear();dest.scrollIntoView();}
   });
   form.hidden=false;apply();
 }
 const box=document.querySelector('.ot-lookup');
 if(!box||!window.OptimusIndex)return;
 const rows=window.OptimusIndex.map(([kind,title,desc,path])=>({kind,title,desc,path,terms:normal([kind,title,desc,path.split('#').at(-1)].join(' '))}));
 const input=box.querySelector('input'),clear=box.querySelector('button'),hits=document.getElementById('ot-hits'),notice=document.querySelector('.ot-notice');
 function draw(){
   const q=input.value.trim(),match=matches(q);
   const filtered=q?rows.filter(row=>match(row.terms)):[];
   hits.replaceChildren();hits.hidden=!filtered.length;
   notice.textContent=!q?'':filtered.length?filtered.length+' matching entries':'No matches. Try a different task, date or site.';
   for(const {kind,title,desc,path} of filtered){
     const li=document.createElement('li'),a=document.createElement('a'),by=document.createElement('span'),p=document.createElement('p');
     a.href=location.protocol==='file:'?'../../'+path.slice(1).replace(/\/(?=#|$)/,'/index.html'):path;
     by.textContent=kind;a.textContent=title;p.textContent=desc;li.append(by,a,p);hits.append(li);
   }
 }
 box.hidden=false;
 input.addEventListener('input',draw);
 clear.addEventListener('click',()=>{input.value='';draw();input.focus();});
 draw();
})();
