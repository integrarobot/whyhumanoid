/* node --test tools/universal-robots/test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import calc from '../../assets/universal-robots/cost-engine.js';
import {validate} from '../decision-research/model.mjs';
import {buildStudy,csv} from './study.mjs';
import {universalPages,universalPaths,checkedIllustration} from './index.mjs';
import {arms} from './hardware.mjs';
import {chapters,cases,byId,media,finance,contracts,label,directory,sources,stats,totalSources,url,base,root} from './kit.mjs';
const a=calc.example;
const files=universalPages({
 companyOverview:path=>readFileSync(new URL('../..'+path+'index.html',import.meta.url),'utf8'),
 page:({body,tail,head})=>head+body+tail,crumbs:()=>'',assetVersion:()=>1});
test('all chapter links, referenced fragments and downloads resolve locally',()=>{
 assert.equal(chapters.length,14);
 for(const path of universalPaths){
  const html=files.get(path.slice(1)+'index.html');
  assert.equal((html.match(/<h1>/g)||[]).length,1);
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const [,link]of html.matchAll(/href="([^"]+)"/g)){
   const u=new URL(link.replaceAll('&amp;','&'),'https://whyhumanoid.com'+path);
   if(u.hostname!=='whyhumanoid.com'||(!u.pathname.startsWith(root)&&!u.pathname.startsWith(url())))continue;
   const dest=files.get(u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''));
   assert.ok(dest,link);
   if(u.hash&&!u.hash.startsWith('#lookup='))assert.ok(dest.includes('id="'+u.hash.slice(1)+'"'),link);
   if(u.hash.startsWith('#lookup='))assert.ok(dest.includes('data-search="'+new URLSearchParams(u.hash.slice(1)).get('lookup')+'"'),link);
  }
  assert.doesNotMatch(html,/<iframe|<video|<audio|<object|<script\s+[^>]*src="https:/i);
 }
});
test('site, arm, task, use and source are different attributes',()=>{
 const study=buildStudy();
 assert.deepEqual(validate(study),[]);
 assert.deepEqual(stats,{direct:6,operators:30,running:33,directProduction:4,countries:16});
 assert.equal(study.claims.length,7*cases.length);
 assert.equal(contracts.length,33);
 assert.equal(new Set(contracts.map(r=>r.id)).size,33);
 assert.equal(contracts.filter(r=>r.country==='United States').length,28);
 assert.equal(byId('ford-es').stage,'Trial');
 assert.equal(byId('ford-es').model,'UR10e');
 assert.equal(byId('hee-clean').model,'UR5');
 assert.equal(byId('hee-cnc').model,'UR10');
 assert.equal(byId('junior').model,'UR30');
 assert.equal(byId('evco-assembly').model,'UR5 family');
 assert.equal(byId('linatex').model,'UR5');
 assert.equal(byId('machining-concepts').stage,'Planned');
 assert.equal(directory.length,232);
 assert.equal(totalSources,481);
 assert.equal(Object.keys(sources).length,273);
 for(const k of Object.keys(sources))assert.equal(new URL(label(k).url).protocol,'https:');
 assert.equal(arms.length,22);
 assert.deepEqual(['Earlier','CB5','CB7'].map(k=>arms.filter(v=>v.controller===k).length),[5,9,8]);
 assert.deepEqual(['Brand in text','Name variant','Model only'].map(k=>contracts.filter(v=>v.match===k).length),[11,9,8]);
 assert.doesNotMatch(files.get(root.slice(1)+'data/media.csv'),/North America, exact site unverified, North America/);
 assert.equal(new Set([...Object.values(sources),...directory].map(r=>r.url.split('#')[0])).size,480);
 assert.equal(arms.find(a=>a.model==='UR7e').reachMm,null);
 assert.equal(arms.find(a=>a.model==='UR30-1300').repeatMm,null);
 assert.equal(arms.find(a=>a.model==='UR10g-1750').kg,8);
});
test('media is attributed, local or a publisher link. Hash each image',()=>{
 const html=files.get(url('media').slice(1)+'index.html');
 assert.equal(media.images.length,5);
 assert.equal(media.videos.length,12);
 for(const v of media.images){
  assert.match(v.license,/^https:\/\/creativecommons\.org\/licenses\/by(-sa)?\/4\.0\/$/);
  assert.ok(v.alt.length>12&&html.includes(v.license)&&html.includes(base+v.name));
  const b=readFileSync(new URL('../../assets/universal-robots/'+v.name,import.meta.url));
  assert.equal(createHash('sha256').update(b).digest('hex'),v.sha256);
 }
 for(const v of media.videos){
  assert.ok(html.includes('href="'+label(v.ref).url.replaceAll('&','&amp;')+'" target="_blank" rel="noopener noreferrer"'));
  byId(v.case);
 }
});
test('financial series, Q4 differences and bridges reconcile in USD thousands',()=>{
 const {annual,quarters,interim}=finance;
 assert.equal(annual.length,11);assert.equal(quarters.length,46);
 assert.equal(quarters.filter(q=>q.q===4).length,11);
 for(const r of [...annual,...quarters,...interim]){
   r.sources.forEach(label);
   if(r.cost!==undefined)assert.equal(r.revenue-r.cost-r.engineering-r.selling-r.admin-r.other,r.pretax);
 }
 for(const r of [...annual,...interim]){
  const qs=quarters.filter(q=>q.year===r.year&&(!r.q||q.q<4));
  for(const key of ['revenue','pretax','parentRevenue','parentPretax']){
   if(r.year===2015&&key.startsWith('parent'))continue;
   const delta=qs.reduce((s,q)=>s+q[key],0)-r[key];
   assert.equal(delta,key==='parentPretax'&&r.q?(r.year===2025?-1:-2):0);
  }
 }
 assert.equal(interim[1].pretax-interim[0].pretax,70082);
 assert.equal(quarters.at(-1).pretax,345);
 assert.equal(annual.at(-1).parentOperatingCash-annual.at(-1).parentCapex,450406);
});
test('a shortfall, missing data or impossible shift cannot yield savings',()=>{
 const b=calc.run(a),c=calc.run({...a,wait:60});
 assert.equal(b.capacity,18933);assert.equal(b.need,16327);
 assert.equal(b.net.toFixed(2),'12934.42');assert.equal(b.unit.toFixed(2),'4.44');
 assert.equal(c.capacity,14876);assert.equal(c.shortfall,1124);
 for(const key of ['net','total','unit','annualGap'])assert.ok(!(key in c));
 for(const k in a)for(const invalid of [null,undefined,'',NaN,Infinity]){
  assert.equal(calc.run({...a,[k]:invalid}).key,k);
 }
 for(const change of [{hours:13},{shifts:1.6},{hands:16},{routine:460},{yield:0},{demand:0},{setup:500},{discount:-1}])assert.ok(calc.run({...a,...change}).error);
 assert.equal(calc.run({...a,wait:225}).capacity,0);
 assert.equal(calc.run({...a,demand:b.capacity}).shortfall,0);
 assert.equal(calc.run({...a,demand:b.capacity+1}).shortfall,1);
 assert.equal(calc.run({...a,discount:0}).net,b.alternative-b.total);
 assert.ok(Math.abs(calc.run({...a,otherAnnual:b.equalAnnual}).net)<1e-7);
 assert.match(csv([['=123',-4,'  +cell']]),/'=123.*"-4".*'  \+cell/);
});

test('the published illustration agrees with the calculator across runtimes',()=>{
 const sample=JSON.parse(files.get(root.slice(1)+'data/illustration.json'));
 assert.deepEqual(sample.inputs,calc.example);
 assert.equal(sample.currency,'EUR');
 assert.equal(sample.label,'Fictional example. No supplier price.');
 const verify=(diff)=>checkedIllustration({...sample,results:{...sample.results,...diff}});
 assert.doesNotThrow(()=>verify({net:sample.results.net+1e-10}));
 for(const diff of [{net:sample.results.net+1e-8},{presentCost:null},{capacity:sample.results.capacity+1e-10},{hours:NaN},{newField:0}]){
  assert.throws(()=>verify(diff),/Review the cost illustration/);
 }
 const missing=structuredClone(sample);
 delete missing.results.net;
 assert.throws(()=>checkedIllustration(missing),/output fields/);
 assert.throws(()=>checkedIllustration({...sample,inputs:{...sample.inputs,demand:1}}),/inputs/);
});
