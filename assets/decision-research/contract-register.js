(function(D){'use strict';
const {one,all,esc:e,fmt:f,norm,url,save,exportCSV,table,numbers,renderList}=window.ResearchUI;
const flat=a=>a.map(v=>Array.isArray(v)?v.join(' | '):v);
const euSource=x=>'https://ted.europa.eu/en/notice/-/detail/'+x[0];
const usSource=x=>'https://www.usaspending.gov/award/'+x[14]+'/';
const val=(v,unit)=>v==null?'Not returned':e(unit)+' '+f(+v,2);
const money=n=>n==null?'Not reported':'$'+f(n/100,2);
const cash=n=>n==null?'':(n/100).toFixed(2);
const euFormat=x=>x[9]==null?'Missing':+x[9]<=1?'Zero or nominal':'Above one unit';
const reasons={'all-rej':'All withdrawn or inadmissible','chan-need':'Needs changed','ins-fund':'Insufficient funds','no-rece':'No submissions','one-admis':'Only one admissible submission','other':'Other','tch-pr-error':'Technical or procedural errors'};
const groups=new Map();
for(const x of D.european)if(x[13])groups.set(x[13],(groups.get(x[13])||0)+1);
const reason=x=>x[21].map(c=>reasons[c]||c).join(' · ');
const clear=(key,term)=>{
 const bar=one('[data-search="'+key+'"]'),input=one('input',bar);
 for(const s of all('select',bar))s.selectedIndex=0;
 input.value=term;input.dispatchEvent(new Event('input'));
 bar.scrollIntoView({block:'start'});input.focus({preventScroll:true});
};
renderList('ted',{items:D.european,fields:[r=>r[2],r=>r[3],r=>r[20],r=>r[7],r=>r[8],r=>r[1].slice(0,4),euFormat],
 hay:x=>flat(x).join(' ')+' '+reason(x),size:7,exactId:x=>x[0],plural:'notice records',
 view:rows=>rows.map(x=>`<article class="ir-hit"><p class="ir-k">${e(x[1]+' · '+x[2]+' · '+x[3]+' · '+x[0])}</p>
 <h3>${e(x[4])}</h3><p lang="und">${e(x[5])}</p>
 <p><strong>${e(x[20])}</strong>${x[6]?' · '+e(x[6]):''}${reason(x)?'<br>Non-award reason in the notice · '+e(reason(x)):''}</p>
 <p>Result field · ${val(x[9],x[10])} · Estimate · ${val(x[11],x[12])}</p>
 <p class="ir-fine">${e([x[14],x[15].length?'Conclusion dates '+x[15].join(', '):'',x[22]?'Term field '+x[22]:'',x[16],x[23]].filter(Boolean).join(' · '))}</p>
 <p class="ir-fine">${e([...x[7],...x[8]].join(' · '))}${!x[19]?' · No structured procedure description here':''}</p>
 <div class="ir-refs">${url(euSource(x),'TED · '+x[0])}${x[13]?'<button type="button" class="ir-btn" data-procedure="'+e(x[13])+'">Same procedure ('+groups.get(x[13])+')</button>':''}</div>
 </article>`).join(''),
 hook:rows=>{
  const id=rows.filter(x=>x[13]);
  one('#ir-eu-counts').innerHTML=numbers([[f(new Set(id.map(x=>x[13])).size),'Procedure IDs',f(rows.length-id.length)+' notices without an ID'],[f(rows.filter(r=>r[3]==='Result').length),'Results','Stage, regardless of award'],[f(rows.filter(r=>r[20]==='Closed without winner').length),'Closed without winner','Mixed lots kept separate']]);
  for(const a of all('[data-procedure]'))a.onclick=()=>clear('ted',a.dataset.procedure);
 },
 download:rows=>exportCSV('whyhumanoid-european-notices.csv',[D.eHeader,...rows.map(x=>[...flat(x),euSource(x)])])
});
const outlay=x=>x[5]==null?'Missing':x[5]===0?'Zero':'Non-zero';
renderList('usa',{items:D.us,fields:[x=>D.agent[x[2]],x=>x[3],x=>x[8],x=>x[9],x=>x[1].slice(0,4),outlay,x=>x[6]||'Missing'],
 hay:x=>flat(x).join(' ')+' '+D.agent[x[2]]+' LLNKWMBRNH69 Intuitive Surgical Inc',size:10,exactId:x=>x[14],plural:'federal award records',
 view:rows=>table(['Award','Base date','Type and place field','Description signals','Obligation','Outlays'],rows.map(r=>[
 url(usSource(r),r[0])+'<br><small>'+e(D.agent[r[2]])+'</small>',e(r[1]),e(r[3])+'<br><small>'+e([r[6],r[7],r[10]?'PSC '+r[10]:''].filter(Boolean).join(' · '))+'</small>',
 e(r[8].join(' · '))+'<br><small>'+e(r[9].join(' · '))+'</small>',money(r[4]),money(r[5])]),'USD · award-level amounts at the data cut, covering the life of each award'),
 hook:rows=>{one('#ir-us-counts').innerHTML=numbers([[f(rows.length),'Federal awards','Full identifiers in selection'],[money(rows.reduce((s,x)=>s+x[4],0)),'Recorded obligations','All items · cumulative on selected awards'],[f(rows.filter(r=>r[5]==null).length),'Missing outlay field','Retained as unknown']])},
 download:rows=>exportCSV('whyhumanoid-usa-contracts.csv',[D.uHeader,...rows.map(x=>[...x.slice(0,4),cash(x[4]),cash(x[5]),...flat(x).slice(6),'LLNKWMBRNH69','Intuitive Surgical Inc',usSource(x)])])
});

const register=D.distributor.records;
const amount=(r,n)=>r[n]==null?'':e(r[n+1])+' '+f(+r[n],2);
const months=(r,n)=>r[n]==null?'':f(r[n])+' months';
const longName=r=>r[3]==='Undisclosed'||r[3]==='Multiple markets'?null:r[4];
const counts=new Map();
for(const x of register)if(longName(x))counts.set(x[4],1+(counts.get(x[4])||0));
renderList('distributor',{
 items:register,fields:[r=>r[3],r=>r[5],r=>r[6],r=>r[1].slice(0,4),r=>r[13],r=>r[14],r=>r[9]],
 hay:r=>r.slice(0,-1).join(' ')+' Synektik ESPI',exactId:r=>r[0],plural:'disclosures',exactGroup:r=>r[4],size:6,
 view:rows=>rows.map(r=>`<article class="ir-hit"><p class="ir-k">${e(r[1]+' · '+r[3]+' · ESPI '+r[2])}</p>
 <h3>${e(r[4])}</h3>
 <p><strong>${e([r[5],r[6]].join(' · '))}</strong></p><p>${r[8]==null?e(r[7]):[amount(r,8),amount(r,10)].filter(Boolean).join(' + ')+' net · '+e(r[7])}</p>
 ${r[12]?`<p>Delivery or performance · ${e(r[12])} · ${e(r[13])}</p>`:''}
 <p class="ir-fine">${[r[14]?'Warranty · '+months(r,14):'',r[15]?'Supply or lease · '+months(r,15):'',r[16]==='Mentioned'?'Training mentioned':''].filter(Boolean).join(' / ')}</p>
 ${r[17]?`<p>${e(r[17])}</p>`:''}
 <div class="ir-refs">${url(r[18],'Synektik · original PDF')}${counts.get(r[4])>1?`<button class="ir-btn" data-purchaser="${e(r[4])}" type="button">Same buyer label (${counts.get(r[4])})</button>`:''}</div></article>`).join(''),
 hook:rows=>{
   one('#ir-dealer-count').innerHTML=numbers([[f(rows.filter(r=>r[8]!=null).length),'With a value','Including bids or repeated amounts'],[f(rows.filter(r=>r[13]==='Hospital request').length),'Hospital starts clock','Delivery request required'],[f(rows.filter(r=>r[14]!=null).length),'Warranty periods','Check the acceptance date']]);
   for(const a of all('[data-purchaser]'))a.onclick=()=>clear('distributor','='+a.dataset.purchaser);
 },download:rows=>exportCSV('whyhumanoid-distributor-reports.csv',[D.distributor.header,...rows])
});
})(window.irData.purchasing);
