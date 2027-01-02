import assert from 'node:assert/strict';

// Alternative annual covers for one qualifying aircraft. No default bundle.
const liability=[
  ['S',4200,7100,12100],['A',4900,7800,12700],['B',7500,12100,14500],
  ['C',8700,14100,17000],['Rental B',11250,18150,21750],['Rental C',13050,21150,25500]
];
const hull=[['A',8],['B',11],['C',14],['Rental B',17],['Rental C',21]];
// Multi-brand JULC is a separate programme. Compare each rate within its own schedule.
const julcLiability=[
  ['A',8900,14400,15500],['B',10800,17400,20900],['C',11900,19300,23300],
  ['Rental B',13000,20900,25100],['Rental C',14300,23200,28000]
];
const julcHull=[['A',9],['B',12],['C',16],['Rental B',18],['Rental C',24]];
const julcValue=[400000,100000]; // aircraft and controller in the published Plan A example
const julcAmount=rate=>julcValue.reduce((sum,value)=>sum+10*Math.round(value*rate/1000),0);

export function hireComparisons(){
  const price=(list,plan)=>list.find(x=>x[0]===plan)[1];
  return [
    ['JULC','Liability',julcLiability],['DJI','Liability',liability],
    ['JULC','Equipment',julcHull],['DJI','Equipment',hull]
  ].map(([programme,cover,list])=>{
    const standard=price(list,'B'),rental=price(list,'Rental B');
    return {programme,cover,standard,rental,increase:100*(rental-standard)/standard};
  });
}
// Use the separate rounded component amounts in the published Agras table.
const t25=[
  ['Aircraft and controller',1539000+176000,123480,169780],
  ['Granule spreader',152000,10940,15050],['Nozzles',88000,6340,8710]
];
const farm=[['A',100,10720],['B',100,9010],['C',300,14050],['D',300,11790],['E',500,15950],['F',500,13370]];
const renewal=[['First year',88500],['Fifth year',82500]];
const county=[['Equipment',20000,8,1600],['Liability',100000,0.3,300],['Liability',200000,0.3,600],['Liability',300000,0.3,900]];
const total=i=>t25.reduce((sum,row)=>sum+row[i],0);
const amount=rate=>[160000,40000].reduce((sum,value)=>sum+10*Math.round(value*rate/1000),0);
const onHire='Paid rental';
const loan='Eligible business borrower in Japan';
const who=plan=>plan.startsWith('Rental')?onHire:['B','C'].includes(plan)?loan:'Base use subject to eligibility';

