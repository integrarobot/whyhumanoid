import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { publicCases } from '../../server/src/public/cases.js';
import { reviews, outcomeSection, exportOutcomes, validate } from './outcomes.mjs';
import { publishedClaims } from './public-evidence.mjs';
const read = f=>readFileSync(new URL('../../'+f,import.meta.url),'utf8');
const cases=publicCases(JSON.parse(read('data/preview/deployments.json')).rows);
const extra=new Map([
  ['schnucks-tally-network','https://www.simberobotics.com/resources/tally-at-schnucks'],
  ['kirin-spot','https://spot-teco.jp/case/kirin-brewery/'],
  ['humanoid-schaeffler-global-2026','https://www.investing.com/news/stock-market-news/europe-bets-on-factory-knowhow-in-ai-robot-race-against-us-china-5101953'],
  ['bd-atlas-hmgma-rmac-2026','https://bostondynamics.com/blog/actions-and-agents-for-long-horizon-work/']
]);
test('published outcomes use case sources or named independent updates',()=>{
 const published=JSON.parse(exportOutcomes(cases)).cases;
 for(const c of cases){
   const item=published[c.slug];
   if (!item) continue;
   const sources=new Set(c.public_records.map(r=>r.source_url));
   for(const claim of [...item.target,...item.result]) assert(sources.has(claim.url)||extra.get(c.slug)===claim.url,c.slug);
   const html=read('deployments/'+c.slug+'/index.html');
   assert(html.includes(outcomeSection(c.slug)), c.slug);
   assert.equal(html.split('id="outcomes"').length,2);
 }
 assert.equal(outcomeSection('constructor'),'');
 assert.equal(exportOutcomes([]).includes('humanoid-ford'),false);
});
test('a missing result, a comparison and a reference remain distinct',()=>{
 assert.equal(reviews['humanoid-schaeffler-global-2026'].result.length,0);
 assert.equal(reviews['agibot-a2w-fulin-mianyang'].kind,'below');
 assert.match(reviews['humanoid-ford-cologne-2026'].assessment,/66%/);
 assert.equal(reviews['dyna-din-tai-fung-2026'].kind,'above');
 assert.equal(reviews['sharpa-dq-shanghai-2026'].kind,'baseline');
 assert.equal(reviews['schnucks-tally-network'].kind,'milestone');
 assert.match(reviews['schnucks-tally-network'].result[0].text,/111 stores/);
 assert.equal(reviews['kirin-spot'].kind,'open');
 assert.match(reviews['kirin-spot'].assessment,/projection/);
 const fixture=structuredClone(reviews['humanoid-ford-cologne-2026']);
 const check=()=>validate({reviewed:'2026-12-23',cases:{demo:fixture}});
 check();
 fixture.result[0].url='javascript:void(0)';assert.throws(check);
 fixture.result=[];assert.throws(check);
});
test('only attributed public claims are independently verified, never unrelated fields',async()=>{
 const page=(snapshot='one',access='free',total=1)=>({ok:true,json:async()=>({snapshot,total,access,rows:[{record_id:'one',source_url:'https://example.com/',claim_text:'published observation',other:'withheld'}]})});
 assert.deepEqual(await publishedClaims(async(url,opts)=>{assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');return page();}),['published observation']);
 await assert.rejects(publishedClaims(async()=>page('one','preview')));
 await assert.rejects(publishedClaims(async()=>page('one','free',2)));
 await assert.rejects(publishedClaims(async()=>({ok:false})));
});

test('research questions keep scenarios separate from reported performance',()=>{
 const published=JSON.parse(exportOutcomes(cases)).cases;
 const browse=read('deployments/index.html');
 const entries=Object.entries(published).filter(([,r])=>r.research);
 assert.equal(entries.length,71);
 assert.equal(entries.filter(([,r])=>r.research.calculation).length,17);
 assert.equal(new Set(entries.map(([,r])=>r.research.question)).size,entries.length);
 for (const [slug, r] of entries) {
   assert(browse.includes('href="/deployments/'+slug+'/#outcomes"'),slug);
   assert.match(outcomeSection(slug),/What would change our assessment/);
   assert.equal(outcomeSection(slug).includes('whyhumanoid calculation'),!!r.research.calculation);
 }
 assert.match(published['kirin-spot'].research.calculation,/projection/);
 assert.match(published['bd-atlas-hmgma-rmac-2026'].research.calculation,/scenario/);
 const fixture=structuredClone(published['kirin-spot']);
 fixture.research.internal='private';
 assert.throws(()=>validate({reviewed:'2026-12-23',cases:{demo:fixture}}));
});
