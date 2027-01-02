import '../insurance/autonomy.js';
const {annualLoss,renewal,bill,format}=globalThis.whyhumanoidAutonomy;

export const matched=[
  ['All insured vehicles',93.7,95.2],
  ['Vehicles from model year 2020',92.3,94.6],
  ['2020 or newer with driver assistance',91.9,94.3],
  ['Best-performing manufacturer group, 2020 or newer',90.9,92.7],
  ['Drivers aged 35 to 65 in that manufacturer group',90.4,92.2]
];
const thirdParty=['Property damage','Bodily injury'];
// Order: claims, open claims, rate, lower/upper 95% confidence limits.
// Each human comparison shares the very same Waymo observations.
const early=[[9,2,0.36,0.163,0.675],[2,2,0.08,0.010,0.285]];
const comparisons=[
  ['Overall driving population',[78,3.08,3.063,3.088,88],[26,1.04,1.035,1.047,92]],
  ['Model years 2018 to 2021',[63,2.49,2.461,2.515,86],[21,0.82,0.809,0.839,90]]
];
export const premiumCut=19;
const renewalRatio=[50,40], mileDiscount=50;

export function autonomyFiles(sources,make) {
  const url=id=>sources['av-'+id].url;
  const page='https://whyhumanoid.com/insurance/#motor-autonomy';
  const claims=make('autonomy-claims.csv','Liability claims per mile',[
    'study','operator','operator_period_start','operator_period_end','operator_million_miles','human_comparator','third_party_claim_type',
    'reported_reduction_pct','operator_claims','of_which_open','operator_claims_per_million_miles','operator_95ci_low','operator_95ci_high',
    'expected_human_claims_at_same_mileage','human_claims_per_million_miles','human_95ci_low','human_95ci_high',
    'scope','source_url','related_source_url','comparison_url'
  ],[
    ...comparisons.flatMap(([label,...risks])=>risks.map(([expected,rate,lo,hi,reduction],i)=>[
      '2024','Waymo','2018-01-01','2024-07-31',25.3,label,thirdParty[i],reduction,
      ...early[i],expected,rate,lo,hi,
      'Valued 2024-11-30. Same ten collisions across comparisons. Rates and expectations as published. Human mileage estimated. Windows overlap. Do not sum.',
      url('waymo25'),url('waymo24'),page
    ])),
    ...matched.flatMap(([label,...reductions])=>reductions.map((reduction,i)=>[
      '2026','Waymo','2019-01-01','2026-03-31',220.7,label,thirdParty[i],reduction,
      null,null,null,null,null,null,null,null,null,
      'Paid or reserved. Five US areas. Each comparison uses the same operator miles. Blank fields unavailable in the public summaries. Windows overlap. Do not sum.',
      url('waymo'),url('swiss'),page
    ]))
  ]);
  const prices=make('autonomy-premiums.csv','Renewal and mileage comparisons',[
    'entity','published','reference_period','subject','basis','measure','percent','approximate','limitation','source_url','related_source_url','comparison_url'
  ],[
    ...renewalRatio.map((ratio,i)=>['Pony.ai','2026-11-18',i?'Reported renewal':'2025','Gen-7 Robotaxi','Premium per human-driven taxi','Ratio to benchmark',ratio,'Yes',
      'Operator report. No absolute premium, matched terms or location for the benchmark.',url('ponysec'),url('ponypress'),page]),
    ['Pony.ai','2026-11-18','Reported renewal','Gen-7 Robotaxi','Prior-year premium per Gen-7 car','Year-on-year reduction',premiumCut,'As reported',
      'Separate disclosure. Do not derive from rounded ratios to another fleet.',url('ponysec'),url('ponypress'),page],
    ['Lemonade','2026-08-03','Tennessee announcement','Tesla FSD (Supervised)','Eligible per-mile rate','Advertised reduction',mileDiscount,'As advertised',
      'Driver supervision required. No annual premium disclosed here.',url('lemonade2'),url('teslafsd'),page],
    ['Roamly','2026-04-28','Commercial announcement','Tesla FSD via Wheelbase','Eligible per-mile rate','Advertised reduction',mileDiscount,'As advertised',
      'Mobilitas capacity. Eligibility and jurisdiction matter. No annual premium disclosed here.',url('roamly'),url('teslafsd'),page]
  ]);
  return [claims,prices];
}

