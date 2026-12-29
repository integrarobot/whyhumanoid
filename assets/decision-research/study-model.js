/* One validator in the editor and the catalogue build. Local files work without module requests. */
(function(host,build) {
 'use strict';
 const api=build();
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else host.RobotStudy=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
 'use strict';
const version='1.2.0';
const stages=['need','evaluation','planned','funding-approved','authorised','bid','no-award','award','ordered','equipment-registered','delivered','installed','pending-use','accepted','training','first-use','use-reported','repeated-use','scaled','suspended','withdrawn','unknown'];
const states=['reported','documented','independently-confirmed','contested','inferred','hypothetical','unknown'];
const roles=['operator','supplier','integrator','purchaser','regulator','clinician','patient','researcher','press','investor','other'];
const scopes=['site','network','contract','market','study','product','team'];
const kinds=['requirement','capability','procurement','integration','training','operation','experience','outcome','safety','security','privacy','finance','exit'];
const nullableText={type:['string','null']};
const req=props=>({type:'object',properties:props,additionalProperties:false,required:Object.keys(props)});
const nonempty={type:'string',minLength:1};
const iso={type:'string',format:'date',pattern:'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'};
const id={type:'string',pattern:'^[a-z0-9]+(-[a-z0-9]+)*$'};
const numeric={type:['number','null']};
const names={type:'array',items:id,uniqueItems:true};
const scope=req({entity:nonempty,level:{enum:scopes},country:nullableText,facility:nullableText,manufacturer:nonempty,product:nonempty,version:nullableText,configuration:nullableText,task:nonempty,alternative:nullableText,acceptedUnit:nullableText});
const metric=req({measure:nonempty,value:{type:'number'},unit:nonempty,numerator:numeric,denominator:numeric,period:nullableText,currency:nullableText,tax:nullableText,costScope:nullableText});
const item=req({id,scope,stage:{enum:stages},kind:{enum:kinds},assertion:nonempty,status:{enum:states},observedPeriod:nullableText,asOf:iso,sourceIds:{...names,minItems:1},metrics:{type:'array',items:metric},limitations:nonempty,decision:nonempty,nextEvidence:nonempty,nextReview:nullableText,supersedes:names,contradicts:names});
// Optional, non-identifying key for one episode of work involving one or more systems.
item.properties.episode=req({id,unit:nonempty,step:{type:['number','null'],multipleOf:1,minimum:1},label:nonempty});
const source=req({id,url:{type:'string',format:'uri',pattern:'^https?://'},publisher:nonempty,role:{enum:roles},published:nullableText,checked:iso,locator:nullableText,interest:nullableText});
const schema={
 $schema:'https://json-schema.org/draft/2020-12/schema',
 title:'whyhumanoid · Robot evidence study',description:'Dated atomic assertions. A later event does not erase the earlier event. Missing values are null.',
 ...req({schemaVersion:{enum:[version,'1.1.0','1.0.0']},studyId:id,asOf:iso,sources:{type:'array',items:source,minItems:1},claims:{type:'array',items:item,minItems:1}})
};
const example={schemaVersion:version,studyId:'illustrative-pallet-cell',asOf:'2026-12-29',
 sources:[{id:'example-brief',url:'https://example.org/',publisher:'Fictional teaching example',role:'other',published:null,checked:'2026-12-29',locator:'Illustration only',interest:'No real equipment, offer or operator.'}],
 claims:[{id:'example-one',scope:{entity:'Fictional facility',level:'site',country:null,facility:'Cell A',manufacturer:'Illustrative supplier',product:'Palletising cell',version:null,configuration:null,task:'Stack cartons on the requested pallet pattern',alternative:'Current staffed cell',acceptedUnit:'One intact carton in the correct pallet position'},
 stage:'evaluation',kind:'requirement',assertion:'The example buyer requires 400 accepted cartons during a scheduled hour.',status:'hypothetical',observedPeriod:null,asOf:'2026-12-29',sourceIds:['example-brief'],metrics:[{measure:'Target throughput',value:400,unit:'accepted cartons per scheduled hour',numerator:400,denominator:1,period:'one test hour',currency:null,tax:null,costScope:null}],
 limitations:'Illustrative target only. No observation or purchase.',decision:'Define a protocol before a trial.',nextEvidence:'Witnessed shift with varied cartons, damage log and all interventions.',nextReview:'After the proposed trial',supersedes:[],contradicts:[]}]};
const moneyUnits=new Set('EUR USD JPY GBP PLN CZK CNY INR CAD BRL CHF AUD SGD NZD KRW TWD THB ZAR ILS AED MXN TRY IDR CLP HKD HK$ DKK SEK NOK ISK CHF MYR HUF SAR QAR PEN PHP RON BGN CYP ZMW NGN PKR VND ARS COP UYU'.split(' '));
function money(m){return Boolean(m.currency||m.tax||m.costScope||moneyUnits.has(m.unit.toUpperCase()))}
function validate(study){
 const issues=[];
 const walk=(o,s,p)=>{
  const invalid=msg=>issues.push(p+' '+msg);
  if('const' in s&&s.const!==o)invalid('unsupported version');
  if(s.enum&&!s.enum.includes(o))invalid('unsupported value');
  const actual=o===null?'null':Array.isArray(o)?'array':typeof o;
  if(s.type&&![s.type].flat().includes(actual)){invalid('invalid type');return}
  if(s.pattern&&!new RegExp(s.pattern).test(o))invalid('invalid format');
  if(s.minLength&&(!o||!String(o).trim()))invalid('blank');
  if(s.format==='date'){try{if(new Date(o).toISOString().slice(0,10)!==o)invalid('invalid day')}catch{invalid('invalid day')}}
  if(s.format==='uri'){try{const u=new URL(o);if(u.username||u.password||!['https:','http:'].includes(u.protocol))invalid('invalid URL')}catch{invalid('invalid URL')}}
  if(actual==='number'&&!Number.isFinite(o))invalid('non-finite');
  if(actual==='number'&&s.minimum&&o<s.minimum)invalid('below minimum');
  if(actual==='number'&&s.multipleOf&&(!Number.isSafeInteger(o/s.multipleOf)))invalid('invalid increment');
  if(s.properties&&actual==='object'){
    for(const k of Object.keys(o))if(!Object.hasOwn(s.properties,k))invalid('unrecognised '+k);
    for(const [k,v] of Object.entries(s.properties))if(s.required.includes(k)||Object.hasOwn(o,k))walk(o[k],v,p+'.'+k);
  }
  if(s.items&&actual==='array'){
    if(o.length<(s.minItems||0))invalid('missing items');
    if(s.uniqueItems&&new Set(o).size!==o.length)invalid('duplicate reference');
    o.forEach((v,i)=>walk(v,s.items,p+'['+i+']'));
  }
 };
 walk(study,schema,'study');
 if(issues.length)return issues;
 const ss=new Set(study.sources.map(s=>s.id)),cs=new Set(study.claims.map(c=>c.id));
 if(ss.size!==study.sources.length||cs.size!==study.claims.length)issues.push('duplicate identifier');
 const units=new Map();
 const sourceMap=new Map(study.sources.map(s=>[s.id,s]));
 const claimMap=new Map(study.claims.map(c=>[c.id,c]));
 for(const s of study.sources)if(s.checked>study.asOf)issues.push('source later than study '+s.id);
 for(const a of study.claims){
  if(a.stage==='equipment-registered'&&study.schemaVersion!==version)issues.push('equipment registration requires schema 1.2.0');
  if(a.episode){
    const {id,unit,step,label}=a.episode;
    if(study.schemaVersion==='1.0.0')issues.push('episode requires schema 1.1.0');
    if(!units.has(id))units.set(id,{unit,steps:new Map()});
    const group=units.get(id);
    if(group.unit!==unit)issues.push('inconsistent work unit '+id);
    if(step!==null){
      if(group.steps.has(step)&&group.steps.get(step)!==label)issues.push('conflicting step label '+id);
      group.steps.set(step,label);
    }
  }
  if(a.asOf>study.asOf)issues.push('claim later than study '+a.id);
  if(a.scope.level==='site'&&!a.scope.facility)issues.push('site needs facility '+a.id);
  for(const s of a.sourceIds){
    if(!ss.has(s))issues.push('missing source '+s);
    else if(sourceMap.get(s).checked>a.asOf)issues.push('source checked after claim '+s);
  }
  for(const s of a.supersedes)if(claimMap.get(s)?.asOf>a.asOf)issues.push('replacement predates original '+a.id);
  for(const s of a.contradicts.concat(a.supersedes))if(s===a.id||!cs.has(s))issues.push('bad claim link '+s);
  if(a.contradicts.some(id=>a.supersedes.includes(id)))issues.push('choose a single relationship '+a.id);
  if(a.status==='independently-confirmed'){
    const publishers=new Set(a.sourceIds.map(s=>sourceMap.get(s)?.publisher.trim().replace(/\s+/g,' ').toLowerCase()));
    const origins=new Set(a.sourceIds.map(s=>sourceMap.get(s)?.url.split('#')[0]));
    if(publishers.size<2||origins.size<2)issues.push('independent source needed '+a.id);
  }
  for(const m of a.metrics){
   if((m.numerator===null)!==(m.denominator===null)||m.denominator!=null&&m.denominator<=0)issues.push('invalid denominator '+a.id);
   if(m.currency&&!/^[A-Z]{3}$/.test(m.currency))issues.push('invalid currency '+a.id);
   if(money(m)&&(!m.currency||!m.tax?.trim()||!m.costScope?.trim()))issues.push('specify tax and scope '+a.id);
  }
 }
 // A replacement may not form a loop. A contradiction can be mutual.
 const incoming=new Map(study.claims.map(x=>[x.id,0]));
 const links=new Map(study.claims.map(x=>[x.id,x.supersedes]));
 for(const old of links.values())for(const id of old)if(incoming.has(id))incoming.set(id,incoming.get(id)+1);
 const roots=[...incoming.keys()].filter(k=>!incoming.get(k));let visited=0;
 while(roots.length){
  const next=roots.pop();visited++;
  for(const p of links.get(next))if(incoming.has(p)){
   incoming.set(p,incoming.get(p)-1);
   if(incoming.get(p)===0)roots.push(p);
  }
 }
 if(visited!==incoming.size)issues.push('replacement cycle');
 return issues;
}

function appendObservation(study,v){
 // Append only. The existing study remains available if any field fails validation.
 if(study&&validate(study).length)throw Error('Start from a valid study.');
 const str=k=>typeof v[k]==='string'?v[k].trim():'';
 const nullable=k=>str(k)||null;
 const need=k=>{const s=str(k);if(!s)throw Error('Complete the field for '+k+'.');return s};
 const asOf=need('checked');
 if(study&&asOf<study.asOf)throw Error('Choose a review date on or after '+study.asOf+'. The original period can be earlier.');
 const src=study?.sources||[],group=study?.claims||[];
 const fresh=(items,prefix)=>{
   const ids=new Set(items.map(x=>x.id));let n=items.length+1;
   while(ids.has(prefix+'-'+n))n++;
   return prefix+'-'+n;
 };
 if(!/^https?:\/\//.test(str('url')))throw Error('Use a complete https or http address for the source.');
 const s={id:fresh(src,'source'),url:need('url'),publisher:need('publisher'),role:need('role'),published:nullable('published'),checked:asOf,locator:need('locator'),interest:nullable('interest')};
 const same=src.find(x=>Object.keys(s).every(k=>k==='id'||s[k]===x[k]));
 const scope={entity:need('entity'),country:nullable('country'),facility:nullable('facility'),level:need('level'),manufacturer:need('manufacturer'),product:need('product'),version:nullable('version'),configuration:nullable('configuration'),task:need('task'),alternative:nullable('alternative'),acceptedUnit:nullable('acceptedUnit')};
 if(scope.level==='site'&&!scope.facility)throw Error('Identify the facility, or change the scope.');
 const status=need('status');
 if(status==='independently-confirmed')throw Error('One source cannot establish independent confirmation.');
 const metrics=[],period=need('period');
 if(['measure','value','unit','numerator','denominator','currency','tax','costScope'].some(k=>str(k))){
   const num=k=>{const raw=need(k);if(!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)||!Number.isFinite(+raw))throw Error('Use a number with a decimal point for '+k+'.');return Number(raw)};
   const m={measure:need('measure'),value:num('value'),unit:need('unit'),period,numerator:str('numerator')?num('numerator'):null,denominator:str('denominator')?num('denominator'):null,currency:str('currency').toUpperCase()||null,tax:nullable('tax'),costScope:nullable('costScope')};
   if((m.numerator===null)!==(m.denominator===null)||m.denominator!==null&&m.denominator<=0)throw Error('To describe a rate, include both counts and a positive denominator.');
   if(money(m)&&(!m.currency||!m.tax||!m.costScope))throw Error('For money include the currency, tax treatment and cost scope. Mark unknown terms explicitly.');
   metrics.push(m);
 }
 if(Boolean(str('relation'))!==Boolean(str('related'))||str('relation')&&!['supersedes','contradicts'].includes(str('relation')))throw Error('Select both the relationship and the earlier claim, or leave both empty.');
 const c={id:fresh(group,'observation'),scope,stage:need('stage'),kind:need('kind'),assertion:need('assertion'),status,observedPeriod:period,asOf,sourceIds:[same?.id||s.id],metrics,limitations:need('limitations'),decision:need('decision'),nextEvidence:need('nextEvidence'),nextReview:nullable('nextReview'),supersedes:[],contradicts:[]};
 if(['episodeId','episodeUnit','episodeStep','episodeLabel'].some(k=>str(k))){
   if(str('episodeStep')&&!/^[1-9][0-9]*$/.test(str('episodeStep')))throw Error('Use a positive whole step number, or leave it blank for an account.');
   c.episode={id:need('episodeId'),unit:need('episodeUnit'),step:str('episodeStep')?+str('episodeStep'):null,label:need('episodeLabel')};
 }
 if(str('relation'))c[str('relation')]=[str('related')];
 const next={schemaVersion:version,studyId:study?.studyId||need('studyId'),asOf,sources:same?src:[...src,s],claims:[...group,c]};
 const issues=validate(next);
 if(issues.length)throw Error(issues.slice(0,2).join(' · '));
 return next;
}
function episodes(study){
 const out=new Map();
 for(const c of study.claims){
  if(!c.episode)continue;
  const {id,unit,step,label}=c.episode;
  if(!out.has(id))out.set(id,{id,unit,steps:new Map(),accounts:[],observations:[]});
  const a=out.get(id);
  a.observations.push(c.id);
  if(step===null)a.accounts.push(c.id);
  else{
   if(!a.steps.has(step))a.steps.set(step,{step,label,claims:[]});
   a.steps.get(step).claims.push(c.id);
  }
 }
 return [...out.values()].map(g=>({...g,steps:[...g.steps.values()].sort((a,b)=>a.step-b.step)}));
}
return {version,stages,states,roles,scopes,kinds,schema,example,validate,appendObservation,episodes};
});
