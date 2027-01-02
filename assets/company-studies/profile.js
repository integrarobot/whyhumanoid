/* Native section links work without scripts. Reveal linked content and expand it for print. */
(() => {
 'use strict';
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
