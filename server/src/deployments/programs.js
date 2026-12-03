// Reviewed programme grouping and public progress markers. Never accepts paid case fields or numerical outcomes.
import { sourcePeriod } from '../public/status.js';
export const PROGRAMS_TAB = 'Deployment Programs';
export const PROGRAM_HEADERS = ['program_id','name','family','case_ids','context','milestones','reviewed_on','scope_note','media','review_state'];
export const PROGRAMS_FILE = 'data/deployments/programs.json';
export const PROGRAM_PHASES = { agreement_or_plan:'Agreement / plan',pilot:'Pilot / test',operation:'Work in a real workflow',regular_use:'Regular use reported',expansion_announced:'Expansion announced',expansion_reported:'Expansion reported',task_expansion_reported:'New task reported',renewal_reported:'Renewal reported',ended:'Ended case',paused:'Paused case',cancelled:'Cancelled case',replaced:'Replaced case',unconfirmed:'Unconfirmed' };
export const PROGRAM_FAMILIES = {bipedal_humanoid:'Bipedal humanoid',wheeled_humanoid:'Wheeled humanoid',humanoid_unspecified:'Humanoid, model unresolved',mixed_fleet:'Mixed fleet',industrial_robot:'Industrial robot',mobile_manipulator:'Mobile manipulator',robotic_arm:'Robotic arm',construction_machinery:'Construction machinery'};
const contexts=['named_customer','own_operations','related_group','platform_and_operator','customer_partner'];
const exact=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===ks.slice().sort().join();
const text=v=>typeof v==='string'&&v.trim()&&v.length<=2500&&!/[<>\u0000-\u0008]/.test(v);
const list=v=>Array.isArray(v)&&v.length>0&&v.every(text)&&new Set(v).size===v.length;
const url=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!/docs.google.com|drive.google.com/.test(u.hostname);}catch{return false;}};
export function programmeProblems(s,records=null){
 const errors=[];const fail=m=>errors.push(m);
 if(!exact(s,['version','exported_at','programs'])||s.version!==1||!Array.isArray(s.programs)||s.programs.length>1000)return ['Invalid programme snapshot'];
 if(!/^\d{4}-\d{2}-\d{2}T/.test(s.exported_at)||!Number.isFinite(Date.parse(s.exported_at)))fail('Invalid export time');
 const ids=new Set(),rm=records?new Map(records.map(r=>[r.record_id,r])):null;
 for(const p of s.programs){
  if(!exact(p,PROGRAM_HEADERS)) {fail('Unexpected programme fields');continue;}
  if(!/^dpg_[a-z0-9_]+$/.test(p.program_id)||ids.has(p.program_id))fail('Invalid or duplicate programme id');ids.add(p.program_id);
  if(!text(p.name)||!text(p.scope_note)||!Object.hasOwn(PROGRAM_FAMILIES,p.family)||!contexts.includes(p.context)||p.review_state!=='reviewed')fail('Invalid programme metadata');
  if(!list(p.case_ids)||p.case_ids.some(id=>!/^dep_[a-z0-9_]+$/.test(id))||!/^\d{4}-\d{2}-\d{2}$/.test(p.reviewed_on)||!sourcePeriod(p.reviewed_on)||p.reviewed_on>s.exported_at.slice(0,10)){fail('Invalid membership or review date');continue;}
  if(!Array.isArray(p.milestones)||p.milestones.length>200) {fail('Invalid milestones');continue;}
  for(const m of p.milestones){
   if(!exact(m,['phase','record_ids'])||!Object.hasOwn(PROGRAM_PHASES,m.phase)||!list(m.record_ids)){fail('Invalid progress marker');continue;}
   for(const id of m.record_ids){if(!/^rec_[a-z0-9_]+$/.test(id))fail('Invalid public evidence id');if(rm){const r=rm.get(id);if(!r||!p.case_ids.includes(r.deployment_id))fail('Marker outside programme evidence');else if(['operation','regular_use'].includes(m.phase)&&!['operational','vendor_claimed_operational'].includes(r.operational_status))fail('Operation marker without operation evidence');}}
  }
  if(rm&&p.case_ids.some(id=>!records.some(r=>r.deployment_id===id)))fail('Unknown programme case');
  if(!Array.isArray(p.media)||p.media.length>30)fail('Invalid media evidence');
  else for(const m of p.media){if(!exact(m,['url','scope','speed','continuity','supervision','interval'])||!url(m.url)||!['scope','speed','continuity','supervision','interval'].every(k=>text(m[k])))fail('Invalid media metadata');}
 }
 return errors;
}
export function programmesFromWorkbook(book,exportedAt,publicRows){
 const t=book[PROGRAMS_TAB];if(!t||JSON.stringify(t[0])!==JSON.stringify(PROGRAM_HEADERS))throw Error('Deployment Programs headers differ');
 const programs=t.slice(1).filter(r=>r.some(v=>String(v??'').trim())).map(r=>Object.fromEntries(PROGRAM_HEADERS.map((k,i)=>[k,['case_ids','milestones','media'].includes(k)?JSON.parse(r[i]):String(r[i]??'').trim()]))).filter(p=>p.review_state==='reviewed');
 const s={version:1,exported_at:exportedAt,programs};const e=programmeProblems(s,publicRows);if(e.length)throw Error(e.join('\n'));return s;
}
export function filterProgrammes(s,{program,family,phase}={}){
 if(program!==undefined&&!/^dpg_[a-z0-9_]+$/.test(program)||family!==undefined&&!Object.hasOwn(PROGRAM_FAMILIES,family)||phase!==undefined&&!Object.hasOwn(PROGRAM_PHASES,phase))throw Error('unsupported_atlas_parameters');
 return {...s,programs:s.programs.filter(p=>(!program||p.program_id===program)&&(!family||p.family===family)&&(!phase||p.milestones.some(m=>m.phase===phase)))};
}
