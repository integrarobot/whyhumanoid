const $=id=>document.getElementById(id);
const articles=[...document.querySelectorAll('article')];
const picks=articles.map(a=>a.querySelector('.pick'));
const filters=[$('category'),$('market'),$('risks'),$('type')];
const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function filter(){
 const [category,market,risk,type]=filters.map(i=>i.value);
 const words=fold($('search').value.trim()).split(/\s+/);
 let n=0;
 for(const a of articles){
  const d=a.dataset;
  a.hidden=!!((category&&!d.cat.split('|').includes(category))||(market&&d.market!==market)||
   (risk&&!d.risk.split('|').includes(risk))||(type&&d.kind!==type)||
   ($('priced').checked&&d.priced!=='1')||(!$('plans').checked&&d.kind==='Service plan')||
   !words.every(w=>fold(d.search).includes(w)));
  if(!a.hidden)n++;
 }
 $('result').textContent=n+' of '+articles.length+' records';
 $('empty').hidden=!!n;
}
function reset(){
 for(const i of filters)i.value='';
 $('priced').checked=false;
 $('plans').checked=true;
 $('search').value='';
 filter();
}
function update(){
 const n=picks.filter(i=>i.checked).length;
 for(const i of picks)i.disabled=!i.checked&&n>=3;
 $('compare').textContent='Compare ('+n+')';
 $('compare').disabled=n<2;
 $('resetpicks').hidden=n===0;
}
function clearPicks(){
 for(const i of picks)i.checked=false;
 $('comparison').close();
 update();
}
function compare(){
 const chosen=articles.filter((a,i)=>picks[i].checked);
 const table=document.createElement('table');
 const header=table.createTHead().insertRow();
 function th(row,label,scope){
  const cell=document.createElement('th');
  cell.scope=scope;
  cell.textContent=label;
  row.append(cell);
 }
 th(header,'Field','col');
 for(const a of chosen)th(header,a.querySelector('summary b').textContent,'col');
 const body=table.createTBody();
 const labels=[...chosen[0].querySelectorAll('dt')];
 labels.forEach((dt,i)=>{
  if(i===0)return;
  const tr=body.insertRow();
  th(tr,dt.textContent,'row');
  for(const a of chosen)tr.insertCell().textContent=a.querySelectorAll('dd')[i].textContent;
 });
 const tr=body.insertRow();
 th(tr,'Evidence','row');
 for(const a of chosen)tr.insertCell().append(a.querySelector('.body a').cloneNode(true));
 $('matrix').replaceChildren(table);
 $('comparison').showModal();
 $('comparison').scrollTop=0;
 $('matrix').scrollLeft=0;
}
function reveal(){
 const a=$(location.hash.slice(1));
 if(!a||a.tagName!=='ARTICLE')return;
 if(a.hidden)reset();
 a.querySelector('details').open=true;
 a.scrollIntoView({block:'start'});
}
for(const i of [...filters,$('search'),$('priced'),$('plans')])i.addEventListener('input',filter);
for(const i of picks)i.addEventListener('change',update);
$('clear').onclick=reset;
$('compare').onclick=compare;
$('close').onclick=()=>$('comparison').close();
$('unpick').onclick=$('resetpicks').onclick=clearPicks;
window.addEventListener('hashchange',reveal);
document.querySelectorAll('[data-open],.perma').forEach(a=>a.addEventListener('click',()=>{if(location.hash===a.hash)reveal()}));
document.body.classList.add('ready');
filter();
update();
reveal();
