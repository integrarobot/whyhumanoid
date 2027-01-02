// Quantities reported for one rental network have different populations and dates.
import assert from 'node:assert/strict';

export const rentalClaims = [
  ['dispatch_pool','2026-02-24','over',3000,'robots','Available for dispatch','Not insured robot-years','qt-network'],
  ['cities','2026-02-24','over',100,'cities','Network reach','Not locations on a policy schedule','qt-network'],
  ['insured','2026-04-24','over',1000,'robots','Cumulative insurance count','Not an in-force count on the dispatch date','qt-place'],
  ['cover','2026-04-24','over',200000000,'CNY','Aggregate cover reported by the platform','Not premium, revenue or payout','qt-place'],
  ['liability_low','2026-04-25','reported',100000,'CNY','Liability option','Alternative limits, not additive','picc'],
  ['liability_mid','2026-04-25','reported',300000,'CNY','Liability option','Alternative limits, not additive','picc'],
  ['liability_high','2026-04-25','reported',500000,'CNY','Liability option','Alternative limits, not additive','picc'],
  ['contact','2026-04-24','target within',30,'minutes','Claims handler contact following hotline notification','Not an observed response or a deadline for repairs','qt-clock'],
  ['payment','2026-04-25','target within',7,'working days','After complete documents and confirmation of amount','Not measured from the accident','picc'],
  ['camera','2026-05-19','reported',5976.87,'CNY','One payment following a collision','Inside the first batch. No repair total or retained loss disclosed','sh'],
  ['smallest','2026-05-19','over',400,'CNY','Smallest reported payment','Approximate lower bound. Already in batch','sh'],
  ['batch','2026-05-19','over',10000,'CNY','First batch of payments','Includes camera payment. No claim count or exposure','sh']
];
const metric = id => rentalClaims.find(row=>row[0]===id)[3];
const format = id => metric(id).toLocaleString('en-GB',{maximumFractionDigits:2});

export function rentalClaimsFile(sources,make) {
  assert.equal(new Set(rentalClaims.map(r=>r[0])).size,rentalClaims.length);
  return make('rental-claims.csv','Rental fleet claim stages',
    ['metric_id','reported_on','qualifier','value','unit','population_or_trigger','limitation','source_url','analysis_url'],
    rentalClaims.map(([id,date,basis,quantity,unit,population,scope,key])=>
      [id,date,basis,quantity,unit,population,scope,sources[key].url,'https://whyhumanoid.com/insurance/#rental-claim-stages']));
}

export function rentalClaimsSection({incident,references,caseLink,riskLink}) {
  const sh=incident.shanghai;
  assert.equal(sh.settlement.amount,metric('camera'));
  assert.equal(sh.settlement.currency,'CNY');
  assert.equal(sh.record,'qingtianzu');
  return `<div id="rental-claim-stages" class="unit-log">
  <span class="eyebrow">China · A rental fleet claim</span>
  <h3>How long before the robot is back at work?</h3>
  <p>PICC paid <b>CNY ${format('camera')}</b> after a collision damaged a camera and other parts on a Qingtianzu rental robot. The reports describe two service targets. Neither tells us how long the machine was out of service.</p>
  <ol class="rental-stages">
   <li><span class="kicker">01 · Report</span><strong>Within ${format('contact')} minutes</strong><p>A claims handler should make contact after the hotline report. The operator recorded the serial number, time, place and photographs.</p></li>
   <li><span class="kicker">02 · Assess</span><strong>Duration unknown</strong><p>The manufacturer provided a repair estimate. Inspection, missing documents and disagreements over cost can extend this stage.</p></li>
   <li><span class="kicker">03 · Pay</span><strong>Within ${format('payment')} working days</strong><p>The payment window starts once the documents are complete and the amount is confirmed. The report gives no measured time for this claim.</p></li>
  </ol>
  <p class="ask"><b>Track repairs separately.</b> Record parts arrival, calibration, testing and return to service. Ask who pays for a substitute or a lost booking while the robot is unavailable.</p>
  <div class="two">
   <div><h4>How many robots had cover?</h4><p>Shanghai reported over ${format('dispatch_pool')} machines available in February. By April the platform reported over ${format('insured')} insured cumulatively and more than CNY 200 million in aggregate cover. Different dates and populations rule out a take-up rate or a reliable average per robot.</p></div>
   <div><h4>What did the insurer pay?</h4><p>The first batch exceeded CNY ${format('batch')}, including the camera claim. The smallest payment was over CNY ${format('smallest')}. The claim count and time at risk are missing. Dividing the batch by the dispatch pool would give a misleading loss cost.</p></div>
  </div>
  <p>The platform reports eligible use at multiple locations in mainland China. Check the activity, territory and transit conditions at every move. A separate incident involving a spectator in Chengdu has no confirmed insurance link to this fleet.</p>
  <div class="refs"><a href="./rental-claims.csv" download>12 figures and their limits · CSV ↓</a> <a href="#history-qt-hire">Fleet timeline →</a> ${caseLink('shanghai')} ${caseLink('chengdu-show')} ${riskLink('changing-venue')}</div>
  ${references(['qt-network','qt-place','qt-clock','picc','sh'])}
 </div>`;
}
