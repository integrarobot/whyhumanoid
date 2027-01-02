import assert from 'node:assert/strict';

const mean = 1000;
const target = 0.7;
const display = x=>x.toLocaleString('en-GB');
const point = 'https://whyhumanoid.com/insurance/#mower-limits';
const price = x=>x.toFixed(2);
const link = (sources,id)=>sources[id].url;

// Isolate the two limit rules. These calculations are not payments or quotations.
export function caps(contents) {
  assert(Number.isSafeInteger(contents) && contents>=4000);
  return {contents,fixed:4000,share:contents/4};
}
export function annualCost(count,years,average=mean,ratio=target) {
  assert(Number.isSafeInteger(count) && count>=0);
  assert(Number.isFinite(years) && years>0 && Number.isFinite(average) && average>0);
  assert(Number.isFinite(ratio) && ratio>0 && ratio<=1);
  const claimsCost=count*average/years, premium=claimsCost/ratio;
  assert(Number.isFinite(premium));
  return {count,years,average,ratio,claimsCost,premium};
}
const limits=[8000,16000,24000,32000].map(caps);
const examples=[5,10,15,20].map(c=>annualCost(c,1000));

export function mowerFiles(sources,make) {
  return [
    make('mower-limits.csv','Contents and garden equipment limits',
      ['basis','contents_eur','seesam_category_limit_eur','ergo_share_pct','ergo_category_limit_eur','seesam_23_2','ergo_4_8','example_url'],
      limits.map(x=>['Illustration · category ceilings only · standard terms',x.contents,x.fixed,25,x.share,link(sources,'ee-seesam'),link(sources,'ee-ergo'),point])),
    make('mower-loss-cost.csv','Mower loss cost sensitivity',
      ['basis','assumed_claims','assumed_mower_years','assumed_mean_paid_eur','paid_per_mower_year_eur','assumed_target_loss_ratio_pct','implied_annual_premium_eur','severity_context_only','example_url'],
      examples.map(r=>['Hypothetical · developed claims fully paid · rounded mean',r.count,r.years,r.average,price(r.claimsCost),r.ratio*100,price(r.premium),link(sources,'ee-pzu-payments'),point]))
  ];
}

export function mowerSection({src,recordLink}) {
  const limitsBody=limits.map(r=>`<tr><th scope="row">${display(r.contents)}</th><td>${display(r.fixed)}</td><td>${display(r.share)}</td></tr>`).join('');
  const bars=examples.map(r=>`<li><span>${r.count}</span><svg aria-hidden="true" focusable="false" viewBox="0 0 100 8" preserveAspectRatio="none"><rect width="100" height="8" fill="var(--edge)"/><rect width="${100*r.premium/examples.at(-1).premium}" height="8" fill="var(--amber)"/></svg><strong>€${price(r.premium)}</strong></li>`).join('');
  return `<div class="unit-log" id="mower-limits">
<span class="eyebrow">Estonia · home insurance</span>
<h3>What is a mower claim worth?</h3>
<p>Seesam reports a <a href="#case-ee-reversing">€2,700 repair</a> after a car reversed into a mower. ERGO confirms it <a href="#case-ee-lightning">paid over €4,700</a> for lightning damage to a different machine. Only the second report puts a figure on what the insurer paid. The terms below illustrate separate questions about cover today.</p>
<div class="two">
<div><h4>How much cover fits under the limit?</h4>
<p>Seesam lists a €4,000 category limit unless the schedule varies it. ERGO uses 25% of the contents sum. The two ceilings meet at €16,000 of contents.</p>
<table class="mower-split" aria-label="Illustrative category limits in euros, before any deductible"><thead><tr><th scope="col">Contents</th><th scope="col">Seesam</th><th scope="col">ERGO</th></tr></thead><tbody>${limitsBody}</tbody></table>
<p>All figures in euros. These category limits may cover several items. A claim still depends on the insured cause, value, location, other items and deductible. Check storage rules and any extension for breakdown.</p>
<div class="refs">${src('ee-seesam')} ${src('ee-ergo')} <a href="./mower-limits.csv" download>Limit examples · CSV ↓</a></div>
</div>
<div><h4>How often would claims need to happen?</h4>
<p>PZU reports average compensation close to €1,000 across ten mower claims. It gives no count of insured machines or time on cover. Try a rounded €1,000 per paid claim and a hypothetical 70% loss ratio.</p>
<p class="kicker">Assumed claims per 1,000 mower-years → annual premium per mower</p>
<ul class="mower-bars" aria-label="Hypothetical claim counts per 1,000 mower-years and implied annual premium per mower">${bars}</ul>
<p>Ten fully paid claims in 1,000 mower-years would cost €10 per mower-year. Divide by 0.70 to get €14.29. The scale runs from €0 to €28.57. The counts and loss ratio are assumptions, and the prices are illustrative.</p>
<div class="refs">${src('ee-pzu-payments')} <a href="./mower-loss-cost.csv" download>Cost examples · CSV ↓</a></div>
</div>
</div>
<h4>Would the policy respond while the robot works?</h4>
<p>PZU’s all-risks clause names mower theft as covered. It excludes damage during use, operation or transit. Other named perils need their own check. A household may already have the theft cover it needs and still be exposed to a collision while mowing.</p>
<p>The <a href="#market-evidence">consumer market scenario</a> counts only separately priced protection. These euro examples leave its dollar assumptions unchanged. Its most useful test is how many owners will pay extra for the missing cover.</p>
<div class="refs">${recordLink('ee-pzu')} <a href="#history-mower-terms">Read the loss reports →</a> <a href="#risk-mower-limits">Check use and storage →</a> <a href="#loss-exposure">Count the time on cover →</a></div>
</div>`;
}
