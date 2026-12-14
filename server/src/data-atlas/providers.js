// Optional, additive master view. Providers are organisations/services, never extra corpus rows.
export const PROVIDER_TAB = 'Dataset Providers';
export const PROVIDER_HEADERS = Object.freeze(['PROVIDER_ID','NAME','WEBSITE_URL','SUMMARY','ROLES','SERVICE_MODES','CAPTURE_METHODS','SIGNALS','TASKS','COLLECTION_GEOGRAPHY','SERVICE_COVERAGE','DELIVERY_FORMATS','ACCESS_TERMS','LICENSE_TERMS','EXCLUSIVITY_TERMS','PRIVACY_TERMS','QUALITY_ASSURANCE','SAMPLE_ACCESS','PRICING','EVIDENCE_STATUS','REVIEWED_AT','SOURCES','RELATED_DATASET_IDS','LIMITATIONS','STATUS']);
export const PROVIDER_ROLES = Object.freeze({data_provider:'Data provider',collection:'Collection',annotation:'Annotation',quality_assurance:'Quality assurance',data_publisher:'Dataset publisher'});
export const SERVICE_MODES = Object.freeze({data_services:'Data services',existing_data:'Existing data',custom_collection:'Custom collection',annotation:'Annotation',processing:'Processing'});
export const CAPTURE_METHODS = Object.freeze({egocentric_video:'Egocentric video',stereo_video:'Stereo video',handheld_gripper:'Handheld gripper / UMI',robot_teleoperation:'Robot teleoperation',multisensor_capture:'Multiple sensors'});
export const PROVIDER_SIGNALS = Object.freeze({human_video:'Human video',rgb:'RGB video',depth:'Depth',hand_pose:'Hand pose',camera_pose:'Camera pose',imu:'IMU',force:'Force',audio:'Audio',language:'Language / labels',joint_state:'Robot joint states',action:'Robot actions',trajectory:'End-effector trajectory'});
const KEYS = PROVIDER_HEADERS.map(x=>x.toLowerCase());
const LISTS = ['roles','service_modes','capture_methods','signals','tasks','delivery_formats','related_dataset_ids'];
const CLAIMS = KEYS.filter(k=>!['provider_id','status','reviewed_at','sources','evidence_status','limitations'].includes(k));
const SOURCE_KEYS = ['id','title','url','publisher','published_at','locator','fields'];
const URL = u=>{try{const x=new globalThis.URL(u);return x.protocol==='https:'&&!x.username&&!x.password&&!/docs\.google\.com|drive\.google\.com|localhost|127\.0\.0\.1/.test(x.hostname);}catch{return false;}};
const DAY = d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const populated = v=>Array.isArray(v)?v.length>0:v!==null&&v!==''&&v!==undefined;
export const providerPath = p=>`/datasets/providers/${p.provider_id.slice(4)}/`;
const uniqueStrings = v=>Array.isArray(v)&&v.every(x=>typeof x==='string'&&x.trim()===x&&x.length>0)&&new Set(v).size===v.length;

export function providerProblems(providers, resourceIds) {
 const errors=[],ids=new Set(),names=new Set(),resources=new Set(resourceIds);
 for(const p of providers){
  if(!p||typeof p!=='object'||Array.isArray(p)){errors.push('Invalid dataset provider record');continue;}
  const at=`Dataset provider ${p.provider_id??'(unknown)'}`,bad=m=>errors.push(`${at}: ${m}`);
  if(!/^dsp-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.provider_id??''))bad('invalid provider_id');
  if(ids.has(p.provider_id))bad('duplicate provider_id');ids.add(p.provider_id);
  for(const k of Object.keys(p))if(!KEYS.includes(k))bad(`field ${k} is not public`);
  for(const k of KEYS)if(!(k in p))bad(`missing ${k}`);
  for(const k of ['name','summary','access_terms','limitations'])if(typeof p[k]!=='string'||!p[k].trim())bad(`${k} is required`);
  const name=String(p.name??'').toLowerCase();if(names.has(name))bad('duplicate name');names.add(name);
  if(!URL(p.website_url))bad('website_url must be a public HTTPS URL');
  if(!DAY(p.reviewed_at))bad('reviewed_at must be a valid day');
  if(p.evidence_status!=='provider_claim')bad('evidence_status must retain provider_claim');
  if(p.status!=='published')bad('only published records may be projected');
  for(const k of LISTS)if(!uniqueStrings(p[k]))bad(`${k} must be a unique string array`);
  for(const [k,vocab] of [['roles',PROVIDER_ROLES],['service_modes',SERVICE_MODES],['capture_methods',CAPTURE_METHODS],['signals',PROVIDER_SIGNALS]])for(const v of p[k]??[])if(!Object.hasOwn(vocab,v))bad(`unknown ${k} token ${v}`);
  if(!p.roles?.length||!p.service_modes?.length)bad('roles and service_modes need an explicit scope');
  for(const id of p.related_dataset_ids??[])if(!resources.has(id))bad(`unknown related dataset ${id}`);
  for(const k of KEYS.filter(k=>!LISTS.includes(k)&&k!=='sources'))if(p[k]!==null&&typeof p[k]!=='string')bad(`${k} must be text or null`);
  if(!Array.isArray(p.sources)||!p.sources.length){bad('sources are required');continue;}
  const sourceIds=new Set(),covered=new Set();
  for(const s of p.sources){
   if(!s||typeof s!=='object'||Array.isArray(s)){bad('invalid source record');continue;}
   for(const k of Object.keys(s))if(!SOURCE_KEYS.includes(k))bad(`source field ${k} is not public`);
   if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.id??'')||sourceIds.has(s.id))bad('source ids must be valid and unique');sourceIds.add(s.id);
   if(!URL(s.url)||!s.title||!s.publisher||!s.locator)bad('each source needs URL, title, publisher and locator');
   if(s.published_at!==null&&(!DAY(s.published_at)||s.published_at>p.reviewed_at))bad('invalid source publication date');
   if(!uniqueStrings(s.fields)||!s.fields.length)bad('each source needs supported fields');
   for(const f of s.fields??[]){if(!CLAIMS.includes(f))bad(`unknown supported field ${f}`);covered.add(f);}
  }
  for(const f of CLAIMS)if(populated(p[f])&&!covered.has(f))bad(`${f} has no supporting source`);
  if(/docs\.google\.com|drive\.google\.com|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(JSON.stringify(p)))bad('private link or personal contact');
 }
 return errors;
}