export function tariffRows(){
  const rows=[];
  const add=(record,source,cover,plan,condition,base,limit,pct,premium,method,retention,fee=null,subsidy=null)=>{
    const country=record==='haiyan'?'China':'Japan';
    rows.push({country,record,source,cover,plan,condition,base,limit,pct,premium,method,retention,fee,subsidy});
  };
  for(const [plan,...prices] of liability){
    prices.forEach((v,i)=>add('dji-liability','aero-liability','DJI liability',plan,
      who(plan)+'. Combined per accident. No discounts or optional cyber cover.',null,[1e8,5e8,1e9][i],null,v,'Published premium','Zero'));
  }
  for(const [plan,rate] of hull)add('dji-hull','aero-hull','DJI equipment',plan,who(plan)+'. Non-agricultural example with controller.',
    200000,null,rate,amount(rate),plan==='A'?'Published example':'Calculated from rate','Zero');
  for(const [plan,...prices] of julcLiability){
    prices.forEach((v,i)=>add('julc-liability','julc-liability','JULC liability',plan,
      who(plan)+'. Combined per accident. No discounts or optional cyber cover. Check local distribution and plan eligibility.',
      null,[1e8,5e8,1e9][i],null,v,'Published premium','Zero on the main schedule'));
  }
  for(const [plan,rate] of julcHull)add('julc-hull','julc-hull','JULC equipment',plan,
    who(plan)+'. Aircraft 400000 and controller 100000. No discounts. Check model eligibility.',
    julcValue[0]+julcValue[1],null,rate,julcAmount(rate),plan==='A'?'Published example':'Calculated from rate',
    '1% of insured value. Example lists 4000 for aircraft and 1000 for controller');
  for(const [i,plan] of ['A','B'].entries())add('dji-hull','aero-t25','DJI Agras T25 equipment',plan,
    'Aircraft, controller, spreader and nozzles. Agricultural schedule. Paid hire needs a separate price.',
    total(1),null,null,total(i+2),i?'Sum of published components':'Published example','Zero');
  for(const [year,v] of renewal)add('kyoei-hull','japan-farm','Agricultural equipment',year,
    (year==='First year'?'Grade 0':'Grade minus 4 after four accident-free renewals')+'. No options or fleet discount.',
    1500000,null,null,v,'Published example','Zero for first accident, then 100000, then 150000 each within year. Check payment share.');
  for(const [plan,limit,v] of farm)add('kyoei-liability','japan-farm-liability','Agricultural liability',plan,
    ['A','C','E'].includes(plan)?'Includes eligible co-owners, business borrowers and cross-liability':'Check parties and loan terms',
    null,limit*1e6,null,v,'Published premium','Zero');
  for(const [cover,v,rate,price] of county)add('haiyan','haiyan-schedule',cover,'Haiyan County',
    'Agricultural use. One liability limit per example. Check equipment valuation and proportional settlement.',
    cover==='Equipment'?v:null,cover==='Liability'?v:null,rate,price,'Published premium before subsidy','Higher of 1000 or 10% of loss',null,price/2);
  add('shimonoseki','shimo-hire','DJI Agras T25 rental','Optional charge','Two days and one night. Carrier and underlying premium unknown.',
    null,null,null,null,'Published renter fee','Unknown',11000);
  return rows;
}

export function airFile(sources,make){
  return make('drone-prices.csv','Drone rates and rental charge',
    ['market','currency','coverage_record_id','cover_or_service','plan','conditions','insured_value','liability_limit','annual_rate_pct',
      'annual_premium_before_support','public_support_per_year','optional_fee_per_hire','basis','deductible','source_url'],
    tariffRows().map(r=>[r.country,r.country==='Japan'?'JPY':'CNY',r.record,r.cover,r.plan,r.condition,r.base,r.limit,r.pct,
      r.premium,r.subsidy,r.fee,r.method,r.retention,sources[r.source].url]));
}

// Core payment only, before any incidental expense benefit or policy cap.
export function core(loss,grade,occurrence){
  assert(Number.isSafeInteger(grade)&&grade>=-10&&grade<=6);
  assert(Number.isSafeInteger(occurrence)&&occurrence>0&&Number.isFinite(loss)&&loss>=0);
  const deductible=occurrence===1?0:occurrence===2?100000:150000;
  const share=grade<=0?100:[70,60,50,40,30,30][grade-1];
  return Math.max(loss-deductible,0)*share/100;
}

export function validateComparisons(d,ids){
  const c=d.observations.drones.china2024;
  assert.deepEqual(c.sources,['pingair','caac24']);
  assert([...c.sources,'caac25'].every(id=>ids.has(id)));
  assert([c.premiumCnyM,c.registered,c.flightHours,d.observations.drones.chinaRegistered,d.observations.drones.chinaFlightHours]
    .every(x=>Number.isSafeInteger(x)&&x>0));
  const uk=d.motor.uk2026;
  assert.deepEqual(uk.map(r=>r.quarter),['Q1','Q2','Q3']);
  uk.forEach((r,i)=>{
    assert(ids.has(r.source)&&r.source==='abi26'+(i+1));
    assert([r.payoutGbpBn,r.averagePriceGbp].every(x=>Number.isFinite(x)&&x>0));
    for(const k of ['averageClaimGbp','windscreenGbp','accidentalDamageGbp']){
      const missing=k==='accidentalDamageGbp'?i!==0:i===0;
      assert(missing?r[k]===null:Number.isFinite(r[k])&&r[k]>0);
    }
  });
}

