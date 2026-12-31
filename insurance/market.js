// The static page and local calculator run the same model. No external requests or storage.
(() => {
  'use strict';
  const sum = xs => xs.reduce((a,b)=>a+b,0);
  const number = (v,places=0) => v.toLocaleString('en-US',{minimumFractionDigits:places,maximumFractionDigits:places});
  const compact = n => {
    const [factor,suffix] = Math.abs(n)>=1e9?[1e9,'bn']:Math.abs(n)>=1e6?[1e6,'m']:Math.abs(n)>=1e3?[1e3,'k']:[1,''];
    const x = n/factor;
    return number(x,factor===1?0:Math.abs(x)>=100?0:Math.abs(x)>=10?1:2)+suffix;
  };
  const usd = n => (n<0?'−':'')+'$'+compact(Math.abs(n));
  const pct = (n,k=1) => number(n,k)+'%';
  const diff = (a,b) => (b/a-1)*100;
  const pure = pair => pair[0]*pair[1]/100;
  const motor = d => sum(['personal','commercial'].map(k=>d.motor.world.at(-1)[k]))*1e9;
  const inputs = (d,i) => d.segments.map(g => ({
    id:g.id, metric:g.metric, base:g.base, kept:g.kept,
    ...(g.growth ? {early:g.growth[i][0],late:g.growth[i][1]} :
      {units26:g.units[i][0],units30:g.units[i][1],units35:g.units[i][2]}),
    ...(g.life?{life:g.life[i]}:{}),
    take30:g.take[i][0],take35:g.take[i][1],price:g.usd[i]
  }));
  function volume(g,y) {
    if(!Number.isInteger(y)||y<2025||y>2035)throw RangeError('Year outside the model');
    if(g.metric==='shipments'){
      if(y===2025)return g.base;
      if(y<=2030)return g.units26*(g.units30/g.units26)**((y-2026)/4);
      return g.units30*(g.units35/g.units30)**((y-2030)/5);
    }
    return g.base*(1+g.early/100)**Math.min(5,y-2025)*(1+g.late/100)**Math.max(0,y-2030);
  }
  function line(g,y) {
    if(!Number.isInteger(y)||y<2030||y>2035)throw RangeError('Select 2030 to 2035');
    const flow = g.metric!=='stock';
    const cohorts = flow ? Array.from({length:g.life},(_,j)=>volume(g,y-j)) : [volume(g,y)];
    const active = sum(cohorts);
    const counted = active*(g.kept/100);
    const take = g.take30+(g.take35-g.take30)*(y-2030)/5;
    const paid = counted*(take/100);
    return {id:g.id,year:y,flow:flow?cohorts[0]:null,active,kept:g.kept,counted,take,paid,
      price:g.price,premium:paid*g.price,cohorts};
  }
  function estimate(groups,y) {
    const rows = groups.map(g=>line(g,y));
    return {year:y,rows,paid:sum(rows.map(r=>r.paid)),premium:sum(rows.map(r=>r.premium))};
  }
  // A separate price sensitivity. Cohorts identify shipment years, not renewals.
  function ageSensitivity(groups,year) {
    const {rows}=estimate(groups,year);
    const h=rows.find(v=>v.id==='humanoid');
    const othersUsd=sum(rows.filter(v=>v!==h).map(v=>v.premium));
    const paidPerUnit=h.kept/100*(h.take/100);
    const newPaid=h.cohorts[0]*paidPerUnit;
    const olderPaid=sum(h.cohorts.slice(1))*paidPerUnit;
    const newUsd=newPaid*h.price;
    // At parity the humanoid segment equals the other four combined.
    const parityPriceUsd=olderPaid>0 && othersUsd>=newUsd && othersUsd>0
      ? (othersUsd-newUsd)/olderPaid : null;
    const results=[100,90,110].map(factorPct=>{
      const priceUsd=factorPct*h.price/100;
      const olderUsd=olderPaid*priceUsd;
      const humanoidUsd=newUsd+olderUsd;
      const totalUsd=othersUsd+humanoidUsd;
      return {factorPct,priceUsd,olderUsd,humanoidUsd,totalUsd,
        changeUsd:olderPaid*(priceUsd-h.price),
        sharePct:totalUsd?100*humanoidUsd/totalUsd:null};
    });
    return {year,newPaid,olderPaid,newPriceUsd:h.price,newUsd,othersUsd,parityPriceUsd,results};
  }
  const agePrice=v=>'$'+number(v,Number.isInteger(v)?0:2);
  const ageTotal=v=>v<1e6?agePrice(v):'$'+number(v/1e6,1)+'m';
  const ageLabel=v=>v===null?'No premium':pct(v)+' humanoid';
  function priceThreshold(v){
    if(!v.olderPaid)return 'There are no insured humanoids from earlier years in this case.';
    if(!v.othersUsd)return 'The other four segments have no premium. There is no positive 50% threshold.';
    if(v.parityPriceUsd===null)return 'New humanoids alone exceed the other four segments combined.';
    const price=v.parityPriceUsd;
    const discount=v.newPriceUsd?100*(price/v.newPriceUsd-1):null;
    const vs=discount===null?'':Math.abs(discount)<0.05?' at the same price to the nearest 0.1%':
      ', '+pct(Math.abs(discount))+(discount<0?' below':' above')+' the new unit price';
    return 'Humanoids reach half the market at about '+agePrice(price)+' per older unit'+vs+'.';
  }
  function ageData(d,custom){
    return {
      basis:'Annualised USD at 2025 prices. Price on earlier humanoid shipments at 100%, 90% or 110% of the current shipment price. Same paid share and overlap for every age. No renewal or retention inference.',
      parity:'Older price at which humanoids equal other segments. Null if there are no paid older units, no positive total at parity or parity requires a negative price.',
      cases:[...d.cases,'Custom'].map((name,i)=>({name,annual:years.map(y=>ageSensitivity(i===d.cases.length?custom:inputs(d,i),y))}))
    };
  }
  function channelFloor(v) {
    const {bound,premium}=economics(v);
    const cost=bound*v.service+v.fixed;
    const feePct=premium?100*cost/premium:null;
    return {cost,feePct};
  }
  function floorText(v){
    const {cost,feePct}=channelFloor(v);
    if(feePct===null)return cost?'With no premium placed, fees cannot cover the stated costs.':'No premium or costs in this case.';
    if(feePct>100)return 'Even all the premium would fall short of the stated costs.';
    const min=Math.ceil(feePct*10-1e-10)/10;
    return 'At this volume, a fee of '+pct(min)+' covers '+agePrice(cost)+' in stated costs. The rate rounds up to the nearest 0.1 point.';
  }
  const years = [2030,2031,2032,2033,2034,2035];
  const series = groups => years.map(y=>estimate(groups,y));
  // Each year-end premium is an annual rate. Integrate the net change over the
  // calendar year at fixed segment prices. Q1 and Q4 each span a quarter-year.
  function periodRows(groups,y) {
    if(!years.includes(y))throw RangeError('Select 2030 to 2035');
    if(y===years[0])return null; // No paid share for the previous year.
    const start=estimate(groups,y-1),end=estimate(groups,y);
    const cases=[['close','Year-end pace',1],['early','First quarter',7/8],
      ['even','Evenly all year',1/2],['late','Last quarter',1/8]];
    const amounts=cases.map(([id,label,weight])=>{
      const rows=end.rows.map((v,i)=>({id:v.id,premium:(1-weight)*start.rows[i].premium+weight*v.premium}));
      const total=sum(rows.map(r=>r.premium));
      const humanoids=rows.find(r=>r.id==='humanoid')?.premium??0;
      return {id,label,weight,rows,total,humanoids,share:total?100*humanoids/total:null};
    });
    const scale=Math.max(...amounts.map(r=>r.total));
    return amounts.map(r=>{
      const first=scale?100*r.humanoids/scale:0;
      const second=scale?Math.max(0,100*r.total/scale-first):0;
      return {...r,first,second};
    });
  }
  const periodShare = r=>r.share===null?'No premium':pct(r.share)+' humanoid';
  function periodChange(rows) {
    const delta=rows.find(r=>r.id==='even').total-rows.find(r=>r.id==='close').total;
    if(Math.abs(delta)<.005)return 'The average matches the year-end pace.';
    return 'Spreading the change evenly gives '+usd(Math.abs(delta))+(delta<0?' less':' more')+' than the year-end pace.';
  }
  function driver(groups,y) {
    const p = estimate(groups,y);
    const largest = p.rows.reduce((a,b)=>a.premium>=b.premium?a:b);
    const equalShift = p.rows.map(r=>(Math.min(100,r.take+5)-r.take)*r.counted*r.price/100);
    return {largest,plusFive:sum(equalShift),withoutHumanoids:sum(p.rows.filter(r=>r.id!=='humanoid').map(r=>r.premium)),
      noOverlap:estimate(groups.map(g=>({...g,kept:100})),y).premium,
      fullTake:sum(p.rows.map(r=>r.price*r.counted)),
      priceDrop:p.premium*0.93**(y-2030)};
  }
  function sensitivity(d){
    const cases=d.cases.map((_,i)=>inputs(d,i)),ref=cases[1],end=estimate(ref,2035);
    const rows=[];
    for(const [i,g] of ref.entries()){
      for(const field of ['units35','take35','price','early','late','units30','life']){
        if(!(field in g))continue;
        const values=cases.map(c=>c[i][field]);
        const amounts=values.map(value=>end.premium-end.rows[i].premium+line({...g,[field]:value},2035).premium);
        const swing=amounts[2]-amounts[0];
        rows.push({id:g.id,field,values,amounts,swing});
      }
    }
    return rows.sort((a,b)=>b.swing-a.swing);
  }
  function growth(groups){
    const from=estimate(groups,2030),to=estimate(groups,2035);
    const fixedTake=sum(to.rows.map((r,i)=>r.counted*from.rows[i].take*r.price/100));
    return {start:from.premium,stock:fixedTake-from.premium,afterStock:fixedTake,
      adoption:to.premium-fixedTake,end:to.premium,
      cagr:from.premium===0?null:((to.premium/from.premium)**0.2-1)*100};
  }
  const example = {exposure:1000,price:650,frequency:8,repair:3000,injuryFrequency:0.2,injury:50000,expense:30,shock:200000};
  function stress(v) {
    const ordinary = v.frequency*v.repair/100;
    const liability = v.injuryFrequency*v.injury/100;
    const losses = ordinary+liability;
    const earned = v.exposure*v.price;
    const costs = v.exposure*losses+earned*v.expense/100;
    return {ordinary,liability,losses,earned,costs,breakEven:losses/(1-v.expense/100),
      combined:100*costs/earned,stressed:100*(costs+v.shock)/earned,
      balance:earned-costs,stressedBalance:earned-costs-v.shock};
  }
  const channel = {reachable:200,size:20,conversion:25,price:650,fee:12,service:35,fixed:50000};
  function economics(v) {
    const bound=v.reachable*v.conversion/100*v.size;
    const premium=bound*v.price,fee=premium*v.fee/100,unit=v.price*v.fee/100-v.service;
    return {bound,premium,fee,unit,contribution:fee-bound*v.service-v.fixed,
      minBound:unit>0?Math.ceil(v.fixed/unit):null};
  }
  const assumptions={
    kept:['Counted after overlap (%)',0,100,0.5],early:['Annual growth to 2030 (%)',-50,100,0.5],
    late:['Annual growth 2031–35 (%)',-50,100,0.5],life:['Years in use',1,6,1],
    units26:['2026 shipments',1,100000000,1],units30:['2030 shipments',1,100000000,1],units35:['2035 shipments',1,100000000,1],
    take30:['2030 paid share (%)',0,100,0.1],take35:['2035 paid share (%)',0,100,0.1],price:['Annual premium ($)',0,100000,0.01]
  };
  const lossFields={
    exposure:['Insured robot-years',1,10000000,1],price:['Premium per year ($)',1,100000,0.01],
    frequency:['Damage claims per 100 robot-years',0,500,0.01],repair:['Mean damage payment ($)',0,1000000,1],
    injuryFrequency:['Liability claims per 100 robot-years',0,500,0.01],injury:['Mean liability payment ($)',0,10000000,1],
    expense:['Expenses (% of premium)',0,99,0.1],shock:['One additional loss ($)',0,100000000,1]
  };
  const salesFields={
    reachable:['Reachable fleet accounts',0,1000000,1],size:['Robots per account',1,100000,1],conversion:['Accounts bound (%)',0,100,0.1],
    price:['Annual premium ($)',0,100000,0.01],fee:['Illustrative fee (%)',0,100,0.1],service:['Variable cost per robot ($)',0,100000,0.01],fixed:['Annual fixed cost ($)',0,100000000,1]
  };
  const covers={collision:'Collision',comprehensive:'Comprehensive',bodily:'Bodily injury',property:'Property liability'};
  // This grid is a fixed experiment. It does not feed the editable estimates.
  function twoFactor(d){
    const working=inputs(d,1);
    const h=d.segments.find(r=>r.id==='humanoid');
    const prices=h.usd;
    const shares=h.take.map(pair=>pair[1]);
    return shares.flatMap(paidPct=>prices.map(usdPerUnit=>{
      const groups=working.map(r=>r.id==='humanoid'?{...r,take35:paidPct,price:usdPerUnit}:r);
      const result=estimate(groups,2035);
      const row=result.rows.find(r=>r.id==='humanoid');
      return {paidPct,usdPerUnit,humanoidUsd:row.premium,allSegmentsUsd:result.premium};
    }));
  }
  // Keep the five segments and overlap shares fixed. Choose a published case
  // independently for volume, service life, paid share and annual price.
  function mixCases(plans,year,volume,life,uptake,price) {
    const groups=plans[volume].map((r,i)=>({
      ...r,...(r.life===undefined?{}:{life:plans[life][i].life}),
      take30:plans[uptake][i].take30,take35:plans[uptake][i].take35,
      price:plans[price][i].price
    }));
    return estimate(groups,year);
  }
  function mixCsv(d) {
    const plans=d.cases.map((_,i)=>inputs(d,i));
    const header=['year','volume_case','life_case','paid_share_case','price_case',
      ...d.segments.map(g=>g.id+'_annualised_usd_2025'),'total_annualised_usd_2025'];
    const rows=[header.join(',')];
    const indexes=plans.map((_,i)=>i);
    for(const y of years)for(const a of indexes)for(const b of indexes)
      for(const c of indexes)for(const e of indexes){
        const p=mixCases(plans,y,a,b,c,e);
        const amounts=[...p.rows.map(r=>r.premium),p.premium].map(n=>Number(n.toFixed(6)));
        rows.push([y,...[a,b,c,e].map(i=>d.cases[i]),...amounts].join(','));
      }
    return rows.join('\r\n')+'\r\n';
  }
  function evidenceCsv(d){
    const {usProgramme:u,korea:k,ningbo:n}=d.observations;
    const idx=['source','market','period','measure','unit','value','definition'];
    const rows=[idx];
    const yr=u.fromYear+' to '+u.toYear;
    const add=(y,m,unit,v,note)=>rows.push([u.sources[0],'US',y,m,unit,v,note]);
    add(yr,'programme sample','companies',u.companies,'Companies with records, including applications or quotes');
    u.comparison.forEach((y,i)=>{
      add(y,'aggregate liability limit','USD million',u.limitsUsdM[i],'Deployed limit, not premium');
      add(y,'liability premium per dollar of revenue','2022 = 100',u.premiumPerRevenueIndex[i],'Indexed ratio, not dollars per machine');
      add(y,'median policy rate','2022 = 100',u.medianPolicyRateIndex[i],'Index computed from the reported percentage change');
    });
    for(const r of u.priceIndex){
      add(yr,r.label,'AMR = 100',r.value,r.upper?'Lower end of reported range':'Relative pricing in one programme');
      if(r.upper)add(yr,r.label,'AMR = 100',r.upper,'Upper end of reported range');
    }
    add(yr,'cyber incidents','percent of loss dollars',u.cyberLossDollarsPct,'Share of loss amounts in programme');
    add(yr,'injury to the public','percent of loss dollars',u.publicInjuryLossDollarsPct,'Share of loss amounts in programme');
    add(yr,'ever reported an incident','percent of companies',u.companiesEverReportingPct,'Across reporting period, not annual frequency');
    rows.push([k.source,'South Korea',k.effectiveText,'effective text','legal provision','Article 24-3',k.scope]);
    const {reported:p,route:t}=k;
    rows.push([p.source,'South Korea',p.insuredMonth,'insured outdoor mobile robots','units',p.insuredUnits,
      'Point-in-time count in an industry association programme. No premiums, policy count or robot-years supplied.']);
    const period='Since '+p.fromYear+' as reported on '+p.published;
    for(const [measure,value] of [
      ['reported incidents or malfunctions',p.reports],
      ['location: crosswalk',p.locations.crosswalk],['location: sidewalk',p.locations.sidewalk],
      ['location: side street or parking area',p.locations.sideStreetOrParking],
      ['outcome: property',p.outcomes.property],['outcome: injury',p.outcomes.injury]
    ]){
      rows.push([p.source,'South Korea',period,measure,'reports',value,
        'One reported series. Locations and outcomes each classify the same total. No matched exposure or payments.']);
    }
    rows.push([t.source,'South Korea',t.issued,t.product+' '+t.model,'operating condition',t.condition,t.certificate+'. '+t.scope]);
    if(d.version>=4){
      const a=d.observations.drones,c=a.china2024;
      rows.push(['pingair','China',2024,'estimated drone premium','CNY million',c.premiumCnyM,'Industry estimate. Outside the five segments.']);
      for(const [id,y,stock,hours] of [['caac24',2024,c.registered,c.flightHours],['caac25',2025,a.chinaRegistered,a.chinaFlightHours]]){
        rows.push([id,'China',y,'drone registrations','units',stock,'Year-end registration count. Insurance status unknown.']);
        rows.push([id,'China',y,'drone activity','hours',hours,'Flight hours during the year. Insured hours unknown.']);
      }
    }
    if(d.version>=7){
      const a=d.observations.drones.korea;
      for(const row of [...a.annual,...a.products]){
        const what=row.product??'Both products';
        const note=row.product?'Breakdown of the 2024 total. Product-level payment counts unavailable.':'Two-product estimate. Contracts can differ from aircraft. Payments can relate to earlier losses.';
        for(const [k,unit] of [['contracts','count'],['premiumKrwM','KRW million'],['payments','count'],['paidKrwM','KRW million'],['reportedPaidPct','pct of paid amount']]){
          if(row[k]!==undefined)rows.push([a.source,'South Korea',row.year,what+' '+k,unit,row[k],note]);
        }
      }
      const r=a.reports;
      rows.push([a.source,'South Korea',r.year,'Drone accident reports','reports',r.accidentReports,r.scope]);
    }
    for(const [measure,unit,value] of [['rate ceiling','percent',n.maxRatePct],['support ceiling','percent of premium',n.subsidyCeilingPct],['absolute cap','CNY',n.subsidyCapCny]]){
      rows.push([n.source,'Ningbo, China',n.start+' to '+n.end,measure,unit,value,n.scope]);
    }
    return rows.map(row=>row.map(item=>typeof item==='number'?String(item):'"'+String(item).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
  }
  const timeData = (d,custom) => ({
    measure:'USD at 2025 prices. Compare the annual pace at year-end with premiums for the time covered. The first comparable year is 2031.',
    assumptions:'Constant annual prices within segments. Equal months of risk. Spread the net change evenly within Q1, the whole year or Q4. No inference about cash collected or premiums written.',
    source:d.motor.timeExample.source,
    fractionOfChange:{early:7/8,even:1/2,late:1/8},
    cases:[...d.cases,'Custom'].map((name,i)=>{
      const groups=i===d.cases.length?custom:inputs(d,i);
      return {name,periods:years.slice(1).map(year=>({
        year,startUsd:estimate(groups,year-1).premium,
        results:periodRows(groups,year).map(({id,weight,total,humanoids,share,rows})=>({
          id,weight,totalUsd:total,humanoidUsd:humanoids,humanoidSharePct:share,
          segmentUsd:Object.fromEntries(rows.map(row=>[row.id,row.premium]))
        }))
      }))};
    })
  });
  const exportsFor = (d,custom,v,c) => ({
    ...d,definitions:{
      year:'Year-end active stock at 2030 to 2035. Annualised premium run rate, not earned revenue.',
      metric:'stock = net stock growth. sales = annual sales growth. shipments = geometric interpolation between 2026, 2030 and 2035.',
      segments:'Case order as in cases. Growth and take pairs refer to 2026–30 / 2031–35 growth and 2030 / 2035 paid shares. All percentages in points. Life in whole years.',
      cohorts:'Newest first, one per year retained. One value only for known stock bases. No separate RaaS fleet added.',
      premium:'sum(cohorts) × kept/100 × take/100 × price. Take changes linearly. One priced package per counted unit.',
      paid:'Year-end machines with a paid, identifiable premium. Fractional counts are modelling weights.',
      world:'USD billion, nominal by report vintage. Non-life includes health. Real percentages per Swiss Re.',
      usWritten:'USD, written car-years. Combined = sum of averages. Expenditure = total premiums / liability car-years.',
      usPaid:'[claims per 100 earned car-years, USD per paid claim]. All limits. Coverage-specific exclusions apply. See source note.',
      usPaidScope:'Liability includes loss adjustment. Injury excludes MA and most no-fault states. Property excludes MA, MI and NJ. Physical cover excludes MA, MI and Puerto Rico, $500 deductible. Comprehensive includes glass and excludes wind and water.',
      spain:'EUR million gross earned. Ratios percent. Net results are on net premiums. esMix2024 events and payouts are percent.',
      naic2025:'Direct premiums, USD. Loss ratios and top-five share in percent. Progressive shares for personal auto, ratios for personal vehicles.',
      stress:'Claims per 100 insured robot-years × mean paid / 100, plus expenses. Shock is a single additional payment. Hypothetical.',
      channel:'Accounts × robots per account × conversion / 100 × price × fee / 100, before service and fixed costs. Hypothetical.'
    },
    ...(d.version>=6?{ageSensitivity:ageData(d,custom),distributionFloor:channelFloor(c)}:{}),
    ...(d.motor.timeExample?{timeOnCover:timeData(d,custom)}:{}),
    twoFactor2035:{note:'Published working fleet only. Vary the humanoid share with a separate premium and its annual price together. No probability weights. USD at 2025 prices.',rows:twoFactor(d)},
    oneFactor2035:{note:'Only the indicated input changes. Values follow the order of cases. Other inputs stay at Working. Amounts are year-end annualised USD at 2025 prices.',rows:sensitivity(d)},
    presets:d.cases.map((name,i)=>({name,inputs:inputs(d,i),annual:series(inputs(d,i)),growth:growth(inputs(d,i))})),
    custom:{inputs:custom,annual:series(custom),growth:growth(custom)},stress:{inputs:v,results:stress(v)},channel:{inputs:c,results:economics(c)}
  });
  function csv(d,custom){
    const first='case,year,segment,yearly_sales_if_flow,active_machines,counted_pct,counted_machines,paid_share_pct,paid_machines,annual_usd_2025_per_paid_machine,annualised_usd_2025';
    const rows=[first];
    [...d.cases,'Custom'].forEach((name,i)=>{
      for(const p of series(i===3?custom:inputs(d,i)))for(const r of p.rows){
        rows.push([name,p.year,r.id,r.flow,r.active,r.kept,r.counted,r.take,r.paid,r.price,r.premium]
          .map(x=>typeof x==='number'?Number(x.toFixed(6)):x).join(','));
      }
    });
    return rows.join('\r\n')+'\r\n';
  }
  function motorCsv(d){
    const a=d.motor;
    const rows=[['source','market','year','series','measure','unit','value']];
    const add=(id,region,y,k,v)=>{for(const [field,[unit,value]] of Object.entries(v))rows.push([id,region,y,k,field,unit,value])};
    a.world.forEach(r=>add(r.source,'world',r.year,'motor',{personal:['USD_bn',r.personal],commercial:['USD_bn',r.commercial],total:['USD_bn',r.personal+r.commercial]}));
    a.usWritten.forEach(r=>{
      for(const k of ['liability','collision','comprehensive']){
        const v=r[k];add('naicpdf','US',r.year,k,{written:['USD',v.premium],exposure:['written_car_years',v.carYears],average:['USD_per_car_year',v.average]});
      }
      add('naicpdf','US',r.year,'private_passenger',{expenditure:['USD_per_liability_car_year',r.expenditure],combined_average:['USD',r.combined]});
    });
    for(const r of a.usPaid)for(const k of Object.keys(covers)){
      const v=r[k];add('iii','US',r.year,k,{frequency:['claims_per_100_earned_car_years',v[0]],severity:['USD_per_paid_claim',v[1]],loss_cost:['USD_per_earned_car_year',Number(pure(v).toFixed(6))]});
    }
    for(const {year,earnedEurM,...r} of a.spain){
      add('espana','Spain',year,'motor',{gross_earned:['EUR_m',earnedEurM]});
      for(const [k,v] of Object.entries(r))add('espana','Spain',year,'motor',{[k]:[k.startsWith('net')?'pct_net':'pct_gross',v]});
    }
    for(const r of a.esMix2024)add('unepdf','Spain',2024,r.cover,{events:['pct',r.events],payouts:['pct',r.payouts],average:['EUR',r.meanEur]});
    for(const r of a.naic2025)add('naic','NAIC_countrywide',2025,r.line,{written:['USD',r.written],earned:['USD',r.earned],loss:['pct',r.loss],with_defence:['pct',r.withDefence],top5:['pct',r.top5]});
    for(const r of a.progressive2025)add('prog25','US',2025,r.channel,{personal_auto_share:['pct',r.autoShare],vehicles_loss:['pct',r.vehicleLoss],vehicles_expenses:['pct',r.expenses],vehicles_combined:['pct',r.combined]});
    for(const r of a.picc)add('picc25','China',r.year,'PICC_motor',{revenue:['CNY_m',r.revenueCnyM],underwriting:['CNY_m',r.underwritingCnyM],loss:['pct',r.loss],expenses:['pct',r.expenses],combined:['pct',r.combined]});
    if(d.version>=4)for(const r of a.uk2026){
      const fields={payout:['GBP_bn',r.payoutGbpBn],average_price:['GBP',r.averagePriceGbp]};
      for(const [k,val] of [['average_claim',r.averageClaimGbp],['windscreen',r.windscreenGbp],['accidental_damage',r.accidentalDamageGbp]]){
        if(val!==null)fields[k]=['GBP',val];
      }
      add(r.source,'UK',2026,'motor_'+r.quarter,fields);
    }
    if(d.version>=6){
      const {online:o,switching:s,annual:a}=d.motor.ireland;
      const ie=(id,y,k,fields)=>add(id,'Ireland',y,k,fields);
      ie(o.source,2026,'online_new_business_June',{
        insurers:['count',o.insurers],market_share_above:['pct',o.marketShareAbovePct],
        added_points_profile_10_vs_1:['penalty_points',o.additionalPenaltyPoints]});
      for(const q of o.profiles)ie(o.source,2026,'online_profile_'+q.profile,{
        vehicle_value:['EUR',q.valueEur],car_year:['year',q.carYear],annual_distance:['km',q.annualKm],
        low:['EUR_quoted',q.lowEur],median:['EUR_quoted',q.medianEur],high:['EUR_quoted',q.highEur]});
      ie(s.source,2026,'switching_survey_June_August',{sample:['policyholders',s.surveySize],switched:['pct',s.switchedPct]});
      const report=(series,fields)=>ie(a.source,a.year,series,fields);
      report('samples',{premium:['pct_market',a.premiumsSamplePct],claims:['pct_market',a.claimsSamplePct],income:['pct_market',a.incomeSamplePct]});
      for(const [k,v] of Object.entries(a.claims))report('private_motor',{[k]:[k.endsWith('Eur')?'EUR_per_policy':'pct',v]});
      for(const group of ['income','underwritingCosts'])for(const [k,v] of Object.entries(a[group]))report(group,{[k]:['EUR_m',v]});
      for(const [k,v] of Object.entries(a.distribution)){
        const channel=['thirdPartySalesPct','thirdPartyServicesPct','thirdPartyTotalPct'].includes(k);
        report('distribution',{[k]:[channel?'pct_third_party_earned':'pct_gross_earned',v]});
      }
      for(const p of a.profit)ie(a.source,p.year,'operating_result',{
        current_year:['EUR_m',p.currentEurM],prior_reserves:['EUR_m',p.priorEurM],total:['EUR_m',p.operatingEurM]});
    }
    if(d.version>=7){
      const k=a.korea;
      const addKorea=(series,{year,...row})=>{
        const values={};
        for(const [name,value] of Object.entries(row)){
          if(value!==null)values[name]=[name.endsWith('Pct')?'pct':'KRW_m',value];
        }
        add(k.source,'South Korea',year,series,values);
      };
      for(const row of k.annual)addKorea('motor_market',row);
      for(const row of k.distribution)addKorea('motor_channels',row);
      for(const f of k.firms)for(const row of f.annual){
        const id=f.label==='Carrot'&&row.year===2025?'Carrot_Jan_Sep':f.label;
        addKorea('motor_'+id,row);
      }
    }
    const v=a.cnNev2025,u=a.uk2025;
    add('ia2','China',2025,'new_energy_vehicles',{exposure:['vehicles_m',v.unitsM],premiums:['CNY_bn',v.premiumsCnyBn],protection:['CNY_tn',v.limitsCnyTn],underwriting:['CNY_bn',v.underwritingCnyBn]});
    add('abi','UK',2025,'motor',{claims:['million',u.claimsM],payout:['GBP_bn',u.payoutGbpBn],vehicle_damage_approx:['GBP_bn',u.vehicleDamageApproxGbpBn],average_Q4:['GBP',u.q4Average]});
    return rows.map(row=>row.map(item=>typeof item==='number'?String(item):'"'+String(item).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
  }
  const api={ageSensitivity,ageLabel,agePrice,ageTotal,priceThreshold,channelFloor,floorText,periodRows,periodChange,periodShare,mixCases,mixCsv,sensitivity,growth,motorCsv,number,compact,usd,pct,diff,pure,motor,inputs,volume,line,estimate,years,series,driver,
    example,stress,channel,economics,assumptions,lossFields,salesFields,covers,exportsFor,csv,twoFactor,evidenceCsv};
  if(typeof document==='undefined'){
    globalThis.whyhumanoidMarket=Object.freeze(api);
    return;
  }
  const root=document.getElementById('market-size');
  if(!root)return;
  const d=JSON.parse(root.dataset.inputs);
  const el=id=>document.getElementById('mk-'+id);
  const put=(key,value)=>{root.querySelector('[data-rx="'+key+'"]').textContent=value};
  const width=(key,w)=>{root.querySelector('[data-width="'+key+'"]').setAttribute('width',String(w))};
  const inputsFor=group=>Array.from(root.querySelectorAll('input[data-'+group+']'));
  const all=Object.fromEntries(['param','loss','sales'].map(group=>[group,inputsFor(group)]));
  const controls=['csv','json','download-csv','download-json'];
  const bad=new Set();
  const valid=(group,node)=>{
    const failed=all[group].find(x=>!x.disabled&&(!x.validity.valid||!Number.isFinite(x.valueAsNumber)));
    const status=el(group==='param'?'status':group+'-status');
    if(failed){
      bad.add(group);
      status.textContent='Enter '+failed.min+' to '+failed.max+' in steps of '+failed.step+'. Results retain the last valid inputs.';
      failed.setAttribute('aria-invalid','true');
    }else{
      bad.delete(group);status.textContent='';
    }
    if(node && node.validity.valid && Number.isFinite(node.valueAsNumber))node.removeAttribute('aria-invalid');
    const blocked=bad.size!==0;
    for(const id of controls)el(id).disabled=blocked;
    el('export-note').textContent=blocked?'Correct the highlighted inputs before exporting.':'';
    return !failed;
  };
  const writeFields=(key,obj)=>{
    for(const node of all[key]){
      const name=node.dataset[key];
      node.disabled=!(name in obj);
      node.closest('label').hidden=node.disabled;
      node.removeAttribute('aria-invalid');
      node.required=!node.disabled;
      if(!node.disabled)node.value=String(obj[name]);
    }
    valid(key);
  };
  const readFields=key=>Object.fromEntries(all[key].filter(x=>!x.disabled).map(x=>[x.dataset[key],x.valueAsNumber]));
  const current=()=>Number(el('segment').value);
  let custom,changed=false;
  function showGroup(){
    const i=current(), g=custom[i];
    writeFields('param',g);
    el('detail').textContent=d.segments[i].cover;
    el('unit-note').textContent=g.metric==='stock'?'Growth is net of retirements. Do not remove a second cohort.':
      (g.metric==='sales'?'Growth applies to annual sales. ':'Use annual shipments in units. ')+'Years in use sets the number of surviving cohorts.';
  }
  function showAges(year,label){
    if(!el('age-results'))return;
    const v=ageSensitivity(custom,year);
    put('age-name',label+' · '+year);
    put('age-new',number(v.newPaid));
    put('age-older',number(v.olderPaid));
    put('age-threshold',priceThreshold(v));
    for(const row of v.results){
      const id='age-'+row.factorPct;
      put(id+'-price',agePrice(row.priceUsd));
      put(id+'-total',ageTotal(row.totalUsd));
      put(id+'-share',ageLabel(row.sharePct));
      width(id,row.sharePct??0);
    }
  }
  function showPeriod(year,label){
    // A cached page from a previous edition can load the newer script.
    if(!el('time-results'))return;
    const rows=periodRows(custom,year);
    el('time-results').hidden=!rows;
    el('time-empty').hidden=!!rows;
    if(!rows)return;
    put('time-name',label+' · '+year);
    put('time-change',periodChange(rows));
    for(const row of rows){
      const key='time-'+row.id;
      put(key+'-amount',usd(row.total));
      put(key+'-share',periodShare(row));
      const rect=el(key).querySelectorAll('rect');
      rect[1].setAttribute('width',String(row.first));
      rect[2].setAttribute('x',String(row.first));
      rect[2].setAttribute('width',String(row.second));
    }
  }
  function update(){
    const y=Number(el('year').value);
    const p=estimate(custom,y),s=driver(custom,y);
    const label=changed?'Custom':d.cases[Number(el('preset').value)];
    put('case',label);
    showPeriod(y,label);
    showAges(y,label);
    put('year',y);
    put('total',usd(p.premium));put('paying',number(p.paid));
    put('relative',pct(p.premium/motor(d)*100,3));
    for(const r of p.rows){
      const share=p.premium?r.premium*100/p.premium:0;
      width(r.id,share);
      const values={active:number(r.active),counted:number(r.counted),take:pct(r.take),paid:number(r.paid),
        price:'$'+number(r.price,Number.isInteger(r.price)?0:2),premium:usd(r.premium),amount:usd(r.premium),
        share:p.premium?pct(share):'—'};
      for(const [k,v] of Object.entries(values))put(r.id+'-'+k,v);
    }
    put('without',usd(s.withoutHumanoids));put('lift','+'+usd(s.plusFive));
    put('raw',usd(s.noOverlap));put('erosion',usd(s.priceDrop));
    const b=growth(custom);
    const signed=v=>(v>0?'+':'')+usd(v);
    put('bridge-start',usd(b.start));put('bridge-end',usd(b.end));
    put('bridge-stock',signed(b.stock));put('bridge-take',signed(b.adoption));
    put('bridge-rate',b.cagr===null?'No starting premium':pct(b.cagr));
    put('fast-total',usd(p.premium));put('fast-year',y);
    put('fast-segment',usd(p.rows[current()].premium));
    const first=series(custom).find(v=>v.rows[1].premium>v.rows[0].premium);
    el('cross').textContent=first?(first.year===2030?'Humanoid premiums already exceed industrial premiums at the start of this window in 2030.':
      'Humanoid premiums first exceed industrial premiums in '+first.year+' within this window.'):
      'Humanoid premiums do not exceed industrial premiums from 2030 through 2035.';
  }
  function startCase(){
    custom=inputs(d,Number(el('preset').value));
    changed=false;showGroup();update();
  }
  el('preset').addEventListener('change',startCase);
  el('year').addEventListener('change',update);
  el('segment').addEventListener('change',()=>{showGroup();update()});
  el('reset').addEventListener('click',()=>{
    el('preset').value='1';el('year').value='2035';el('segment').value='1';
    startCase();
  });
  for(const node of all.param)node.addEventListener('input',()=>{
    if(!valid('param',node))return;
    changed=true;
    Object.assign(custom[current()],readFields('param'));update();
  });
  function claims(){
    const k=el('cover').value;
    const rows=d.motor.usPaid;
    const delta=diff(pure(rows.find(x=>x.year===2019)[k]),pure(rows.at(-1)[k]));
    put('cover',covers[k]);put('move',(delta>0?'+':'')+pct(delta));
    rows.forEach((v,i)=>{
      const cost=pure(v[k]);
      put('loss-'+i,'$'+number(cost,2));width('loss-'+i,cost/2.5);
    });
    el('claim-details').textContent=rows.filter(v=>[2019,2024].includes(v.year)).map(v=>
      v.year+' · '+number(v[k][0],2)+' claims × $'+number(v[k][1])+' ÷ 100 = $'+number(pure(v[k]),2)+'.').join(' ');
  }
  function stressResult(){
    const z=stress(readFields('loss'));
    put('loss-cost',usd(z.losses));put('loss-fair',usd(z.breakEven));put('loss-cr',pct(z.combined));put('loss-shock',pct(z.stressed));
    el('stress').textContent=usd(z.balance)+' before the extra loss, '+usd(z.stressedBalance)+' afterwards.';
  }
  function revenueResult(){
    const v=readFields('sales'),r=economics(v);
    if(el('fee-floor'))el('fee-floor').textContent=floorText(v);
    put('sales-units',number(r.bound,Number.isInteger(r.bound)?0:2));
    put('sales-premium',usd(r.premium));put('sales-fee',usd(r.fee));put('sales-net',usd(r.contribution));
    el('break').textContent=r.minBound===null?'A non-positive contribution per machine cannot fund fixed costs.':
      'At $'+number(r.unit,2)+' per unit after variable costs, '+number(r.minBound)+' paying units cover the fixed cost.';
  }
  for(const [key,defaults,fn] of [['loss',example,stressResult],['sales',channel,revenueResult]]){
    const reset=()=>{writeFields(key,defaults);fn()};
    for(const node of all[key])node.addEventListener('input',()=>{if(valid(key,node))fn()});
    el(key+'-reset').addEventListener('click',reset);
    reset();
  }
  function save(kind){
    if(bad.size&&(kind==='csv'||kind==='json'))return;
    const rows=kind!=='json';
    const contents=kind==='motor'?motorCsv(d):kind==='evidence'?evidenceCsv(d):kind==='mix'?mixCsv(d):
      rows?csv(d,custom):JSON.stringify(exportsFor(d,custom,readFields('loss'),readFields('sales')),null,2)+'\n';
    const url=URL.createObjectURL(new Blob([contents],{type:(rows?'text/csv':'application/json')+';charset=utf-8'}));
    const a=document.createElement('a');
    a.href=url;
    const name=({motor:'motor-evidence',evidence:'robot-evidence',mix:'insurance-combinations'})[kind]||'robot-insurance-market';
    a.download='whyhumanoid-'+name+'-'+d.date+(rows?'.csv':'.json');
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  el('mix-csv').addEventListener('click',()=>save('mix'));
  el('motor-csv').addEventListener('click',()=>save('motor'));
  el('evidence-csv').addEventListener('click',()=>save('evidence'));
  for(const id of controls)el(id).addEventListener('click',()=>save(id.endsWith('csv')?'csv':'json'));
  el('cover').addEventListener('change',claims);
  startCase();claims();
  root.classList.add('mk-ready');
})();
