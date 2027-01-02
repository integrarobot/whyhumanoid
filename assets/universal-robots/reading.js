/* Keep direct links reachable through active filters and small tables readable on a phone. */
(function(){
 'use strict';
 const {one,all}=window.ResearchUI,article=one('.ir.ur');
 function recover(){
   const target=document.getElementById(location.hash.slice(1));
   if(!target?.matches('details[data-record][hidden]'))return;
   const key=target.closest('[data-cards]').dataset.cards;
   one('[data-search="'+key+'"] [data-reset]',article).click();
   target.open=true;
   target.scrollIntoView({block:'start'});
   one('summary',target).focus({preventScroll:true});
 }
 window.addEventListener('hashchange',recover);
 function enhance(){
  all('table.ir-t:not([data-readable])',article).forEach(t=>{
   const heads=all('thead th',t);
   if(!heads.length)return;
   t.dataset.readable='true';
   t.setAttribute('role','table');
   all('thead,tbody',t).forEach(e=>e.setAttribute('role','rowgroup'));
   all('tr',t).forEach(e=>e.setAttribute('role','row'));
   heads.forEach(e=>e.setAttribute('role','columnheader'));
   all('tbody tr',t).forEach(row=>Array.from(row.cells).forEach((td,i)=>{
    td.setAttribute('role',i?'cell':'rowheader');
    if(!i)return;
    const label=document.createElement('span');
    label.className='ur-col';
    label.setAttribute('aria-hidden','true');
    label.textContent=heads[i].textContent;
    td.prepend(label);
   }));
  });
 }
 enhance();
 if(one('.ur-panel',article))new MutationObserver(enhance).observe(one('.ur-panel',article),{subtree:true,childList:true});
})();
