// Progressive enhancement: profiles and sources remain readable without JavaScript.
(()=>{
const section=document.getElementById('data-supply'),form=section?.querySelector('[data-supply-filters]');if(!form)return;
const cards=[...section.querySelectorAll('[data-supply-provider]')],count=section.querySelector('[data-supply-count]'),empty=section.querySelector('[data-supply-empty]');
function filter(){const data=new FormData(form),words=String(data.get('q')??'').toLowerCase().trim().split(/\s+/).filter(Boolean);let n=0;for(const card of cards){const matches=words.every(word=>card.dataset.search.includes(word))&&['service_modes','capture_methods','signals'].every(key=>!data.get(key)||card.getAttribute('data-'+key).split(' ').includes(data.get(key)));card.hidden=!matches;if(matches)n++;}count.textContent=`${n} of ${cards.length} providers. Open a profile for sources and known gaps.`;empty.hidden=n!==0;}
form.hidden=false;form.addEventListener('input',filter);form.addEventListener('change',filter);form.addEventListener('submit',e=>e.preventDefault());form.addEventListener('reset',()=>setTimeout(filter,0));filter();
})();
