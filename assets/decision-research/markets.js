/* Search the local country crosswalk and the two independent public registers. */
(function(G,U){
 'use strict';
 const {one,all,esc:e,url,exportCSV,table,numbers,renderList,fmt:f}=U;
 const links=k=>one('[data-markets-link="'+k+'"]').getAttribute('href');
 const hospital=links('hospitals'),procurement=links('procurement');
 const a=(href,text)=>`<a href="${e(href)}">${e(text)} ↗</a>`;
 const pick=(chapter,k,index,value,txt)=>a(chapter+'#lookup='+k+'&q=&f'+index+'='+encodeURIComponent(value),txt);
 const open=(topic,name,heading,detail)=>`<details class="ir-detail"><summary><span>${e(topic)}</span><b>${e(name)}</b></summary><div class="ir-in"><p>${e(heading)}</p>${detail}</div></details>`;
 const countryCard=o=>{
  const [name,n,sites,dv,repeat,ion,both,hist,leads,rows,studies,ted,dis,cost,training]=o.row;
  const refs=[];
  if(n)refs.push(pick(hospital,'field',0,name,n+' observations'));
  if(sites)refs.push(pick(hospital,'facilities',0,name,sites+' named sites'));
  if(leads)refs.push(pick(hospital,'leads',0,name,leads+' directory entries'));
  if(studies)refs.push(pick(hospital,'trials',3,o.trialName,studies+' studies · '+rows+' locations'));
  if(ted)refs.push(pick(procurement,'ted',0,name,ted+' TED notices'));
  if(dis)refs.push(pick(procurement,'distributor',0,name,dis+' distributor reports'));
  if(name==='United States')refs.push(a(procurement+'#us-search','Federal contracts'),a(hospital+'#payments','Institutional transfers'));
  if(name==='Japan')refs.push(a('#japan','Training network'),a('#isesaki','Isesaki volume'));
  if(name==='South Korea')refs.push(a('#korea','HIRA survey'),a('#registered','Registered institutions'));
  if(name==='Poland')refs.push(a(procurement+'#poland','New programmes'));
  if(name==='United Kingdom')refs.push(a(hospital+'#forth','Forth Valley'),a(hospital+'#paid','Liverpool costs'));
  if(name==='Spain')refs.push(a(hospital+'#valdecilla','Signed contract'));
  const child=(title,links)=>links.length?open(links.length+' links',title,'Follow the underlying sources and dates.',`<div class="ir-refs">${links.join('')}</div>`):'';
  return `<article class="ir-market-card"><div class="ir-market-label"><h3>${e(name)}</h3><a href="#lookup=markets&amp;q=%23${e(o.id)}">Isolate ↗</a></div>
  <div class="ir-refs">${refs.join('')}</div>${n?`<p>${sites?`Of ${sites} named site profiles, ${dv} report da Vinci use, including ${repeat} with repeat use or expansion. ${ion} report Ion use. ${both} report both. Cost or funding appears for ${cost} sites and training for ${training}.`:'The reviewed material covers broader entities. No named site has been classified here.'}</p>`:'<p>Procurement references only. No reviewed hospital observation in this edition.</p>'}
  ${child('Follow the programmes',o.histories.map(([id,n])=>a(hospital+'#history-'+id,n)))}
  ${child('Open a site profile',o.facilities.map(([id,n])=>a(hospital+'#lookup=facilities&q=%23'+id,n)))}</article>`;
 };
 renderList('markets',{items:G.markets,fields:[r=>r.row[0],r=>r.signals],exactId:x=>x.id,hay:x=>[x.row[0],x.keywords,x.trialName,...x.histories.map(r=>r[1])].join(' '),size:5,plural:'markets',
  view:rows=>rows.map(countryCard).join(''),download:rs=>exportCSV('whyhumanoid-market-coverage.csv',[G.marketHeader,...rs.map(x=>x.row)])});
 const kHeader=['Year · record','Institution · search label','Region · district','Mapped device','Quantity','Original model and permit'];
 function kSummary(rs){
   const el=one('#kr-summary');el.hidden=!rs.length;if(!rs.length)return;
   const period=[...new Set(rs.map(r=>r[1]))].sort().reverse();
   const n=new Set(rs.map(r=>r[0])).size;
   const counts=period.map(y=>{
    const rows=rs.filter(r=>r[1]===y);
    return [y,new Set(rows.map(r=>r[0])).size,rows.length,rows.reduce((s,r)=>s+r[11],0),rows.filter(x=>x[14]==='Permit only').reduce((s,r)=>s+r[11],0)];
   });
   el.innerHTML=table(['Year end','Institutions','Records','Units','Of which inferred'],counts,period.length===1?'Stock at one date · current filters':'Annual cutoffs · never add devices across years')+
    (n===1?'':`<p class="ir-fine">${f(n)} local reference groups across the selection. A reporting identifier can change between years.</p>`);
 }
 renderList('korea',{items:G.krRows,fields:[r=>r[1],r=>r[5],r=>'da Vinci '+r[10],r=>r[8],r=>r[14]],exactId:r=>r[0],size:12,plural:'equipment rows',hook:kSummary,
  hay:r=>[...r,'da Vinci '+r[10]].join(' '),
  view:rs=>table(kHeader,rs.map(([k,y,line,name,alias,reg,province,town,type,,model,n,source,permit,method])=>[
   a('#lookup=korea&q=%23'+k,k)+'<br>'+y+' · '+line,
   `<span lang="ko">${e(name)}</span><br>${e(alias)}`,`${e(reg)}<br><span lang="ko">${e(province)} · ${e(town)}</span><br>${e(type)}`,
   'da Vinci '+e(model)+(method==='Permit only'?'<br><b class="ir-state">Inferred</b>':''),n,e(source)+'<br>'+url(G.krLink,permit)
  ]),'Click a group code to see all available dates. The permit links to the HIRA dataset.'),
  download:rs=>exportCSV('whyhumanoid-korea-registered.csv',[[...G.krHeader,'Source','Category'],...rs.map(r=>[...r,G.krLink,'D21900'])])});
 renderList('jua',{items:G.jpRows,fields:[r=>r[2],r=>r[3],r=>r[6]],exactId:r=>r[0],size:10,plural:'training references',
  hay:r=>r.flat(2).join(' ')+(r[0]==='jua-2025-015'?' Gunma':''),view:rs=>table(['Region · folder','Programme document','Text screen','Check pages'],rs.map(([k,n,rg,yr,pg,match,hits,u,v])=>[
   url(v,rg)+'<br>'+e(yr),`<span lang="ja">${url(u,n)}</span><br>${e(k)} · ${pg} pages`,hits.map(e).join('<br>'),(match.length?match.map(p=>url(u+'#page='+p,'p. '+p)).join(' · '):'None flagged')+(k==='jua-2025-015'?'<br>'+a('#japan','Read Gunma checks'):'')
  ]),'Text clues are discovery aids. The year is taken from the URL.'),
  download:rs=>exportCSV('whyhumanoid-jua-references.csv',[['Key','Programme','Region','URL folder','PDF pages','Flagged pages','Text clues','PDF','Listing'],...rs.map(r=>r.map(v=>Array.isArray(v)?v.join(' | '):v))])});
})(window.irData.geo,window.ResearchUI);