export function ukPrices(uk,{table,refs,n,pct}){
  const [,q2,q3]=uk;
  const price=v=>v===null?'n/a':'£'+n(v);
  return `<div class="mr-focus" id="motor-uk">
    <h4 class="mr-sub">When sensors get expensive, follow the repair bill</h4>
    <p>From Q2 to Q3 of 2026 UK motorists paid £${n(q2.averagePriceGbp-q3.averagePriceGbp)} less for cover on average. The average windscreen claim rose ${pct(100*(q3.windscreenGbp/q2.windscreenGbp-1))}. A robot fleet can face similar pressure from cameras and calibration. Track repair cost per damaged component separately from the annual policy price.</p>
    ${table('UK motor insurance · ABI, 2026',['Quarter','Price paid','Paid out','Mean claim','Windscreen','Accidental damage'],
      uk.map(r=>[r.quarter,price(r.averagePriceGbp),'£'+n(r.payoutGbpBn,1)+'bn',price(r.averageClaimGbp),price(r.windscreenGbp),price(r.accidentalDamageGbp)]))}
    <small>Prices are average premiums. Payments cover the quarter. Claim columns are averages for different groups of claims. The Q1 damage figure cannot fill the missing all-claims figure. “n/a” means we have no comparable value here.</small>
    ${refs('abi261','abi262','abi263')}</div>`;
}

