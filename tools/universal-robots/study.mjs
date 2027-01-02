import {validate,version} from '../decision-research/model.mjs';
import {cases,label,fieldNames,date,byId} from './kit.mjs';
const types=['operation','requirement','integration','training','safety','outcome','experience'];
const stage={Production:'use-reported',Planned:'planned',Trial:'evaluation',Research:'use-reported'};
const measured=(measure,value,unit,period)=>({measure,value,unit,period,numerator:null,denominator:null,currency:null,tax:null,costScope:null});
const metrics={
 toolcraft:[measured('Before added shift',255,'parts per week','Baseline in manufacturer account'),measured('With third shift',370,'parts per week','About six months in'),measured('Published headline',43,'%','Publisher headline. Denominator unresolved')],
 gibbons:[measured('Reported increase in throughput',40,'%','Post implementation. Comparison window unspecified'),
 { ...measured('Investment',80000,'USD','Programme report'),currency:'USD',tax:'Not stated',costScope:'Includes installation and integration. No line items.'},
 { ...measured('Reported savings',25000,'USD','Cumulative, duration not given'),currency:'USD',tax:'Not stated',costScope:'No allocation between labour and other costs.'}],
 ergoseal:[measured('Daily parts increase',51,'%','After line upgrade, compared with manual tending'),measured('Cost reduction',30,'%','Scope not itemised')]
};
export function buildStudy(){
 const used=new Set();
 const claims=cases.flatMap(r=>r.facts.map(([assertion,sourceIds],i)=>{
   if(!stage[r.stage]||!fieldNames[i]||r.facts.length!==types.length)throw Error('Missing stage or field '+r.id);
   sourceIds.forEach(k=>used.add(k));
   return {
     id:r.id+'-'+types[i],
     scope:{entity:r.org,level:'site',country:r.country==='North America'?null:r.country,facility:r.site,manufacturer:'Universal Robots',product:r.model,version:null,configuration:r.facts[2][0],task:r.title,alternative:null,acceptedUnit:null},
     stage:stage[r.stage],kind:types[i],assertion,status:i===5&&r.id==='toolcraft'?'contested':'reported',observedPeriod:null,asOf:date,sourceIds,
     metrics:i===5?metrics[r.id]||[]:[],limitations:r.evidence+'. '+r.stage+' at the time described. No current fleet or independent performance inference. '+r.facts[4][0],
     decision:'Assess transfer to a comparable task. '+fieldNames[i]+'.',nextEvidence:r.test,nextReview:null,supersedes:[],contradicts:[]
   };
 }));
 const sources=Array.from(used,id=>{
    const {url,publisher,role,published,checked,locator}=label(id);
    return {id,url,publisher,role,published,checked,locator,interest:role==='supplier'||role==='integrator'?'Commercial interest. May host the operator interview.':role==='operator'?'Operator account. May republish a supplier release.':'Check the original attribution and scope.'};
 });
 const study={schemaVersion:version,studyId:'universal-robots',asOf:date,sources,claims};
 const issues=validate(study);
 if(issues.length)throw Error(issues.slice(0,6).join('\n'));
 for(const k in metrics)byId(k);
 return study;
}
export function csv(rows){
 const cell=x=>{
   let s=String(x??'');
   if(typeof x==='string'&&/^\s*[=+@\t\r-]/.test(s))s="'"+s;
   return '"'+s.replaceAll('"','""')+'"';
 };
 return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\n')+'\n';
}