export function autonomyExample({sources,table,details,lineBar,link}) {
  const sourcesLine=keys=>`<div class="mr-refs">${keys.split(' ').map(k=>{
    const ref=sources['av-'+k];return link(ref.url,ref.name);
  }).join(' ')}</div>`;
  const entry=(id,label,v,min,max,step=1)=>`<label>${label}<input type="number" step="${step}" min="${min}" max="${max}" required id="av-${id}" aria-describedby="av-${id}-hint" value="${v}"><small id="av-${id}-hint">${min} to ${max}${step===1?' · whole numbers':' · steps of '+step}</small></label>`;
  const controls=(id,fields,extra='')=>`<div id="av-${id}-inputs" hidden>${extra}<div class="mr-fields">${fields}</div><button type="button" class="reset" id="av-${id}-reset">Reset example</button><p hidden id="av-${id}-error" class="mr-status" role="alert">Check the highlighted values against the ranges shown.</p></div>`;
  const meter=(id,caption,value)=>`<div class="mr-result" id="av-${id}-bar"><div class="mr-line"><b>${caption}</b><span id="av-${id}-loss">${value}</span></div>${lineBar(+value)}</div>`;
  const sel=`<label>Compare with<select id="av-benchmark">${matched.map(([name,pd,bi],i)=>`<option value="${i}" data-pd="${pd}" data-bi="${bi}">${name}</option>`).join('')}</select></label>`;
  const pd=annualLoss(matched[0][1],4,2),bi=annualLoss(matched[0][2],4,2);
  const x=renewal(premiumCut,20), invoice=bill(40,50,mileDiscount);
  const rates=table('Relative reduction in third-party claims per mile · 220.7m miles',['Human benchmark','Property damage','Bodily injury'],
    matched.map(([name,p,b])=>[name,format(p)+'%',format(b)+'%']));
  const frequency=table('Earlier study · claims per million miles and 95% confidence intervals',['Third-party claim','Waymo','All drivers','2018 to 2021 models'],
    thirdParty.map((name,i)=>[name,...[early[i].slice(2),...comparisons.map(a=>a[i+1].slice(1))].map(([rate,lo,hi])=>`${format(rate,2)} (${format(lo,3)} to ${format(hi,3)})`)]));
  return `<div id="motor-autonomy" class="mr-autonomy">
    <span class="eyebrow">From cars to robots &nbsp; / &nbsp; Renewal evidence</span>
    <h3>Can a growing fleet spend less on insurance?</h3>
    <p class="mr-deck">Yes, if the price per vehicle falls fast enough. A robotaxi operator has disclosed a renewal price change. A second operator has disclosed claims per mile. Together they show why counting robots alone can mislead.</p>
    <div class="mr-halves">
    <div>
      <h4>What Pony.ai paid relative to a taxi</h4>
      <p>In November 2026, Pony.ai reported that its premium per Gen-7 robotaxi fell <b>${premiumCut}% year on year</b> at renewal. It also compared its premium with that of a taxi driven by a person.</p>
      <figure><figcaption>Premium per vehicle · taxi set to 100</figcaption>
        ${[['Taxi with a driver',100],['Gen-7 in 2025',renewalRatio[0]],['Gen-7 at renewal',renewalRatio[1]]].map(([name,value],i)=>`<div class="mr-result"><div class="mr-line"><b>${name}</b><span>${i?'≈ ':''}${value}</span></div>${i?lineBar(value):lineBar(0,100)}</div>`).join('')}
        <small>The two ratios are rounded and the taxi benchmark can change. Dividing 40 by 50 cannot recover the reported annual change.</small>
      </figure>
      <p>The operator gives no cash amount, like-for-like coverage or mileage comparison. It attributes the change to safety. Testing that explanation would require comparable terms and claims.</p>
      ${sourcesLine('ponysec ponypress')}
    </div>
    <div class="mr-panel">
      <h4>Test a renewal</h4>
      <p>Start with 100 in premium for a full year. Hold the mix, limits, deductibles and time covered constant. Try a hypothetical 20% increase in covered vehicles with the reported price cut.</p>
      ${controls('premium',entry('growth','Fleet growth (%)',20,0,300)+entry('cut','Unit price cut (%)',premiumCut,0,90))}
      <div id="av-premium-results" aria-live="polite" aria-atomic="true">
        <div class="mr-pair"><div><span class="mr-key">New premium total</span><strong id="av-book">${format(x.volume)}</strong></div><div><span class="mr-key">Growth needed to stay level</span><strong id="av-hurdle">${format(x.growthNeeded)}%</strong></div></div>
        <p>Compared with the starting year, the total is <b id="av-change">${format(100-x.volume)}% lower</b>.</p>
      </div>
      <small>Multiply the covered fleet by the premium per vehicle. The growth needed to break even on volume is the price cut divided by the remaining price fraction. The example says nothing about profit.</small>
    </div></div>
    <h4 class="mr-sub">How much does a lower claim rate tell us?</h4>
    <p>Swiss Re and Waymo report <b>${matched[0][1]}% fewer property damage claims</b> and <b>${matched[0][2]}% fewer bodily injury claims</b> per mile against the overall insured benchmark. They studied 220.7 million fully autonomous miles in five US metropolitan areas from January 2019 through March 2026.</p>
    <p>They count third-party liability claims with a payment or a reserve. A reserve is money set aside for a potential payment. These figures leave out the cost of repairing Waymo’s own vehicle and do not give a dollar value per claim.</p>
    <div class="mr-halves">
     <div class="mr-panel"><h4>Test the cost over a year</h4>
       <p>Imagine a vehicle travelling four times as far with twice the cost per claim. Both are assumptions. Change them independently of the measured frequency.</p>
       ${controls('risk',entry('mileage','Annual miles vs benchmark (×)',4,.1,12,.1)+entry('severity','Cost per claim vs benchmark (×)',2,.1,6,.1),sel)}
       <p class="mr-note">Annual cost index = claims per mile index × relative annual miles × relative cost per claim. Each type of claim has its own benchmark of 100.</p>
     </div>
     <div id="av-risk-results" aria-live="polite" aria-atomic="true">
       <figure><figcaption>Annual liability cost per vehicle · illustration</figcaption>
       <p>Reference group · <b id="av-base-label">${matched[0][0]}</b></p>
       ${meter('human','Human benchmark','100')}
       ${meter('pd','Property damage',format(pd.annual))}
       ${meter('bi','Bodily injury',format(bi.annual))}
       <small>Common scale from 0 to <span id="av-scale">100.0</span>. Read each bar against its own 100. Do not add the two results.</small>
       </figure>
       <p>Per mile, the published rates imply <b id="av-pd-frequency">${format(pd.perMile)}</b> property and <b id="av-bi-frequency">${format(bi.perMile)}</b> injury claims per 100 expected in each comparison group.</p>
       <p>At the selected mileage the annual cost would match the benchmark if a property claim cost <b id="av-pd-tie">${format(pd.tie,2)}×</b> as much, or an injury claim <b id="av-bi-tie">${format(bi.tie,2)}×</b> as much.</p>
     </div>
    </div>
    ${details('Check the five benchmarks and the earlier study',`
      ${rates}
      <p>Swiss Re matched insured vehicles by ZIP code and weighted regions. Its multi-insurer data cover over 300 billion miles. The comparison spans Atlanta, Austin, Los Angeles, Phoenix and the San Francisco Bay Area. Waymo reports urban surface streets while the human data also include highways.</p>
      <p>The newer assisted group has at least one of automatic emergency braking, blind-spot monitoring or forward collision warning. The five comparisons reuse one fleet. The joint study and the two partners’ summaries give a single body of evidence.</p>
      <h4>What a small number of claims looks like</h4>
      <p>The earlier study covered 25.3 million miles from January 2018 to July 2024. Ten collisions produced nine property and two injury claims. Two property claims and both injury claims remained open at 30 November 2024. Any open claim could close without payment.</p>
      ${frequency}
      <p>At the same distance the overall human benchmark implied 78 property and 26 injury claims. The benchmark for 2018 to 2021 cars implied 63 and 21. The authors estimated human mileage from policy years. The intervals reflect uncertainty around each rate.</p>
      <p>The periods overlap and the reference groups change. Do not add the distances or infer a precise trend from the two percentage reductions. The public summaries used for the larger study do not supply equivalent absolute rates and intervals.</p>
      ${sourcesLine('waymo25 waymo24')}`)}
    ${sourcesLine('swiss waymo')}
    <div class="mr-halves">
    <div><h4>How a 50% discount can save 15%</h4>
      <p>Lemonade announced half-price miles in Tennessee for eligible Tesla trips using Full Self-Driving (Supervised). Roamly announced a commercial offer using Wheelbase telemetry and Mobilitas underwriting capacity. Both describe the price of qualifying miles.</p>
      <p>Tesla requires active supervision. These offers illustrate how to bill for a mode of operation. They cannot establish a driverless robotaxi price.</p>
      ${sourcesLine('lemonade2 roamly teslafsd')}
    </div>
    <div class="mr-panel"><h4>Split the bill</h4>
      <p>Start with a bill of 100 units, including a fixed charge of 40. Half the miles qualify for 50% off the distance charge. The split is hypothetical.</p>
      ${controls('bill',entry('fixed','Fixed share (%)',40,0,100)+entry('eligible','Eligible miles (%)',50,0,100))}
      <div id="av-bill-results" class="mr-pair" aria-live="polite" aria-atomic="true">
        <div><span class="mr-key">Bill after discount</span><strong id="av-bill-amount">${format(invoice.total)}</strong></div>
        <div><span class="mr-key">Whole-bill saving</span><strong id="av-saving">${format(invoice.saving)}%</strong></div>
      </div>
      <small>Saving = variable share × eligible mileage share × 50%. The calculation assumes one regular rate per mile and no changes to taxes, fees or minimum charges.</small>
    </div></div>
    <div class="mr-call">
      <h4>What transfers to a robot fleet?</h4>
      <p><b>Use the right unit.</b> Apollo lists miles, deliveries, minutes and trips as possible pricing units. For a hired humanoid, compare public-facing hours, movements under manual control and days in transit. A robot can injure someone while standing still.</p>
      <p><b>Record the switch.</b> The <a data-open="eve-auto" href="#eve-auto">Japanese eve auto subscription</a> includes injuries to employees and damage to the operator’s plant during autonomous driving. Ask what changes during manual recovery. <a data-open="zmp-robot" href="#zmp-robot">Aioi and ZMP</a> describe transport to repair and back, and a separate way to reimburse certain victim expenses.</p>
      <p><b>Check the version.</b> A fleet can improve overall and still have trouble at a particular crossing. The <a href="#history-waymo-software">school bus recall history</a> shows why an update date alone cannot establish that the remedy worked.</p>
      <p>Compare the <a data-open="uber-avip" href="#uber-avip">Uber master policy</a> with <a data-open="us-av-tests" href="#us-av-tests">US testing cover</a>. A testing facility, a passenger service and a factory are different risks. We leave road premiums in motor and exclude them from the five robot segments. No road discount changes the model.</p>
      ${sourcesLine('apollo munich')}
      <div class="mr-refs"><a href="./autonomy-claims.csv" download>Claims per mile · CSV ↓</a><a href="./autonomy-premiums.csv" download>Renewal and billing data · CSV ↓</a><a href="#risk-mode-switch">Review a handover →</a><a href="#market-model">Return to the market model ↑</a></div>
    </div>
  </div>`;
}