export function providersFromWorkbook(book, resourceIds) {
 const rows=book[PROVIDER_TAB];if(!rows)return [];
 if(JSON.stringify(rows[0]?.slice(0,PROVIDER_HEADERS.length))!==JSON.stringify(PROVIDER_HEADERS)||rows[0]?.slice(PROVIDER_HEADERS.length).some(Boolean))throw new Error('Dataset Providers headers do not match the contract');
 const providers=[];
 for(const row of rows.slice(1)){
  if(!row.some(v=>v!==''&&v!==null&&v!==undefined))continue;
  if(String(row[24]??'')!=='published')continue;
  if(row.slice(25).some(Boolean))throw new Error('Dataset Providers has unrecognised populated columns');
  const p=Object.fromEntries(KEYS.map((k,i)=>[k,row[i]===undefined||row[i]===''?null:String(row[i])]));
  for(const k of [...LISTS,'sources']){try{p[k]=p[k]===null?[]:JSON.parse(p[k]);}catch{throw new Error(`Dataset provider ${p.provider_id}: ${k} must be strict JSON`);}}
  providers.push(p);
 }
 const errors=providerProblems(providers,resourceIds);if(errors.length)throw new Error(errors.join('\n'));
 return providers.sort((a,b)=>a.name.localeCompare(b.name,'en'));
}

export function buildDataSupply(providers, resourceIds) {
 const errors=providerProblems(providers,resourceIds);if(errors.length)throw new Error(errors.join('\n'));
 return {contract:'whyhumanoid/data-supply@1',note:'Source-reviewed provider offers. Capabilities are provider claims, not independently tested performance, availability or a quotation. Signals cover different services and configurations; confirm the selected scope. Empty fields remain unknown. Provider profiles are counted separately from data resources.',counts:{providers:providers.length,linked_resources:new Set(providers.flatMap(p=>p.related_dataset_ids)).size},vocabulary:{roles:PROVIDER_ROLES,service_modes:SERVICE_MODES,capture_methods:CAPTURE_METHODS,signals:PROVIDER_SIGNALS},providers};
}

export function dataSupplyProblems(supply,resourceIds){
 if(!supply||supply.contract!=='whyhumanoid/data-supply@1')return ['Invalid data supply contract'];
 const errors=[];
 for(const k of Object.keys(supply))if(!['contract','note','counts','vocabulary','providers'].includes(k))errors.push(`Data supply field ${k} is not public`);
 if(!Array.isArray(supply.providers))return [...errors,'Data supply providers must be an array'];
 errors.push(...providerProblems(supply.providers,resourceIds));
 if(JSON.stringify(supply.vocabulary)!==JSON.stringify({roles:PROVIDER_ROLES,service_modes:SERVICE_MODES,capture_methods:CAPTURE_METHODS,signals:PROVIDER_SIGNALS}))errors.push('Data supply vocabulary differs from the contract');
 if(supply.counts?.providers!==supply.providers.length||supply.counts?.linked_resources!==new Set(supply.providers.flatMap(p=>p.related_dataset_ids??[])).size)errors.push('Data supply counts differ from the records');
 return errors;
}
