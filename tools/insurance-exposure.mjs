import assert from 'node:assert/strict';
import '../insurance/market.js';
const {number:n}=globalThis.whyhumanoidMarket;

// No input comes from the Tongzhou claim. The three alternatives describe the same
// 120 hypothetical units and four fully paid claims with different time on cover.
export function example(total,half,claims,paid) {
  assert([total,half,claims].every(Number.isSafeInteger) && total>0 && half>=0 && half<=total && claims>=0);
  assert(Number.isFinite(paid) && paid>=0 && (claims===0)===(paid===0));
  const full=total-half, months=12*full+6*half, years=months/12;
  const frequency=100*claims/years, severity=claims===0?null:paid/claims;
  return {total,full,half,months,years,claims,paid,frequency,severity,unit:paid/years};
}
export function illustrations(){
 return [0,60,120].map(h=>example(120,h,4,6000));
}
export function lossFile(make){
 return make('claim-exposure.csv','Paid cost per robot-year',
 ['basis','total_robots','twelve_month_units','six_month_units','covered_robot_months','earned_robot_years','paid_claims','paid_usd','claims_per_100_robot_years','mean_paid_usd','paid_per_robot_year_usd','example_url'],
 illustrations().map(r=>['Hypothetical · one year · alternatives',r.total,r.full,r.half,r.months,r.years,r.claims,r.paid,r.frequency,r.severity,r.unit,'https://whyhumanoid.com/insurance/#loss-exposure']));
}
export function lossPanel({table,details,link,sources}){
 const rows=illustrations(),peak=Math.max(...rows.map(r=>r.unit));
 const label=r=>r.half===0?'All year for every robot':r.full===0?'Six months for every robot':'Half the fleet starts in July';
 const bars=rows.map(r=>`<div class="mr-result" data-robot-years="${r.years}">
   <div class="mr-line"><b>${label(r)}</b><span>$${n(r.unit,2)}</span></div>
   <svg class="mr-bar" viewBox="0 0 100 8" preserveAspectRatio="none" focusable="false" aria-hidden="true">
     <rect width="100" height="8" class="mr-second"/><rect width="${100*r.unit/peak}" height="8" class="mr-fill"/>
   </svg><small>${n(r.years)} robot-years · ${n(r.frequency,2)} paid claims per 100 robot-years</small></div>`).join('');
 const math=table('Illustration · Same 120 robots and four paid claims in each alternative',
   ['Full year','Half year','Robot-months','Robot-years','Claims per 100 robot-years','Mean paid','Paid per robot-year'],
   rows.map(r=>[n(r.full),n(r.half),n(r.months),n(r.years),n(r.frequency,2),'$'+n(r.severity),'$'+n(r.unit,2)]));
 return `<div class="mr-halves mr-notes mr-focus" id="loss-exposure">
   <div><h4>How much time did the policy cover?</h4>
   <p class="mr-deck">The same $6,000 in payments can mean $50 or $100 per insured robot-year.</p>
   <p>One robot insured for six months adds half a robot-year. Count the months insured in the same period as the losses, including robots with no claims. Keep the valuation date fixed. In this illustration all four claims are paid in full.</p>
   <p>For example, 60 robots for a full year and 60 for six months give 90 robot-years. Four claims averaging $1,500 cost $66.67 per robot-year. That excludes reserves, claims handling and other expenses.</p></div>
   <div><h4>Paid cost per insured robot-year</h4>
   <p>Illustration in USD. Three alternatives for one fleet. The machines, claim count and payments stay fixed.</p>${bars}
   <small>Bars run from $0 to $100. These examples do not estimate the cost of cover.</small></div></div>
   ${details('Check the exposure calculation and required evidence',`${math}
   <p>Earned robot-years equal covered robot-months divided by twelve. Divide the number of paid claims by that exposure and multiply by 100 for frequency. Divide total payments by exposure for paid loss cost. Retain the full precision for calculations. The alternative rows cannot be added.</p>
   <p>For real records, match losses by occurrence period, territory, activity, contract, excess and limit. Track open claims and case reserves separately, with the same cut-off. Record hours of operation alongside insured time. A fleet may be insured while idle.</p>
   <div class="mr-links"><a href="./claim-exposure.csv" download>Rebuild the three examples · CSV ↓</a><a href="#log">Open the equipment log →</a></div>`,'id="loss-math"')}
   <div class="mr-call" id="tongzhou-comparison"><h4>Why a factory payment has no rate attached</h4>
    <p>A towing robot struck a customer’s access system in Tongzhou. ${link(sources['tongzhou-news'].url,'Hubei Daily')} reported a CNY 3,000 payment to the manufacturer in late 2024. The same company renewed cover for more than 60 tugs in early 2025.</p>
    <p>The later renewal tells us nothing about the time insured before the loss or how many other claims there were. Two research humanoids described in the same report belonged to another buyer. Their annual price cannot be applied to the tugs.</p>
    <div class="mr-links"><a href="#case-tongzhou">Read the payment evidence →</a><a href="#history-tongzhou-tugs">See the renewal →</a><a href="#risk-site-property">Check customer property →</a></div>
   </div>`;
}
