import test from 'node:test';
import assert from 'node:assert/strict';
import { PROVIDER_HEADERS, PROVIDER_TAB, providersFromWorkbook, providerProblems, buildDataSupply, dataSupplyProblems } from '../src/data-atlas/providers.js';
import { renderDataSupply, renderProviderProfile } from '../../tools/data-supply-view.mjs';
const provider=()=>({provider_id:'dsp-example',name:'Example',website_url:'https://example.com/',summary:'Task-specific collection.',roles:['collection'],service_modes:['custom_collection'],capture_methods:['robot_teleoperation'],signals:['action'],tasks:['food preparation'],collection_geography:null,service_coverage:null,delivery_formats:[],access_terms:'Request a scoped sample.',license_terms:null,exclusivity_terms:null,privacy_terms:null,quality_assurance:null,sample_access:null,pricing:null,evidence_status:'provider_claim',reviewed_at:'2026-12-14',sources:[{id:'official',title:'Official service',url:'https://example.com/service',publisher:'Example',published_at:null,locator:'Collection and samples',fields:['name','website_url','summary','roles','service_modes','capture_methods','signals','tasks','access_terms','related_dataset_ids']}],related_dataset_ids:['ds-example'],limitations:'Availability and learning performance untested.',status:'published'});
const book=p=>({[PROVIDER_TAB]:[PROVIDER_HEADERS,PROVIDER_HEADERS.map(k=>{const v=p[k.toLowerCase()];return Array.isArray(v)?JSON.stringify(v):v??'';})]});
const atlas=p=>({counts:{resources:1},resources:[{id:'ds-example',name:'Example corpus'}],data_supply:buildDataSupply([p],['ds-example'])});
test('optional source, published records only; unknown fields stay null and counts separate',()=>{
 assert.deepEqual(providersFromWorkbook({},[]),[]);
 const p=provider(),b=book(p);b[PROVIDER_TAB].push([...b[PROVIDER_TAB][1].slice(0,24),'draft']);
 const rows=providersFromWorkbook(b,['ds-example']);assert.equal(rows.length,1);assert.equal(rows[0].pricing,null);
 const s=buildDataSupply(rows,['ds-example']);assert.deepEqual(s.counts,{providers:1,linked_resources:1});assert.deepEqual(dataSupplyProblems(s,['ds-example']),[]);
});
test('strict schema rejects ungrounded claims, vocabulary, links, private fields and dates',()=>{
 for(const change of [p=>p.signals.push('imagined'),p=>p.related_dataset_ids.push('ds-missing'),p=>p.pricing='Free',p=>p.website_url='https://drive.google.com/private',p=>p.internal_note='private',p=>p.reviewed_at='2026-19-14',p=>p.sources[0].secret='secret',p=>p.evidence_status='independently_verified']){const p=provider();change(p);assert.ok(providerProblems([p],['ds-example']).length);}
 const b=book(provider());b[PROVIDER_TAB][0]=[...PROVIDER_HEADERS].reverse();assert.throws(()=>providersFromWorkbook(b,['ds-example']),/headers/);
 const c=book(provider());c[PROVIDER_TAB][1][4]='not JSON';assert.throws(()=>providersFromWorkbook(c,['ds-example']),/strict JSON/);
});
test('duplicate identities, broken counts and unknown projection fields fail',()=>{
 const p=provider();assert.ok(providerProblems([p,p],['ds-example']).some(x=>x.includes('duplicate')));
 const s=buildDataSupply([p],['ds-example']);s.counts.providers=5;assert.ok(dataSupplyProblems(s,['ds-example']).length);s.secret='hidden';assert.ok(dataSupplyProblems(s,['ds-example']).some(x=>x.includes('not public')));
});
test('static profiles expose scope, field sources, unknowns and permanent resource links; HTML is escaped',()=>{
 const p=provider();p.summary='<img src=x onerror=alert(1)>';const a=atlas(p),view=renderDataSupply(a),profile=renderProviderProfile(a,p);
 assert.match(view,/1 provider profiles/);assert.match(view,/counted separately/);assert.match(view,/\/datasets\/providers\/example\//);assert.match(view,/&lt;img/);assert.doesNotMatch(view,/<img/);
 assert.match(profile,/Not established in reviewed sources/);assert.match(profile,/href="#source-official"/);assert.match(profile,/\/datasets\/#ds-example/);assert.match(profile,/Publication date not stated/);assert.match(profile,/provider claims/);
});