export function airExample({sources,drones,records,table,details,lineBar,link,n,pct,refs}){
  const c=drones.china2024;
  const change=(a,b)=>pct(100*(b/a-1));
  const links=(...ids)=>'<div class="mr-refs">'+ids.map(id=>link(sources[id].url,sources[id].name)).join(' ')+'</div>';
  const open=(id,desc)=>{
    assert(records.some(row=>row.id===id));
    return `<a href="#${id}" data-open="${id}">${desc} →</a>`;
  };
  const full=county[0][3]+county.at(-1)[3];
  const japan=[liability[1],liability[2],liability[4]];
  const bars=japan.map(([plan,v])=>`<div class="mr-index-row"><span>${plan}</span><b>¥${n(v)}</b>${lineBar(v/120)}</div>`).join('');
  const limits=table('DJI liability · annual JPY per eligible aircraft',['Plan','¥100m limit','¥500m limit','¥1bn limit'],
    liability.map(([plan,...v])=>[plan,...v.map(x=>n(x))]));
  const equipment=table('DJI equipment · non-agricultural example',['Plan','Annual rate','Annual JPY'],
    hull.map(([plan,rate])=>[plan,pct(rate,0),n(amount(rate))]));
  const hire=hireComparisons();
  const hireBars=hire.map(r=>`<div class="mr-index-row"><span>${r.programme} · ${r.cover}</span><b>+${pct(r.increase)}</b>${lineBar(100*r.increase/60)}</div>`).join('');
  const julcLimits=table('JULC liability · annual JPY per eligible aircraft',['Plan','¥100m limit','¥500m limit','¥1bn limit'],
    julcLiability.map(([plan,...v])=>[plan,...v.map(x=>n(x))]));
  const julcEquipment=table('JULC equipment · JPY 400,000 aircraft and JPY 100,000 controller',['Plan','Annual rate','Annual JPY'],
    julcHull.map(([plan,rate])=>[plan,pct(rate,0),n(julcAmount(rate))]));
  const hireValues=table('Japan · Plan B and paid hire',['Programme','Cover','B','Rental B','Change'],
    hire.map(r=>{
      const unit=v=>r.cover==='Liability'?'¥'+n(v):pct(v,0);
      return [r.programme,r.cover,unit(r.standard),unit(r.rental),'+'+pct(r.increase)];
    }));
  const parts=table('Agras T25 · annual JPY by component',['Item','Value','Plan A','Plan B'],
    [...t25,['Combined',total(1),total(2),total(3)]].map(([label,...v])=>[label,...v.map(x=>n(x))]));
  const grades=table('Kyoei · core payment on a hypothetical JPY 400,000 loss',['Accident in term','Deductible','Grade 0','Grade 3'],
    ['First','Second','Third or later'].map((label,i)=>[label,n([0,100000,150000][i]),n(core(400000,0,i+1)),n(core(400000,3,i+1))]));
  const ag=table('Kyoei agricultural liability · annual JPY per drone',['Plan','Limit','Premium','Extended parties'],
    farm.map(([plan,m,v],i)=>[plan,'¥'+m+'m',n(v),i%2?'Base':'Extended']));
  return `<div class="mr-halves mr-notes mr-focus" id="drone-pricing"><div>
    <span class="eyebrow">China · market size</span><h4>What does a registered drone tell us?</h4>
    <p>A Chinese insurance study puts 2024 drone premiums at <b>CNY ${n(c.premiumCnyM)} million</b>. Dividing by the ${n(c.registered)} drones registered at year-end gives CNY ${n(c.premiumCnyM*1e6/c.registered,2)} per registration. That ratio uses a market estimate and a registry count. We do not know the number insured, the coverage mix or the average premium paid.</p>
    <p>Registrations grew ${change(c.registered,drones.chinaRegistered)} in 2025. Flight hours grew ${change(c.flightHours,drones.chinaFlightHours)}. Applying either growth rate to premiums assumes prices and participation that we cannot verify. The study’s 2030 projection covers a wider range of aircraft.</p>
    ${details('Check the denominators',table('China · civil aviation statistics',['Year','Registered at year-end','Hours flown in year'],
      [[2024,n(c.registered),n(c.flightHours)],[2025,n(drones.chinaRegistered),n(drones.chinaFlightHours)]])+
      '<p>Fleet growth within each year also changes the ratio. An end-of-year stock cannot measure time insured. Drones stay outside the five-segment scenarios.</p>')}
    ${refs('pingair','caac24','caac25')}</div>
    <figure class="mr-panel mr-index"><figcaption>Paid hire changes the price<small>Japan · DJI liability · annual JPY · ¥100m limit</small></figcaption>
      ${bars}
      <small>Zero to ¥12,000. Combined injury and property limit per accident. No deductible, discounts or optional cyber cover in these examples.</small>
      <p>Plan A is a starting point. B adds eligible business borrowers in Japan. The schedule charges ${pct(100*(japan[2][1]/japan[1][1]-1),0)} more for Rental B than B at all three limits. Ask who controls a rented humanoid and whether money changes hands before pricing cover.</p>
      ${details('All six plans and three limits',limits+'<p>Check aircraft eligibility, especially for S. C and Rental C include overseas extensions subject to conditions. A paid loan requires a rental plan.</p>')}
      ${links('aero-liability','aero-borrower')}
      <a href="./drone-prices.csv" download>Drone premiums and hire charge · CSV ↓</a>
    </figure></div>
    <div class="mr-halves mr-notes mr-focus" id="paid-hire">
      <div>
        <span class="eyebrow">From cars to robots · the job at the time of loss</span>
        <h4>When does a loan become a rental?</h4>
        <p>Two UK motor complaints show why the job matters. One driver had business cover and was delivering food for payment. The insurer declined the claim and the ombudsman agreed. In another case the car had been parked at work. The ombudsman found insufficient evidence of a delivery and told the insurer to reconsider. The £200 award was for distress and inconvenience.</p>
        ${links('fos-food-use','fos-commute')}
        <p>For a humanoid, record who had control, the task, the fee and the exact handover time. A free demonstration and tomorrow’s paid booking can involve the same robot and very different cover.</p>
        <p>RoboReady quotes a staffed Unitree G1 from <b>£1,750 a day</b> before VAT, including public liability. That is the full hire price. For a drone from heliguy, the renter must bring proof of equipment cover for the full hire period.</p>
        ${details('What should a rental invoice tell us?',
          '<p>Aerialworx gives a typical quote of £10 to £20 for a week. Its example goes up to £1m of liability, but clause 9.1 requires more than £1m. Ask for the actual schedule. Check who can take control and who pays the excess.</p>'+
          '<p>In Japan, Drone Rental Net includes third-party liability. For a Mini 4 Pro it separately caps eligible repairs at ¥12,000. The cap is an operator benefit. Its liability insurance carries a ¥50,000 deductible per accident.</p>'+
          links('robo-ready','robo-fees','heliguy-proof','aerial-example','aerial-terms','net-wording','net-repair')+
          '<div class="mr-refs">'+open('roboready','G1 event hire')+open('aerial-hire','One-week example')+open('jp-net-repair','Repair cap')+'</div>')}
        ${details('Who does a pilot licence protect?',table('Japan · DPA licence cover · choose one use',['Use','Insured party','Territory','Liability limit'],[
          ['Business','Affiliated company or sole trader','Japan','¥10m'],
          ['Hobby','Licence holder','Japan and abroad','¥20m']
        ])+'<p>Each limit combines injury and property damage per person and per accident. Both deductibles are zero. Eligible pilots must finish registration and the online course. They can change the use only at the two-year renewal. Neither choice covers the drone itself. These are limits on bundled cover. The separate premium is unknown.</p>'+
        links('dpa-use','dpa-licence')+'<div class="mr-refs">'+open('dpa-licence-cover','Licence terms')+'</div>')}
        <div class="mr-refs"><a href="#risk-paid-use">Check a paid handover →</a> <a href="#history-orca-update">Two controllers, one loss →</a></div>
      </div>
      <figure class="mr-panel mr-index">
        <figcaption>How much more does paid hire cost?<small>Japan · increase from Plan B to Rental B within each programme</small></figcaption>
        ${hireBars}
        <small>Scale from 0% to 60%. We divide the change by the standard B price. Liability compares annual premiums at a ¥100m limit. Equipment compares annual rates on insured value.</small>
        <p>JULC liability rises from ¥${n(hire[0].standard)} to ¥${n(hire[0].rental)}. Equipment rises from ${pct(hire[2].standard,0)} to ${pct(hire[2].rental,0)} of value. Applying one multiplier to both would miss that difference.</p>
        ${details('Check the premiums, percentages and deductibles',hireValues+julcLimits+julcEquipment+
          '<p>Aeroentry lists both programmes. The aircraft and terms can differ. These are two schedules, not independent samples of losses. We exclude optional cover and discounts. JULC excludes rental plans from its training discount.</p>'+
          '<p>JULC illustrates Plan A. We applied the other annual rates to the same values. Its equipment deductible is 1% of insured value. The DJI non-agricultural example above has no deductible. The liability schedules show zero for the principal cover.</p>'+
          '<p>JULC limits borrower cover to eligible businesses in Japan. A paid loan needs a rental plan. If the owner sells the aircraft, the new user must apply for cover. A repair that changes the serial number requires notification.</p>'+
          links('julc-loan','julc-eligibility','julc-waiver','julc-exclusions','aero-borrower','aero-hull'))}
        <p>Use the comparison to ask for separate prices by activity. These drone rates stay outside the humanoid scenarios.</p>
        ${links('julc-liability','julc-hull','aero-liability')}
        <div class="mr-refs">${open('julc-liability','Liability')} ${open('julc-hull','Equipment')} <a href="./drone-prices.csv" download>All annual figures and the rental fee · CSV ↓</a></div>
      </figure>
    </div>
    <div class="mr-halves mr-notes">
     <div><h4>Buying protection and hiring the same model</h4>
     <p>In Japan the published Plan A example for a DJI Agras T25 costs ¥${n(total(2))} a year for a ¥${n(total(1))} package. Adding Plan B’s published component premiums gives ¥${n(total(3))}. Paid hire requires separate terms.</p>
     <p>A rental school lists an optional ¥11,000 charge alongside a ¥50,000 two-day hire. Its underlying premium and insurer are unknown. Counting the fee as another policy would overstate the market.</p>
     ${details('Compare the T25 components and a standard drone',parts+
      `<p>These are the agricultural schedule’s rounded amounts. The equipment example excludes spare batteries and chargers.</p>${equipment}
      <p>For a different aircraft worth ¥160,000 with a ¥40,000 controller, the provider illustrates Plan A. We applied the listed rates to each component for the other plans. B adds replacement hire and a limited waiver of recovery rights. Rental B costs ${change(hull[1][1],hull[3][1])} more than B. Always compare equipment cover separately from liability.</p>`)}
     ${links('aero-t25','aero-hull','shimo-hire')}
     <div class="mr-refs">${open('dji-hull','Equipment cover')} ${open('shimonoseki','Rental terms')}</div></div>
     <div><h4>One premium, two payers</h4>
     <p>Haiyan County’s 2024 farm schedule lists CNY 1,600 for CNY 20,000 of equipment and CNY 900 for CNY 300,000 of liability cover. The example totals <b>CNY ${n(full)}</b> per year. With 50% public support, the buyer would pay CNY ${n(full/2)}. Count the full premium once.</p>
     <p>The notice sets the deductible at CNY 1,000 or 10% of the loss, whichever is higher. Insuring a machine below its actual value can reduce payment further. Check current local eligibility and funding.</p>
     ${links('haiyan-schedule')}
     <div class="mr-refs">${open('haiyan','County schedule')} <a href="#case-tongling">A separate Chinese repair claim →</a></div>
     </div></div>
    <div class="mr-halves mr-notes"><div>
      <h4>A claims history can change the next payment</h4>
      <p>Kyoei’s Japanese agricultural example starts at ¥${n(renewal[0][1])} a year on ¥1.5m of equipment. With four qualifying accident-free renewals it reaches ¥${n(renewal[1][1])}, a ${pct(100*(1-renewal[1][1]/renewal[0][1]))} saving before any fleet discount or options.</p>
      <p>The renewal grade also affects the share of damage paid. A qualifying accident at grade 0 can take the next term to grade 3. On a new ¥400,000 eligible first loss, that can cut the core payment from ¥400,000 to ¥200,000.</p>
      ${details('How the grade and deductible interact',grades+
      '<p>At renewal a qualifying accident adds three grades. An eligible accident-free year removes one. Grades range from −10 to 6. The share is 100% through grade 0, then 70%, 60%, 50%, 40%, 30% and 30%. The deductible depends on the accident count within that term.</p><p>We use damage after salvage, subtract the deductible and apply the grade percentage. This example excludes extra benefits and assumes sufficient cover. It does not document a payment.</p>'+ag+
      '<p>Each limit applies per person, per accident and across the term. A, C and E extend cover to qualifying co-owners and business borrowers and include cross-liability. Check loan documentation. A spray drifting beyond the intended plot and spraying the wrong plot can trigger different outcomes.</p>')}
      ${links('japan-farm','japan-farm-liability')}
      <div class="mr-refs">${open('kyoei-hull','Renewal example')} <a href="#risk-drift">Spray drift →</a></div></div>
     <div><h4>Which business earns the premium?</h4>
      <p>MAPFRE Brazil lists professional drone insurance. In Australia, AGX describes a referral to an independent provider with possible commission. In China, an insurer paid an authorised repair shop directly after an XAG drone was damaged. These are three different roles in distribution and service.</p>
      <p>For a humanoid fleet, identify the carrier, the party earning any distribution fee and the workshop that settles the repair bill. Record any time without a replacement. A single loss can involve all three firms and still produce only one repair payment.</p>
      ${details('Who can put a name on the policy?',
        '<p>UP Digital says licensed intermediaries can show their logo on a quote, policy and certificate. It identifies Tokio Marine Kiln as capacity provider for drones. ATA separately describes underwriting commercial robotics through licensed producers. Neither description confirms that a third-party brand can sell a particular policy in another country.</p>'+
        '<p>For a like-for-like comparison, ask for a specimen certificate, the local issuer, the intermediary’s role, the claims contact and the fee. Check the right to issue locally separately from the territory where a robot can work.</p>'+
        links('up-aviation','ata-robotics','ata-role','ata-capacity')+
        '<div class="mr-refs"><a href="#risk-brand-and-carrier">Check a branded certificate →</a> <a href="#risk-hired-sensor">Check the payload →</a></div>')}
      ${links('mapfre-line','agx-referral','tongling-operator')}
      <div class="mr-refs">${open('mapfre-drone','Brazilian cover')} ${open('xag-pingan','Repair channel')}</div></div></div>
    <div class="mr-halves mr-notes mr-focus" id="uk-claims">
      <div>
        <span class="eyebrow">UK · five ombudsman decisions</span>
        <h4>What did the settlement cover?</h4>
        <p>As with a motor policy, a liability limit tells us little about the cost of replacing the owner’s machine. One drone buyer chose <b>£1 million</b> of liability cover. The schedule left the aircraft uninsured. The ombudsman accepted the decision to decline the loss claim.</p>
        <p>In another case, a business replaced its robot mower after receiving an initial figure of around £7,000 for three stolen items. The outbuilding limit reduced the settlement to <b>£3,000 for the lot</b>. The decision does not say how much went to the mower.</p>
        <div class="mr-refs"><a href="#history-uk-store">Follow the theft claim →</a> <a href="#risk-shared-limit">Check a shared limit →</a></div>
        <p>These are individual disputes. They cannot tell us the share of claims an insurer pays. The table dates refer to decisions. Losses occurred earlier.</p>
      </div>
      <div>
        ${table('UK decisions · what the figures mean',['Decision','Evidence','Amount for the robot'],[
          ['<a href="#case-uk-liability">Feb 2022</a>','£1m liability limit','Drone loss declined'],
          ['<a href="#case-uk-camera">Jul 2024</a>','£1,300 for camera and lens','Drone excluded'],
          ['<a href="#case-uk-mower">Aug 2024</a>','£3,000 for three items','Mower share unknown'],
          ['<a href="#case-uk-portable">Sep 2024</a>','Claim to be reconsidered','Payment unknown'],
          ['<a href="#case-uk-hire-car">Oct 2024</a>','Ownership questioned','Claim declined']
        ])}
        ${details('Check the decisions and policy schedules',
          '<p>A goodwill offer, compensation for poor service and a discount on renewal are different from a payment to replace a robot. Check each amount against the underlying property and the actual policy.</p>'+
          links('fos-3292939','fos-4882679','fos-4921079','fos-4986880','fos-5015477')+
          '<p>A separate 2025 distributor review identifies Starr and Coverdrone and distinguishes equipment from liability. It cannot establish the terms of a 2021 purchase.</p>'+
          links('uk-starr-commercial','uk-starr-rec'))}
        <div class="mr-refs"><a href="#risk-listed">Find the machine on the schedule →</a></div>
      </div>
    </div>
    ${details('Market value or replacement cost? A South African example',
      '<p>Hollard describes replacement value for drones up to 86 kg with equipment cover up to ZAR 4 million. One iTOO product guide lists market value, 177 kg and ZAR 5 million on PDF page 32. The iTOO overview also mentions 30 kg and ZAR 2 million. A higher limit can still give a smaller payment if the valuation basis changes.</p>'+
      '<p>Ask which version applies to the actual model and flight. For a hired humanoid, check how the insurer values a used robot and whether it covers remapping, calibration and replacement hire.</p>'+
      links('hollard-uas','itoo-full','itoo-overview','itoo-card')+'<div class="mr-refs">'+open('itoo-drone','Compare the published terms')+'</div>')}`;
}
