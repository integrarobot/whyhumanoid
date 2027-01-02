(function(){
 const M=window.DecisionModels,{one,all,fmt,save,table,numbers}=window.ResearchUI;
 const app=one('#ir-valuation'),out=one('[data-inv-result]',app),bridgeOut=one('[data-bridge-result]',app);
 const field=k=>one('#iv-'+k),keys=['price','earnings','years','growth','multiple','required'],drivers=['volume','value','placements','asp','service','margin','shareChange','years'];
 const usd=n=>'$'+fmt(n,2),percent=n=>fmt(n,2)+'%',v=keys=>Object.fromEntries(keys.map(k=>[k,field(k).validity.valid?field(k).valueAsNumber:null]));
 const quarterApp=one('#ir-quarter');
 if(quarterApp){
    const base=JSON.parse(quarterApp.dataset.inputs),sales=field('q4sales'),cases=field('q4cases'),target=field('q4output'),download=field('q4export');
    let calc=null;
    const runQuarter=()=>{
      calc=sales.validity.valid&&cases.validity.valid?M.closingQuarter(base,sales.valueAsNumber,cases.valueAsNumber):null;
      download.disabled=!calc;
      if(!calc){target.textContent='Enter whole procedures from 0 to 100 million and revenue from 1 to 1,000,000 in USD millions.';return;}
      const r=calc;
      const outside=r.margins.some(m=>m.required<0||m.required>100);
      target.innerHTML=numbers([
        [fmt(cases.valueAsNumber),'Q4 procedures',percent(r.quarterGrowth)+' year on year'],
        [percent(r.annualGrowth),'Annual volume growth',r.position+' the October 14–15% range'],
        [usd(r.annualSales)+'m','Group annual revenue',fmt(r.annualCases)+' da Vinci procedures']
      ])+table(['Annual assumption','Low','Midpoint','High'],[
        ['Volume growth → Q4 procedures',...r.procedures.map(v=>percent(v.annualGrowth)+' → '+fmt(v.quarter)+' ('+percent(v.growth)+' YoY)')],
        ['Adjusted gross margin → Q4 margin',...r.margins.map(v=>percent(v.target)+' → '+percent(v.required))],
        ['Adjusted cost growth → Q4 costs',...r.expense.map(v=>percent(v.target)+' → '+usd(v.required)+'m')]
      ],'Full year 2026 → implied final quarter for each assumption')+
      (outside?'<p role="status">At least one required fourth-quarter margin falls outside 0–100%. Check the sales assumption and the annual range before using this result.</p>':'')+
      '<p class="ir-fine">The October outlook pointed to the volume midpoint. Procedures alone cannot determine group sales. Changes in system sales, leases, service, pricing, exchange rates and the mix of operations can all affect revenue.</p>';
    };
    [sales,cases].forEach(el=>el.addEventListener('input',runQuarter));
    field('q4reset').onclick=()=>{sales.value=sales.defaultValue;cases.value=cases.defaultValue;runQuarter();};
    download.onclick=()=>{runQuarter();if(calc)save('whyhumanoid-isrg-2026-quarter.json',{exported:new Date().toISOString(),kind:'Illustrative Q4 2026 test. USD million, procedures and percent. Adjusted measures.',base,result:calc});};
    quarterApp.hidden=false;
    runQuarter();
 }
 const presets={down:[6,22],base:[12,30],up:[18,40]};
 const cashApp=one('#ir-owner'),cashOutput=one('[data-owner-result]',cashApp);
 const cashKeys=['cashGrowth','terminalGrowth','awards','cashDrag','oneOff'];
 function cashTest(a){
   const base=JSON.parse(field('cashBasis').selectedOptions[0].dataset.values);
   const inputs={base,price:a.price,required:a.required,years:a.years,...v(cashKeys)};
   const r=M.ownerValue(inputs);
   const grid=[];
   if(!r){
     cashOutput.innerHTML='<p class="ir-empty">Enter a positive price, term, return and starting cash. Long-run growth must be below the required return. Check the three linked fields above and the cash inputs.</p>';
   }else{
     const rates=Array.from(new Set([0,2,3,4,inputs.terminalGrowth])).filter(t=>t<inputs.required).sort((a,b)=>a-b);
     for(const g of Array.from(new Set([6,9,12,15,18,inputs.cashGrowth])).sort((a,b)=>a-b)){
       grid.push([g,...rates.map(t=>M.ownerValue({...inputs,cashGrowth:g,terminalGrowth:t}).value)]);
     }
     cashOutput.innerHTML=`<div class="ir-result"><p class="ir-k">${base.label} · ${a.years} years · ${percent(a.required)} hurdle · ${usd(a.price)} share price</p>
        ${numbers([
         [usd(r.first),'Initial cash per share',usd(r.cash)+'m before the one-time outflow'],
         [usd(r.value),'Discounted cash per share','Explicit period '+usd(r.explicit)+' · later cash '+usd(r.residual)],
         [r.impliedGrowth==null?'Out of range':percent(r.impliedGrowth),'Annual growth required','To justify the price with this cash basis']
        ])}
        <p>${r.terminalShare==null?'The total present value is non-positive.':percent(r.terminalShare)+' of present value comes after year '+a.years+'.'} ${r.value>=a.price?'Modelled cash covers the reference price.':'The reference price exceeds this cash estimate by '+usd(a.price-r.value)+'.'} ${r.impliedGrowth==null?'No solution between −90% and 100% growth.':''}</p>
        ${table(['Annual growth',...rates.map(t=>percent(t)+' long run')],grid.map(row=>row.map((v,i)=>!i?percent(v):row[0]===inputs.cashGrowth&&rates[i-1]===inputs.terminalGrowth?'<b class="ir-state">'+usd(v)+'</b>':usd(v))),'Value per share in USD · vary the first stage and long-run rate')}
        <details class="ir-detail"><summary><span>Cash flow</span><b>Audit each forecast year</b></summary><div class="ir-in">
         ${table(['Year','Recurring','After one-time outflow','Present amount'],r.rows.map(t=>[String(t.year),usd(t.recurring),usd(t.net),usd(t.pv)]),'Illustrative cash per reference share, USD')}
         <p class="ir-fine">Value of all later cash at the end of year ${a.years} is ${usd(r.terminal)} per share. Discounted to today, it contributes ${usd(r.residual)}.</p>
        </div></details></div>`;
     return {inputs,result:r,grid:{terminalGrowth:rates,rowsWithFirstStageGrowth:grid}};
   }
   return {inputs,result:null};
 }
 let file;
 function render(){
  const a=v(keys),d=v(drivers),r=M.valuation(a),b=M.bridge(d);
  all('input',app).forEach(i=>i.setAttribute('aria-invalid',String(!i.validity.valid)));
  const adjust=field('earnings').valueAsNumber===9.469;
  one('[data-adjust]',app).textContent=adjust?'Use reported profit basis':'Adjust two Q3 items';
  all('[data-preset]',app).forEach(x=>{const [g,m]=presets[x.dataset.preset];x.setAttribute('aria-pressed',String(g===a.growth&&m===a.multiple))});
  const gap='<p class="ir-empty">Enter all values within the stated range. Earnings, price and the exit multiple must be positive.</p>';
  const grid=[];
  if(!r)out.innerHTML=gap;
  else{
   const rates=Array.from(new Set([6,9,12,15,18,a.growth])).sort((x,y)=>x-y);
   const multiples=Array.from(new Set([20,25,30,35,40,a.multiple])).sort((x,y)=>x-y);
   for(const g of rates)grid.push([g,...multiples.map(m=>M.valuation({...a,growth:g,multiple:m}).annualReturn)]);
   const title=a.earnings===8.531?'Trailing income basis':adjust?'Two-item adjustment':'Custom earnings basis';
   out.innerHTML=`<div class="ir-result"><p class="ir-k">${title} · illustrative · ${a.years} years</p>${numbers([
    [percent(r.impliedGrowth),'Growth required','Annual earnings per share at the chosen return'],
    [percent(r.annualReturn),'Annual share return','At the growth rate entered, before taxes and fees'],
    [usd(r.presentPrice),'Discounted exit price','At the required return per year']
   ])}<p>Starting multiple ${fmt(r.initialMultiple,1)}×. Earnings would reach ${usd(r.futureEPS)} per share and the exit price would be ${usd(r.terminal)}. ${r.annualReturn<a.required?'The assumed return falls below the selected requirement.':'The assumed return meets the selected requirement.'}</p>
   ${table(['EPS growth',...multiples.map(m=>m+'×')],grid.map(row=>row.map((x,i)=>i===0?percent(x):row[0]===a.growth&&multiples[i-1]===a.multiple?' <b class="ir-state">'+percent(x)+'</b>':percent(x))),'Annual price return by growth and exit multiple','numeric')}</div>`;
  }
  if(!b||a.multiple===null||a.price===null||a.earnings===null||a.required===null)bridgeOut.innerHTML=gap;
  else{
    const price=b.eps*a.multiple;
    bridgeOut.innerHTML=`<div class="ir-result"><p class="ir-k">Independent operating scenario · year ${d.years}</p>${numbers([
      ['$'+fmt(b.sales/1000,2)+'bn','Terminal sales','Instruments, systems and service combined'],
      [usd(b.eps),'Terminal profit per share',fmt(b.shares,1)+'m shares in the model'],
      [b.eps>0?percent(((b.eps/a.earnings)**(1/d.years)-1)*100):'n/a','Implied annual EPS growth','Relative to the selected starting profit']
    ])}<p>Instruments and accessories ${usd(b.accessories/1000)}bn · systems ${usd(b.systems/1000)}bn · service ${usd(b.service/1000)}bn. ${price>0?'At '+a.multiple+'× earnings, this implies an annual price return of '+percent(((price/a.price)**(1/d.years)-1)*100)+' and a discounted exit value of '+usd(price/(1+a.required/100)**d.years)+' per share.':'No positive earnings multiple can be applied.'}</p>
    <p class="ir-fine">The base is $6,877.0m of instruments and accessories, $2,890.7m of systems, $1,810.3m of service and 346.643718m shares. Compound the first line by volume and value separately, the second by placements and price, and the third by service growth. Apply the terminal margin, then divide by the compounded share count. Compare this result with the earnings assumptions above.</p></div>`;
  }
  file={version:M.version,ownerCash:cashTest(a),referenceCloseDate:'2026-12-28',periodEnd:'2026-09-30',marketPriceSnapshotUSD:436.40,basis:'Dated historical data and user scenarios. No dividends, taxes, advice or execution.',shareAssumptions:a,valuation:r,operationsAssumptions:d,operations:b,sensitivity:{columns:Array.from(new Set([20,25,30,35,40,a.multiple])).sort((x,y)=>x-y),rowsWithGrowthFirst:grid},references:[...new Set(all('.ir a.ir-out').map(a=>a.href))]};
 }
 one('.ir-toolbar',app).hidden=false;
 one('.ir-toolbar',cashApp).hidden=false;
 all('input',app).forEach(i=>i.oninput=render);
 all('input,select',cashApp).forEach(i=>i.oninput=()=>{i.setAttribute('aria-invalid',String(!i.validity.valid));render()});
 one('[data-cash-reset]',cashApp).onclick=()=>{field('cashBasis').selectedIndex=0;
   for(const k of cashKeys){field(k).value=field(k).defaultValue;field(k).setAttribute('aria-invalid','false')}render()};
 all('[data-preset]',app).forEach(b=>b.onclick=()=>{const [g,m]=presets[b.dataset.preset];field('growth').value=g;field('multiple').value=m;render()});
 one('[data-adjust]',app).onclick=()=>{field('earnings').value=field('earnings').valueAsNumber===9.469?8.531:9.469;render()};
 all('[data-invest-export]').forEach(button=>button.onclick=()=>save('whyhumanoid-isrg-scenarios.json',{exported:new Date().toISOString(),...file}));
 render();
})();
