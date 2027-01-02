(function(){
 const {one,all,esc,fmt,norm,url,save,exportCSV,sec,table,numbers,renderList}=window.ResearchUI;
 const D=window.irData;
 const wrap=html=>'<div class="ir-list">'+html.join('')+'</div>';
 const hit=(k,t,l,detail,extra='')=>`<article class="ir-hit"><p class="ir-k">${esc(k)}</p>${url(l,t)}<p>${esc(detail)}</p>${extra}</article>`;
 if(D.pubmed){
  const m=D.pubmed,terms=t=>t[7].map(k=>m.filters[k]),index=t=>t[4]?.slice(0,4)||'Unspecified';
  const topics=t=>t[9].length?t[9].map(n=>m.topics[n]):['No title topic'];
  const pub=t=>'https://pubmed.ncbi.nlm.nih.gov/'+t[0]+'/';
  const mainType=t=>t[5].filter(x=>x!=='Journal Article').slice(0,3).join(' · ')||t[5][0]||'Type unspecified';
  const flags=t=>t[10]==='No alert detected'?'':`<p class="ir-flag">${esc(t[10])} · ${t[10]==='Retracted Publication'?'Exclude this paper from decisions.':'Check the linked record before use.'}</p>`;
  renderList('papers',{items:m.records,fields:[topics,t=>t[5],terms,index,t=>t[8],t=>t[10]],hay:t=>[...t.slice(0,7),...terms(t),...topics(t),t[10]].join(' '),plural:'PubMed references',size:10,
    view:rows=>wrap(rows.map(t=>`<article class="ir-hit"><p class="ir-k">PMID ${esc(t[0])} · ${esc(t[2])} · ${esc(t[3])}</p>${flags(t)}${url(pub(t),t[1])}
    <p>${esc(mainType(t))}</p><small>${esc(topics(t).join(' · '))}</small><small>${esc(terms(t).join(' · '))} · ${esc(t[8].join(', '))} · Index entry ${esc(t[4]||'unspecified')}</small>${t[6]?`<small>${url('https://doi.org/'+t[6],t[6])}</small>`:''}</article>`)),
    download:rs=>exportCSV('pubmed-intuitive-references.csv',[['PMID','Title','Journal or publisher','Reported date','Index entry','Publication types','DOI','Matched queries','Languages','Title topics','Record check','Record URL','Source and coverage'],...rs.map(t=>[...t.slice(0,5),t[5].join(' | '),t[6],terms(t).join(' | '),t[8].join(' | '),topics(t).join(' | '),t[10],pub(t),'NLM PubMed snapshot 2026-12-29. May be outdated. No NLM endorsement.'])])});
 }
 if(D.parts){
  const d=D.parts,codes=new Set(d.catalog.map(x=>x[2])),models=new Map();
  for(const a of d.udi){if(!models.has(a[1]))models.set(a[1],[]);models.get(a[1]).push(a)}
  const check=a=>a[8].includes('Hold.')?'Hold for clarification':a[4]==='Training only'?'Training only':models.has(a[2])?'US model string found':'No exact US model match';
  const reg=a=>'https://accessgudid.nlm.nih.gov/devices/'+a[0];
  const printed=a=>d.urls[a[0]]+'#page='+a[1];
  renderList('parts',{items:d.catalog,fields:[a=>a[0],a=>a[4],check,a=>a[7]||'Not used here'],plural:'catalogue entries',size:10,
    hay:a=>[...a,check(a),...(models.get(a[2])||[]).map(r=>r[0])].join(' '),
    view:rows=>table(['Printed code','Item','Catalogue','Box size','Listed counting basis','Review'],rows.map(a=>[
     esc(a[2]),esc(a[3])+'<br><small>'+esc(a[4])+'</small>',url(printed(a),a[0]+' p. '+a[1]),a[5]??'n/a',a[6]==null?'n/a':a[6]+' '+esc(a[7]),esc(a[8]||check(a))+
     (models.has(a[2])?'<br>'+models.get(a[2]).map(r=>url(reg(r),r[0])).join('<br>'):'')]),'Reference only · use the local instructions and current quotation'),
    download:rows=>exportCSV('intuitive-catalogue-index.csv',[['Catalogue','Page','Printed item code','Item','Category','Box quantity','Listed quantity','Unit','Flags','Review','US model matches','Source'],...rows.map(a=>[...a,check(a),(models.get(a[2])||[]).map(b=>b[0]).join(' | '),printed(a)])])});
  const use=r=>r[5]==='true'?'Marked single use':r[5]==='false'?'Flag is false':'Unspecified';
  const same=r=>codes.has(r[1])?'Matching code':'No catalogue match';
  renderList('udi',{items:d.udi,fields:[a=>a[4],use,same],plural:'device identifiers',size:10,
   view:rows=>table(['Primary DI','Model','Device and brand','Single use field','Distribution','Version date'],rows.map(r=>[
    url(reg(r),r[0]),esc(r[1]),esc(r[3])+(r[2]?'<br><small>'+esc(r[2])+'</small>':''),esc(use(r)),esc(r[4]),esc(r[6])]),'US identifier record · read the label before interpreting a flag'),
   download:rows=>exportCSV('intuitive-udi.csv',[['Primary DI','Model','Brand','Description','Distribution','Single use field','Version date','Product codes','Catalogue overlap','Source'],...rows.map(r=>[...r.slice(0,7),r[7].join(' | '),same(r),reg(r)])])});
 }
 if(D.operating){
  const c=D.operating,sel=one('#op-metric'),period=one('#op-period'),body=one('#op-readout');
  const keys=Object.keys(c.labels),groups={};
  for(const [k,[group,label]] of Object.entries(c.labels)){
   if(!groups[group]){const v=document.createElement('optgroup');v.label=group;sel.append(v);groups[group]=v}
   groups[group].append(new Option(label,k));
  }
  c.periods.forEach((s,i)=>period.add(new Option(s,String(i))));
  sel.value='placed';period.value='10';one('#ir-operating .ir-tools').hidden=false;
  const line=k=>[...c.labels[k].slice(0,3),c.source+'#page='+c.page[k],...c.values[k]];
  const header=['Topic','Measure','Unit','Source page',...c.periods];
  one('#op-save').onclick=()=>exportCSV('isrg-'+sel.value+'-2024-2026.csv',[header,line(sel.value)]);
  one('#op-all').onclick=()=>exportCSV('isrg-operating-measures.csv',[header,...keys.map(line)]);
  function paint(){
   const i=+period.value,k=sel.value,[topic,measure,unit,d]=c.labels[k],v=c.values[k];
   const before=i<11&&i>=4?i-4:i===12?11:null;
   const prior=i>0&&i<11?i-1:null;
   const change=(n,m,unit)=>unit==='%'?fmt(n-m,1)+' pp':m>0?fmt((n/m-1)*100,1)+'%':'n/a';
   const by=before!=null?change(v[i],v[before],unit):'n/a',toPrior=prior!=null?change(v[i],v[prior],unit):'n/a';
   const series=v.map((n,j)=>[c.periods[j],fmt(n,d),j>=4&&j<11?change(n,v[j-4],unit):j===12?change(n,v[11],unit):'n/a']);
   const group=keys.filter(m=>c.labels[m][0]===topic);
   body.innerHTML=`<div class="ir-result"><p class="ir-k">${esc(topic)} · ${esc(c.periods[i])}</p><h3>${esc(measure)}</h3>${numbers([[fmt(v[i],d),unit,'Selected value'],[by,'Year on year',before!=null?'Compared with '+c.periods[before]:'No matched period'],[toPrior,'Quarter on quarter',prior!=null?'Compared with '+c.periods[prior]:'No matched quarter']])}
    ${table(['Measure','Unit',c.periods[i],before!==null?c.periods[before]:'Prior year','Change'],group.map(m=>[m===k?'<b class="ir-state">'+esc(c.labels[m][1])+'</b>':esc(c.labels[m][1]),esc(c.labels[m][2]),fmt(c.values[m][i],c.labels[m][3]),before==null?'n/a':fmt(c.values[m][before],c.labels[m][3]),before==null?'n/a':change(c.values[m][i],c.values[m][before],c.labels[m][2])]),topic+' · selected period and prior year','numeric')}
    <details class="ir-detail"><summary><span>History</span><b>${esc(measure)} across all 14 periods</b></summary><div class="ir-in">${table(['Period',esc(unit),'Change vs prior year'],series.reverse(),'Quarterly, annual and year-to-date observations','numeric')}</div></details>
    <div class="ir-refs">${url(c.source+'#page='+c.page[k],'See issuer table · page '+c.page[k])}</div></div>`;
  }
  sel.onchange=paint;period.onchange=paint;paint();
 }
 if(D.website){
  const sections={'en-us':'United States','en-gb':'United Kingdom','fr-fr':'France','de-de':'Germany','en-in':'India','ko-kr':'South Korea','it-it':'Italy','ja-jp':'Japan','es-es':'Spain','zh-tw':'Taiwan','ventures':'Ventures'};
  const region=r=>sections[r[2]]||r[2],status=r=>r[5]?(r[3]==='Utility'?'Utility page':'Text retrieved'):'Unavailable';
  renderList('web',{items:D.website,fields:[region,x=>x[3],status],hay:r=>[...r,region(r)].join(' '),
   view:show=>wrap(show.map(r=>hit(region(r)+' · '+r[3],r[1],r[0],r[7],
    `<small>${esc(new URL(r[0]).pathname)}</small><small>${esc(status(r))} · ${r[4]?'Site date '+esc(r[4]):'No site date'}</small>${r[6].length?`<small>${esc(r[6].join(' · '))}</small>`:''}`))),
   download:rows=>exportCSV('intuitive-web-index.csv',[['URL','Title','Locale','Topic','Site date','Retrieved','Keywords','Reading note'],...rows.map(r=>[...r.slice(0,6),r[6].join(' | '),r[7]])]),plural:'addresses'});
  renderList('documents',{items:D.documents,fields:[region,x=>x[3]],hay:r=>[...r,region(r)].join(' '),size:10,
    view:rows=>wrap(rows.map(r=>hit(region(r)+' · '+r[3],r[1],r[0],r[4],'<small>'+esc(decodeURIComponent(new URL(r[0]).pathname.split('/').at(-1)))+'</small><small>'+url(r[5],'Source page')+'</small>'))),
    download:rows=>exportCSV('intuitive-linked-documents.csv',[['URL','Title','Regional page','Topic','Reading note','Linked from'],...rows]),plural:'document links'});
 }
 if(D.filings){
  const kind=r=>/^10-K/.test(r[1])?'Annual':/^10-Q/.test(r[1])?'Quarterly':/^8-K/.test(r[1])?'Current report':/^(3|4|5)(\/A)?$/.test(r[1])?'Ownership':/13G/.test(r[1])?'Beneficial ownership':/^144/.test(r[1])?'Proposed sale':/14A/.test(r[1])?'Proxy':r[1]==='ARS'?'Shareholder report':'Other';
  const actions={'1.01':'material agreement','1.05':'cybersecurity','2.01':'transaction completed','2.02':'results','2.03':'financial obligation','5.02':'director or officer','5.03':'bylaws','5.07':'shareholder vote','7.01':'Regulation FD','8.01':'other events','9.01':'exhibits'};
  const acts=r=>r[4]?.split(',').map(x=>actions[x.trim()]||x).join(', ')||'';
  const direct=r=>r[5]&&!/\.paper$/.test(r[5])?'https://www.sec.gov/Archives/edgar/data/1035267/'+r[0].replaceAll('-','')+'/'+r[5]:null;
  const meta=D.disclosures,filings=D.filings.map((r,i)=>[...r,meta.records[i]]);
  const tags=r=>r[6][1].map(n=>meta.tags[n]),folder=r=>'https://www.sec.gov/Archives/edgar/data/1035267/'+r[0].replaceAll('-','')+'/';
  const lines=r=>Object.entries(r[6][3]).map(([code,n])=>code+' × '+n).join(' · ');
  const info=r=>[lines(r),r[6][4]?r[6][4]+' derivative entries':'',r[6][5]?'10b5-1 marked':''].filter(Boolean).join(' · ');
  const extra=r=>r[6][2].map(([form,name,topics])=>'<p>'+url(folder(r)+name,form)+' '+esc(topics.map(n=>meta.tags[n]).join(' · '))+'</p>').join('');
  renderList('sec',{items:filings,fields:[kind,r=>r[1],r=>r[2].slice(0,4),tags,r=>r[6][0]],hay:r=>[...r.slice(0,6),kind(r),acts(r),...tags(r),info(r),r[6][0],...r[6][2].map(x=>x[0])].join(' '),size:12,
   view:show=>wrap(show.map(r=>`<article class="ir-hit"><p class="ir-k">${esc(r[2]+' · '+kind(r)+' · '+r[6][0])}</p>
   ${url(sec(r[0]),r[1]+' · '+r[0])}
   <p>${esc([r[3]?'Period or event '+r[3]:'',acts(r),info(r)].filter(Boolean).join(' · '))}</p>
   ${tags(r).length?'<small>'+esc(tags(r).join(' · '))+'</small>':''}
   <div class="ir-refs">${direct(r)?url(direct(r),r[5].endsWith('.txt')?'Submission text':'Primary document'):''}${url(sec(r[0]),'Complete package')}</div>
   ${r[6][2].length?'<details class="ir-reference"><summary>'+r[6][2].length+' exhibits indexed</summary>'+extra(r)+'</details>':''}</article>`)),
   download:out=>exportCSV('isrg-filings.csv',[['Accession','Form','Filing date','Report date','Items','Primary file','Index','Primary URL','Review','Subjects','Non-derivative common stock rows','Derivative rows in structured data','10b5-1 marked','Indexed exhibits'],...out.map(r=>[...r.slice(0,6),sec(r[0]),direct(r),r[6][0],tags(r).join(' | '),lines(r),kind(r)==='Ownership'&&r[6][0]==='Structured fields'?r[6][4]:'',r[6][5]?'Marked':'',r[6][2].map(x=>folder(r)+x[1]).join(' | ')])]),plural:'filings'});
 }
 if(D.regulatory){
  const d=D.regulatory;
  const recall=r=>'https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfRES/res.cfm?id='+encodeURIComponent(r[1]);
  const clearance=r=>'https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID='+encodeURIComponent(r[0]);
  renderList('recall',{items:d.recalls,fields:[r=>r[7]||'Unmatched',r=>r[5]||'Unknown',r=>r[3]?.slice(0,4)||'Unknown'],size:12,
   view:rows=>wrap(rows.map(r=>hit((r[7]||'Unmatched')+' · '+(r[5]||'Status unavailable'),r[0]+' · '+r[8],recall(r),'Event '+r[2]+' · initiated '+(r[3]||'n/a')+' · posted '+(r[4]||'n/a')+(r[6]?' · terminated '+r[6]:''),`<small>${esc(r[9].join(' · '))}</small>`))),
   hook:rs=>one('#ir-event-count').textContent=fmt(new Set(rs.map(r=>r[2])).size)+' distinct event IDs in this selection',
   download:rows=>exportCSV('intuitive-recalls-us.csv',[['Recall','FDA ID','Event','Initiation','Posted','Reported status','Termination','Class','Product (short)','Linked K numbers','Source'],...rows.map(r=>[...r.slice(0,9),r[9].join(' | '),recall(r)])]),plural:'product records'});
  renderList('pre',{items:d.premarket,fields:[r=>r[2],r=>r[3],r=>r[1]?.slice(0,4)],size:12,
   view:rows=>wrap(rows.map(r=>hit(r[1]+' · '+r[3]+' · '+r[5],r[0]+' · '+r[4],clearance(r),r[2]))),
   download:rows=>exportCSV('intuitive-premarket-us.csv',[['K number','Decision date','Decision','Product code','Name','Type','Source'],...rows.map(r=>[...r,clearance(r)])]),plural:'510(k) records'});
 }
 if(D.statements){
  const units=new Set('dv placed trade leased procedures ion ionPlaced biopsies dv5 dv5placed'.split(' '));
  const options={sales:'Revenue',gross:'Gross profit',op:'Operating income',profit:'Profit to parent',rd:'Research and development',sga:'Selling, general and administrative',cost:'Cost of revenue',tax:'Income tax expense',instruments:'Instruments and accessories',systems:'Systems revenue',service:'Service revenue',leaseRevenue:'Operating lease revenue',recurring:'Recurring revenue',grossMargin:'Gross margin',opMargin:'Operating margin',netMargin:'Net margin',recShare:'Recurring share',rdShare:'R&D intensity',eps:'Diluted earnings per share',shares:'Weighted diluted shares',stock:'Closing common shares',cfo:'Operating cash flow',capex:'Cash capital expenditure',fcf:'Simple free cash flow',fcfMargin:'Simple FCF margin',sbc:'Share-based compensation add-back',buybacks:'Repurchases, cash paid',cashAcq:'Acquisition cash, net',cash:'Cash and cash equivalents',short:'Current investments',long:'Non-current investments',liquid:'Cash and investments',inventory:'Inventory',receivable:'Trade receivables',arLease:'Sales-type leases before credit allowance',ppe:'Property, plant and equipment',goodwill:'Goodwill',assets:'Total assets',liabilities:'Total liabilities',equity:'Parent equity',dv:'da Vinci installed',placed:'da Vinci placements',procedures:'da Vinci procedures',trade:'Trade-ins / upgrades',leased:'Operating lease placements',dv5:'da Vinci 5 installed',dv5placed:'da Vinci 5 placements',ion:'Ion installed',ionPlaced:'Ion placements',biopsies:'Ion procedures'};
  const ratios={grossMargin:'gross',opMargin:'op',netMargin:'profit',recShare:'recurring',rdShare:'rd',fcfMargin:'fcf'};
  const read=(r,m)=>!r?null:ratios[m]?(r[ratios[m]]!=null&&r.sales?r[ratios[m]]/r.sales*100:null):(r[m]??null);
  const defs=m=>ratios[m]?[ratios[m],'sales']:m==='fcf'?['cfo','capex']:m==='liquid'?['cash','short','long']:m==='leaseRevenue'?['recurring','instruments','service']:[m];
  const unit=m=>units.has(m)?'count':m==='eps'?'USD per diluted share':m==='shares'||m==='stock'?'million shares':ratios[m]?'%':'USD million';
  const bar=one('#ir-finance .ir-tools'),choice=one('#fin-choice'),period=one('#fin-period'),year=one('#fin-year'),disp=one('#fin-display');
  const label=r=>String(r.year)+(r.q?' Q'+r.q:'');
  const setYears=()=>{year.innerHTML='<option value="0">All years</option>';for(const y of new Set(D.statements[period.value].map(r=>r.year)))year.add(new Option(String(y),y))};
  for(const [k,v] of Object.entries(options))choice.add(new Option(v,k));
  bar.hidden=false;setYears();
  function draw(rows,metric){
    const vals=rows.map(r=>r.value).filter(x=>x!=null);
    if(vals.length<2)return '';
    const hi=Math.max(...vals,0),lo=Math.min(...vals,0),delta=hi-lo||1,w=920,x=i=>100+(w-146)*i/(rows.length-1),y=v=>224-195*(v-lo)/delta;
    let d='',dots='',start=true,labels='';
    rows.forEach(({name,value},i)=>{
      if(value!=null){
        d+=(start?'M':'L')+x(i).toFixed(1)+' '+y(value).toFixed(1)+' ';start=false;
        dots+=`<circle cx="${x(i)}" cy="${y(value)}" r="3.8"><title>${esc(name)} · ${fmt(value,units.has(metric)?0:2)}</title></circle>`;
      }else start=true;
      if(i===rows.length-1||i%Math.ceil(rows.length/6)===0&&i<rows.length-rows.length*.1-1)labels+=`<text x="${x(i)}" y="258" text-anchor="middle">${esc(name)}</text>`;
    });
    const grid=[lo,lo+delta/2,hi].map(v=>`<path class="ir-gridline" d="M100 ${y(v)}H880"/><text x="90" y="${y(v)+5}" text-anchor="end">${fmt(v,Math.abs(v)<100?1:0)}</text>`).join('');
    return `<figure class="ir-plot"><figcaption>${esc(options[metric])}<span>${unit(metric)}</span></figcaption><svg viewBox="0 0 920 275" role="img" aria-label="${esc(options[metric])} by period. Values in the table below.">${grid}<path d="${d}" fill="none" stroke="#F0A23B" stroke-width="2.6"/>${dots}${labels}</svg></figure>`;
  }
  let exportRows=[];
  function render(){
    const m=choice.value,allRows=D.statements[period.value],dec=units.has(m)?0:m==='eps'?2:1;
    const series=allRows.filter(r=>r.year>=+year.value).map(r=>{
      const v=read(r,m),prior=read(allRows.find(x=>x.year===r.year-1&&x.q===r.q),m);
      const change=prior==null||v==null||(!ratios[m]&&prior<=0)?null:ratios[m]?v-prior:100*(v/prior-1);
      const sources=defs(m).flatMap(k=>r.sources[k]?[r.sources[k]]:[]);
      const acc=[...new Set(sources.flatMap(x=>x.slice(1)).filter(x=>/^\d{10}-\d\d-\d{6}$/.test(x)))];
      if(!acc.length)acc.push(r.accession);
      const basis=v==null?'No selected value':ratios[m]?'Ratio to revenue':m==='leaseRevenue'?'Lease component':m==='fcf'?'Operating cash less capex':m==='liquid'?'Cash plus securities':r.sources[m]?.[0]||((r.q===4&&!['dv','dv5','ion','stock'].includes(m))?'Year-end bridge':'Report tables');
      return {name:label(r),value:v,change,basis,acc,end:r.end,start:r.start,filing:r.filing};
    });
    const good=series.filter(r=>r.value!=null),latest=good.at(-1),first=good[0];
    const changeUnit=ratios[m]?' pp':'%';
    const txt=r=>r.change==null?'n/a':fmt(r.change,1)+changeUnit;
    exportRows=[['Period','Start','End','Metric','Unit','Value','Year-on-year change',changeUnit.trim()==='%'?'Change unit (%)':'Percentage points','Basis','Evidence accessions','Period filing'],...series.map(r=>[r.name,r.start,r.end,options[m],unit(m),r.value,r.change,changeUnit.trim(),r.basis,r.acc.join(' | '),r.filing])];
    disp.innerHTML=!good.length?'<p class="ir-empty">No selected observations for this period. Try annual data or another metric.</p>':
     numbers([[fmt(first.value,dec),first.name,unit(m)],[fmt(latest.value,dec),latest.name,unit(m)],[txt(latest),'Year on year',latest.name+' vs prior year']])+
     draw(series,m)+`<p class="ir-fine">${good.length} of ${series.length} periods have a selected value. A break in the line indicates missing data. Growth from a non-positive base is suppressed. Ratios change in percentage points.</p>`+
     table(['Period','Value','Year on year','Basis','Source package'],[...series].reverse().map(r=>[url(r.filing,r.name),fmt(r.value,dec),txt(r),esc(r.basis),r.value==null?'n/a':r.acc.map((id,i)=>url(sec(id),'SEC '+(i+1))).join(' · ')]),options[m]+' · '+unit(m),'ir-history');
  }
  choice.onchange=render;year.onchange=render;period.onchange=()=>{setYears();render()};
  one('#fin-save').onclick=()=>exportCSV('isrg-'+choice.value+'-'+period.value+'.csv',exportRows);
  one('#fin-full').onclick=()=>save('isrg-periods.json',{...D.statements,metrics:options,units:Object.fromEntries(Object.keys(options).map(k=>[k,unit(k)])),ratioDefinitions:ratios});
  render();
 }
 if(D.xbrl){
  const input=one('#fact-search'),choice=one('#fact-series'),years=one('#fact-year'),count=one('#fact-count'),body=one('#fact-table'),pages=one('#fact-pages');
  one('#ir-facts .ir-tools').hidden=false;
  const list=D.xbrl.map(([ns,tag,label,unit,values],i)=>({i,ns,tag,label,unit,values,q:norm([label,ns,tag,unit].join(' '))})).sort((a,b)=>(a.label||a.tag).localeCompare(b.label||b.tag));
  let rows=[],offset=0,selected=null;
  function show(){
    const item=selected,limit=15;
    count.textContent=choice.options.length+' matching series · '+fmt(rows.length)+' observations'+(item?' · '+item.ns+':'+item.tag+' · '+item.unit:'');
    body.innerHTML=rows.length?table(['Period start','Period end','Reported value','Filing FY','Filing FP','Accession'],rows.slice(offset,offset+limit).map(r=>[r[1]||'At date',r[2],esc(String(r[3])),esc(r[5]),esc(r[4]),url(sec(r[0]),r[0])]),item.label+' · raw '+item.unit):'<p class="ir-empty">No matching facts. Search the label or the original concept name.</p>';
    pages.hidden=rows.length<=limit;
    pages.innerHTML=`<button class="ir-btn" type="button" ${offset?'':'disabled'}>← Previous</button><span>${Math.floor(offset/limit)+1} / ${Math.ceil(rows.length/limit)}</span><button class="ir-btn" type="button" ${offset+limit>=rows.length?'disabled':''}>Next →</button>`;
    all('button',pages).forEach((b,i)=>b.onclick=()=>{offset+=(i?1:-1)*limit;show();one('#facts').scrollIntoView()});
    one('#fact-download').disabled=!rows.length;
  }
  function apply(){offset=0;rows=(selected?.values||[]).filter(r=>!years.value||r[2].slice(0,4)===years.value).sort((a,b)=>b[2].localeCompare(a[2])||b[0].localeCompare(a[0]));show()}
  function choose(){
   selected=list.find(m=>String(m.i)===choice.value);
   years.innerHTML='<option value="">All years</option>';
   for(const yr of [...new Set((selected?.values||[]).map(r=>r[2].slice(0,4)))].sort().reverse())years.add(new Option(yr,yr));
   apply();
  }
  function search(){
    const t=norm(input.value).split(' ').filter(Boolean);
    choice.innerHTML='';
    for(const s of list.filter(o=>t.every(q=>o.q.includes(q))))choice.add(new Option((s.label||s.tag)+' · '+s.unit+' · '+s.tag,s.i));
    if(!t.length){const target=list.find(x=>x.tag==='RevenueFromContractWithCustomerExcludingAssessedTax');if(target)choice.value=target.i}
    choose();
  }
  one('#fact-download').onclick=()=>exportCSV('isrg-xbrl-'+selected.tag+'.csv',[['Namespace','Tag','Unit','Accession','Start','End','Value','FP','FY','Source'],...rows.map(r=>[selected.ns,selected.tag,selected.unit,...r,sec(r[0])])]);
  one('#fact-reset').onclick=()=>{input.value='';search()};choice.onchange=choose;input.oninput=search;years.onchange=apply;search();
  function linkedSeries(){
   const p=new URLSearchParams(location.hash.slice(1));
   if(p.has('fact')){
     const hit=list.find(x=>[x.ns,x.tag,x.unit].join('|')===p.get('fact'));
     if(hit){input.value=hit.tag;search();choice.value=hit.i;choose();one('#ir-facts').scrollIntoView({block:'start'})}
   }
   if(p.has('measure')){
     const m=one('#op-metric');
     if(m&&Array.from(m.options).some(o=>o.value===p.get('measure'))){m.value=p.get('measure');m.dispatchEvent(new Event('change'));one('#ir-operating').scrollIntoView({block:'start'})}
   }
  }
  window.addEventListener('hashchange',linkedSeries);document.addEventListener('DOMContentLoaded',linkedSeries);
 }
})();
