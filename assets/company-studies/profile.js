/* Native links and disclosures work without script. Add keyboard dismissal,
 * reliable deep linking into disclosures and a complete print version. */
(() => {
 'use strict';
 const menu=document.querySelector('#ir-top .cs-directory');
 if(menu){
   const close=e=>{if(!menu.contains(e.target)||(e.type==='click'&&e.target.closest('a')))menu.open=false;};
   document.addEventListener('click',close);
   document.addEventListener('focusin',close);
   menu.addEventListener('keydown',e=>{
     if(e.key==='Escape' && menu.open){
       menu.open=false;
       menu.querySelector('summary').focus();
     }
   });
 }
 function reveal(){
   let id;
   try{id=decodeURIComponent(location.hash.slice(1));}catch{return;}
   const target=id && document.getElementById(id);
   if(!target)return;
   let fold=target.closest('details.cs-fold'),changed=false;
   while(fold){
     if(!fold.open){fold.open=true;changed=true;}
     fold=fold.parentElement?.closest('details.cs-fold');
   }
   if(changed)target.scrollIntoView({block:'start'});
 }
 reveal();
 window.addEventListener('hashchange',reveal);
 let closed=[];
 window.addEventListener('beforeprint',()=>{
   closed=[...document.querySelectorAll('details.cs-fold:not([open])')];
   closed.forEach(d=>d.open=true);
 });
 window.addEventListener('afterprint',()=>{closed.forEach(d=>d.open=false);closed=[];});
})();
