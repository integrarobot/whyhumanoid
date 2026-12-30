import assert from 'node:assert/strict';

// Serve's unaudited operating metrics. YTD observations overlap the quarters.
// Keep the originally reported averages even if calendar weighting differs.
export const periods=[
  ['Q1',1,3,812,10295,'serve-2026-q2-release'],
  ['Q2',4,6,792,9809,'serve-2026-q2-release'],
  ['Q3',7,9,917,11214,'serve-2026-q3-release'],
  ['H1',1,6,811,10051,'serve-2026-q2-release'],
  ['9M',1,9,842,10462,'serve-2026-q3-release']
];

export function activity(sources,input=periods){
  const calendar=(m)=>Date.UTC(2026,m-1,1);
  assert.deepEqual(input.map(row=>row.slice(0,3)),periods.map(row=>row.slice(0,3)));
  const rows=input.map(([label,first,last,active,hours,ref])=>{
    assert([active,hours].every(x=>Number.isSafeInteger(x)&&x>0));
    assert(hours<=12000,'Revisit the scale of the availability chart');
    const days=(calendar(last+1)-calendar(first))/86400000;
    assert.equal(ref,last===9?'serve-2026-q3-release':'serve-2026-q2-release');
    const url=sources[ref].url;
    const doc=last===9?'000183248326000048/serv-20260930_ex991earning.htm':'000183248326000034/serv-20260630_ex991earning.htm';
    assert.equal(url,'https://www.sec.gov/Archives/edgar/data/1832483/'+doc);
    return {label,first,last,active,hours,days,url};
  });
  const quarters=rows.slice(0,3);
  const recalc=rows.slice(3).map(target=>{
    const group=quarters.filter(row=>row.last<=target.last);
    assert.equal(group.reduce((sum,row)=>sum+row.days,0),target.days);
    const mean=k=>group.reduce((sum,row)=>sum+row.days*row[k],0)/target.days;
    return {label:target.label,active:mean('active'),hours:mean('hours')};
  });
  return {rows,quarters,recalc};
}

export function operatingFile(sources,make){
  const {rows}=activity(sources);
  return make('fleet-activity.csv','Delivery fleet activity',
    ['company','period','period_start','period_end','period_type','calendar_days','robots_active_daily_average','available_robot_hours_daily_average','scope','measurement','coverage_record_id','source_url'],
    rows.map(({label,first,last,days,active,hours,url})=>['Serve Robotics',label+' 2026','2026-0'+first+'-01','2026-0'+last+'-'+(last===3?'31':'30'),label.startsWith('Q')?'quarter':'year to date',days,active,hours,
      'Indoor and outdoor delivery fleet','Daily averages. Periods overlap. Availability differs from time in motion. Insured units and premium unknown.','serve-product',url]));
}

export function deliveryExample({sources,records,table,details,lineBar,link,n,pct}){
  const {rows,quarters,recalc}=activity(sources);
  const record=records.find(r=>r.id==='serve-product');
  assert(record && record.type==='Company filing' && !record.cost && record.pricing==='Unknown');
  const links=(...ids)=>'<div class="mr-refs">'+ids.map(id=>link(sources[id].url,sources[id].name)).join(' ')+'</div>';
  const [,q2,q3,h1,ytd]=rows;
  const delta=k=>pct((q3[k]/q2[k]-1)*100);
  const chart=quarters.map(r=>`<div class="mr-index-row"><span>${r.label} · ${n(r.active)} active robots</span><b>${n(r.hours)} h</b>${lineBar(100*r.hours/12000)}</div>`).join('');
  const proof=table('Serve Robotics · reported daily averages, 2026',['Period','Days','Active robots','Hours available'],rows.map(r=>[r.label,r.days,n(r.active),n(r.hours)]));
  const terms=`<p>In the framework agreement, Exhibit D distinguishes vehicle liability from third-party liability for a personal delivery device. It asks for evidence of payment at renewal. The insurance limits do not by themselves cap the parties’ obligations.</p>
    <p>Project Plan 2 also specifies additional insured status for Uber or its designated affiliate and addresses subcontractors. Minimum amounts are redacted. These are historical contract terms. Check the current schedule and endorsements before relying on them.</p>
    ${links('uber-serve-framework','serve-2024-k')}`;
  const evidence=`${proof}
    <p>H1 and 9M are the first six and nine months. They include the quarters above. The company reports ${n(h1.active)} daily active robots for H1. Weighting Q1 and Q2 by ${quarters[0].days} and ${q2.days} calendar days gives about ${n(recalc[0].active)}. The same check on all three quarters gives ${n(recalc[1].hours)} hours a day, versus the reported ${n(ytd.hours)}.</p>
    <p>The figures alone do not explain the gaps. Keep the published averages. Ask for the reporting calendar, covered machines and dates on risk before estimating claims per robot-year.</p>`;
  return `<div class="mr-halves mr-notes mr-focus" id="motor-robots">
    <div><span class="eyebrow">US delivery fleets · Serve Robotics</span>
      <h4>A delivery robot and a support vehicle in one contract</h4>
      <p>In 2022 Uber and Serve signed a project plan that required proof of insurance before deployment. Commercial general liability had to cover robot operation explicitly. Commercial auto liability applied to vehicles supporting that work.</p>
      <p>Serve separately reported product liability insurance in its 2025 annual report. Neither source gives a price per robot. A platform can require insurance even when we cannot measure an extra premium.</p>
      <div class="mr-refs">${link(sources['uber-serve-plan-2'].url,sources['uber-serve-plan-2'].name)} ${link(record.source,'Serve · FY 2025 risk factors')} <a href="#serve-product" data-open="serve-product">Coverage record →</a></div>
      ${details('What did the contract require?',terms)}
    </div>
    <figure class="mr-panel mr-index"><figcaption>How many hours was the fleet available?<small>Daily averages · indoor and outdoor deliveries, 2026</small></figcaption>
      ${chart}
      <small>The scale runs from 0 to 12,000 robot-hours per day.</small>
      <p>From Q2 to Q3, daily active robots rose ${delta('active')} and hours available rose ${delta('hours')}. These are fleet-wide figures across services. They tell us neither the time spent moving nor how many robots had insurance.</p>
      ${details('Check the quarterly and year-to-date figures',evidence)}
      ${links('serve-2026-q2-release','serve-2026-q3-release')}
      <a href="./fleet-activity.csv" download>Fleet activity · CSV ↓</a>
    </figure></div>`;
}
