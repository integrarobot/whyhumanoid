// Supervised selection, v0.1.0. Public claims are inputs, never supplier approval.
// No model, source-page scraping, headquarters inference or commercial ranking.
export const VERSION = '0.1.0';
export const TRANSFER_KEY = 'wh.integrator-selection.transfer.v1';
export const TASKS = [
  ['palletising','Palletising'], ['part_handling','Part and material handling'],
  ['machine_tending','Machine and station tending'], ['tote_handling','Tote, bin and parcel handling'],
  ['picking','Picking'], ['kitting_packing','Kitting, packing and sorting'], ['assembly','Assembly'],
  ['inspection','Inspection'], ['transport','Internal transport'], ['guidance_reception','Guidance and reception'],
  ['data_collection','Data collection and teleoperation'], ['research_education','Research and education'], ['events','Events and performances'],
];
const plain = x => typeof x === 'string' ? x.trim() : '';
const norm = x => plain(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const canonical = x => Array.isArray(x) ? x.map(canonical) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])) : x;
export async function fingerprint(x) {
  const b = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(x))));
  return [...new Uint8Array(b)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
const unknown = s => !plain(s) || /not (established|disclosed|published|stated|found)|to (confirm|establish)|unknown|unconfirmed/i.test(s);
const safeUrl = u => { try { const x=new URL(u);return x.protocol==='https:'&&!x.username&&!x.password; } catch{return false;} };
const source = (url,checked_at,locator,phase,attribution,publication_date=null) => ({url:safeUrl(url)?url:null,checked_at:checked_at||null,publication_date:publication_date||null,locator:locator||null,phase,attribution});
const capSource = c => source(c.source?.url,c.checked_at,c.source?.locator,c.evidence_stage,({customer_documented:'Customer-reported',partner_documented:'Partner-reported',provider_documented:'Provider-reported',offered:'Provider offering; delivery not established'})[c.evidence_stage]||'Author role not classified');
const projectSources = p => (p.sources||[]).map(s=>source(s.url,p.checked_at,s.locator,p.stage,s.attribution||'As recorded in the project; author role is not classified by this selector',s.publication_date||null));
const claimed = (value,sources,note='') => ({state:unknown(value)?'unknown':'stated',value:unknown(value)?null:value,sources:unknown(value)?[]:sources,note});

export function normalizeBrief(raw, atlas) {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Use a task, territory, load and environment.');
  const taskAliases={paletizado:'palletising',paletizacion:'palletising',palletizing:'palletising',inspeccion:'inspection',transporte:'transport',montaje:'assembly'};
  const task=taskAliases[norm(raw.task)]||plain(raw.task);
  const countryAliases={espana:'spain',es:'spain',esp:'spain',portugal:'portugal',francia:'france',alemania:'germany','reino-unido':'united-kingdom',italia:'italy'};
  const country0=norm(raw.territory).replaceAll(' ','-');
  const territory=countryAliases[country0]||country0;
  const vocab=atlas?.vocab?.territories||[];
  const validTerritory=vocab.some(x=>x.id===territory)||vocab.some(x=>norm(x.label)===norm(raw.territory));
  const id=vocab.find(x=>norm(x.label)===norm(raw.territory))?.id||territory;
  const load=raw.load_kg===null||raw.load_kg===undefined||raw.load_kg===''?null:Number(raw.load_kg);
  if(!TASKS.some(([id])=>id===task))throw Error('Choose a supported task; the selector cannot infer an unfamiliar task.');
  if(!validTerritory||id==='not-established')throw Error('Choose a recorded service territory. España is accepted as Spain.');
  if(load!==null&&(!Number.isFinite(load)||load<0||load>100000))throw Error('Load must be a non-negative number of kilograms, or unknown.');
  const environment=plain(raw.environment)||'unknown';
  if(!['indoor','outdoor','demanding','unknown'].includes(environment))throw Error('Choose the operating environment.');
  const platform=plain(raw.platform);
  if(platform&&!(atlas.vocab?.platforms||[]).some(x=>x.id===platform&&x.id!=='none'))throw Error('Choose a recorded platform, or leave it open.');
  return {task,territory:id,load_kg:load,environment,platform};
}

// A broad kitting/packing tag is not evidence of the narrower palletising operation.
const taskMatch = (record,task) => task==='palletising'
  ? /\b(palleti[sz](ing|ation)|paletizad[oa]|paletizacion)\b/i.test(record.task||'') && !/\b(no|not|without)\b/i.test(record.task||'')
  : (record.tasks||[]).includes(task);
function coverage(c,territory) {
  const text=c.service_territory||'';
  // These are location/activity evidence, not a local service commitment. Even a
  // positive result below is a stated territory, never a measured response SLA.
  const contextual=/headquarter|\bbase[ds]?\b|\bpresence\b|named project|project location|evidenced by|pilot|demonstration|event|not established|to confirm|needs confirmation/i.test(text);
  return !contextual && (c.territories||[]).includes(territory) && !unknown(text);
}
function checkKnowledge(k) {
  if(!k?.atlas||!Array.isArray(k.atlas.providers)||!Array.isArray(k.evidence?.projects))throw Error('The published evidence is unavailable. Use the directory and decision worksheet.');
  if(k.atlas.providers.length>1000||new Set(k.atlas.providers.map(p=>p.id)).size!==k.atlas.providers.length)throw Error('The published evidence needs review.');
}
const checkStates=['consistent','contradiction','changed','replaced','unavailable'];
function cleanChecks(raw,atlas) {
  if(!Array.isArray(raw)||raw.length>100)throw Error('Source review notes are not valid.');
  return raw.map(x=>{
    const p=atlas.providers.find(p=>p.id===x.provider_id);
    const date=plain(x.checked_at),validDate=/^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;
    if(!p||!checkStates.includes(x.state)||!plain(x.note)||x.note.length>500||!validDate)throw Error('Record a provider, review date and reason for each source check.');
    if(![...p.sources,...p.capabilities.map(c=>c.source?.url)].includes(x.url))throw Error('Review a source already recorded for this provider.');
    return {provider_id:p.id,state:x.state,note:x.note.trim(),checked_at:x.checked_at,url:x.url,attribution:'Buyer-entered source check; not independently verified'};
  });
}
export async function selectIntegrators(knowledge,raw,{sourceChecks=[],providerIds=null,createdAt=new Date().toISOString()}={}) {
  checkKnowledge(knowledge);
  const {atlas,evidence}=knowledge, brief=normalizeBrief(raw,atlas), checks=cleanChecks(sourceChecks,atlas);
  if(providerIds!==null&&(!Array.isArray(providerIds)||providerIds.length>3||providerIds.some(id=>!atlas.providers.some(p=>p.id===id))))throw Error('Choose up to three current catalogue providers.');
  const candidates=[],excluded=[];
  for(const p of atlas.providers){
    if(providerIds!==null&&!providerIds.includes(p.id))continue;
    const caps=p.capabilities||[], projects=evidence.projects.filter(pr=>(pr.participants||[]).some(x=>x.provider_id===p.id));
    const relevant=caps.filter(c=>taskMatch(c,brief.task)), related=projects.filter(pr=>taskMatch(pr,brief.task));
    const sourceReview=checks.filter(c=>c.provider_id===p.id);
    const reasons=[];
    if(p.status==='general')reasons.push('General robotics provider: no humanoid scope is established in the reviewed sources.');
    else if(p.status!=='humanoid')reasons.push('Humanoid scope is unconfirmed or an explicit catalogue exception.');
    if(!p.tags.roles.some(r=>['integration','engineering','software','operations'].includes(r))&&!caps.some(c=>['lead','oem','specialist'].includes(c.delivery_kind)))reasons.push('Only supply or another role is recorded; integration responsibility is not established.');
    if(!relevant.length&&!related.length)reasons.push('No evidence for this task is recorded. A broader task family or sector is insufficient.');
    const offered=relevant.filter(c=>['offered','documented'].includes(c.task_status));
    const delivered=related.filter(p=>['demonstration','trial','pilot','deployment'].includes(p.stage));
    if((relevant.length||related.length)&&!offered.length&&!delivered.length)reasons.push('The task appears only as a plan, announcement, simulation or unclassified activity.');
    const local=caps.filter(c=>coverage(c,brief.territory));
    if(!local.length)reasons.push('Service coverage for this territory is not established; headquarters and project sites do not establish it.');
    if(brief.platform&&!caps.some(c=>(c.platforms||[]).includes(brief.platform)))reasons.push('The exact requested platform is not named in the provider capability records; a manufacturer-level reference is insufficient.');
    if(sourceReview.some(c=>c.state!=='consistent'))reasons.push('A buyer-entered source check reports a contradiction, change, replacement or unavailable source. Resolve it before retaining this candidate.');
    if(reasons.length){excluded.push({id:p.id,name:p.display_name,reasons,source_checks:sourceReview,sources:p.sources,related_task:!!(relevant.length||related.length)});continue;}
    const basis=offered.length?offered:caps;
    const statedSources=basis.map(capSource), localSources=local.map(capSource);
    const attributes={
      task:{state:delivered.length?'documented_activity':'offered',value:delivered.length?delivered.map(pr=>`${pr.name}: ${pr.stage}`).join('; '):basis.map(c=>c.task||c.statement).join('; '),sources:delivered.length?delivered.flatMap(projectSources):statedSources,note:'Task-family evidence is not proof of the exact buyer operation or accepted performance.'},
      platform:claimed(p.fields.humanoid_platforms,p.sources.map(u=>source(u,p.fields.reviewed_at,null,'provider_scope','Provider scope, not project performance')), 'No capabilities are transferred between models or configurations.'),
      coverage:{state:'stated',value:local.map(c=>c.service_territory).join('; '),sources:localSources,note:'Stated service territory; local resources, travel terms and response time remain to be confirmed.'},
      integration:claimed(basis.map(c=>c.statement).filter(Boolean).join('; '),statedSources),
      maintenance:claimed(caps.map(c=>c.support).filter(s=>!unknown(s)).join('; '),caps.filter(c=>!unknown(c.support)).map(capSource),'A support offering or distribution role does not establish a response SLA.'),
      response_time:{state:'unknown',value:null,sources:[],note:'No response commitment is verified by this selector.'},
      load:{state:'unknown',value:null,sources:[],note:`${brief.load_kg===null?'Load is unknown.':`Buyer requests ${brief.load_kg} kg.`} Exact configuration, gripper, reach and sustained task capacity require checking.`},
      environment:{state:'unknown',value:null,sources:[],note:`Buyer environment: ${brief.environment}. Site and safety suitability have not been established.`},
    };
    candidates.push({id:p.id,name:p.display_name,website:p.url,robot_links:p.links?.robots||[],reason:'Recorded task scope, integration role and stated service territory make this a candidate for a supervised enquiry.',attributes,
      projects:related.map(pr=>({id:pr.id,name:pr.name,stage:pr.stage,dates:pr.dates||null,participants:pr.participants,sources:projectSources(pr),limitations:pr.limitations,conditions:pr.conditions||null})),
      limitations:p.fields.limitations,source_checks:sourceReview,provider_fingerprint:await fingerprint(p),
      evidence_fingerprint:await fingerprint(projects)});
  }
  candidates.sort((a,b)=>a.name.localeCompare(b.name,'en'));
  const selected=candidates.slice(0,3);
  const alternative=brief.task==='palletising'?{title:'Compare a dedicated palletising cell or cobot',url:'/other-robots/',note:'If the station is repeatable and indoor, investigate fixed automation alongside humanoids. Confirm payload, reach, cadence, variability and guarding; this is a route to assess, not a validated recommendation.'}:null;
  return {contract_version:VERSION,created_at:createdAt,brief,snapshot:atlas.snapshot,evidence_snapshot:evidence.exported_at,knowledge_fingerprint:await fingerprint(knowledge),decision:selected.length?'proposal':'abstain',
    candidates:selected,eligible_count:candidates.length,provider_filter:providerIds,additional_candidate_ids:candidates.slice(3).map(p=>p.id),excluded,source_checks:checks,
    questions:[`What evidence covers the exact ${TASKS.find(([id])=>id===brief.task)[1].toLowerCase()} operation, configuration and accepted output, including interventions and test conditions?`,
      `Who will install, maintain and recover the system in ${atlas.vocab.territories.find(x=>x.id===brief.territory)?.label||brief.territory}, with what contractual scope and response commitment?`,
      `What scoped test will establish load, environment, safety, acceptance and exit conditions, and how will a specialised alternative be compared?`],
    alternative,next_step:selected.length?'Review these claims and obtain a comparable scoped proposal before choosing a supplier.':'No provider is recommended on the available evidence. Refine the scope or obtain task and local-service evidence; use the directory and consider another technology.',
    ordering:'Alphabetical, capped at three; no quality score, paid ranking or global winner.',
    original_source_check:'Original pages are not fetched by this browser tool. Catalogue claims and buyer-entered checks are shown separately.'};
}

export async function recheckProposal(saved,knowledge) {
  if(saved?.contract_version!==VERSION) return {state:'unavailable',reason:'Unsupported or missing proposal version.'};
  try{
    const current=await selectIntegrators(knowledge,saved.brief,{sourceChecks:saved.source_checks||[],providerIds:saved.provider_filter??null,createdAt:saved.created_at});
    const states=[];
    for(const c of saved.candidates||[]){
      const p=knowledge.atlas.providers.find(x=>x.id===c.id);
      const projects=knowledge.evidence.projects.filter(pr=>(pr.participants||[]).some(x=>x.provider_id===c.id));
      states.push(!p?'unavailable':await fingerprint(p)!==c.provider_fingerprint||await fingerprint(projects)!==c.evidence_fingerprint?'changed':'unchanged');
    }
    const same=JSON.stringify((saved.candidates||[]).map(x=>x.id))===JSON.stringify(current.candidates.map(x=>x.id));
    return {state:states.includes('unavailable')?'unavailable':states.includes('changed')||!same||saved.knowledge_fingerprint!==current.knowledge_fingerprint?'changed':'unchanged',current,
      reason:'Compared with the currently published catalogue. This does not reverify an original source page.'};
  }catch{return {state:'unavailable',reason:'Current catalogue evidence or saved scope is unavailable. Preserve the draft for manual review.'};}
}

// Reuse existing native Planner option records and its idempotent /intake/draft
// transaction. No new case store, permissions, statuses or schema are introduced.
export function plannerDraft(proposal,{revision,operationId,confirmed,signature}={}) {
  if(confirmed!==true)throw Error('Confirm saving the proposal and its evidence first.');
  if(proposal?.contract_version!==VERSION||!Number.isInteger(revision)||!/^[A-Za-z0-9_-]{8,100}$/.test(operationId||''))throw Error('Reload the case and review a supported proposal.');
  const meta={contract_version:VERSION,operation_id:operationId,signature:signature||null,created_at:proposal.created_at,brief:proposal.brief,knowledge_fingerprint:proposal.knowledge_fingerprint,provider_filter:proposal.provider_filter,candidates:proposal.candidates.map(c=>({id:c.id,provider_fingerprint:c.provider_fingerprint,evidence_fingerprint:c.evidence_fingerprint})),source_checks:proposal.source_checks};
  const bundle={kind:'option',client_id:'selection_review',data:{title:'Integrator selection: supervised proposal',approach:'unknown',proposal:proposal.next_step,
    proof_needed:proposal.questions.join('\n'),constraints:[proposal.ordering,proposal.original_source_check,proposal.alternative?.note].filter(Boolean).join('\n'),
    evidence:JSON.stringify({excluded:proposal.excluded.filter(x=>x.related_task).slice(0,8).map(x=>({id:x.id,reasons:x.reasons})),excluded_count:proposal.excluded.length,eligible_count:proposal.eligible_count,snapshot:proposal.snapshot}),
    source_urls:['https://whyhumanoid.com/integrators/'],notes:JSON.stringify({integrator_selection:meta})}};
  const items=[bundle,...proposal.candidates.map((c,i)=>({kind:'option',client_id:'selection_provider_'+i,data:{title:c.name+' integration enquiry',provider:c.name,approach:'unknown',
    proposal:c.reason,proof_needed:proposal.questions.join('\n'),constraints:c.limitations||'Exact project suitability remains unknown.',
    evidence:JSON.stringify({task:c.attributes.task,platform:c.attributes.platform}),setup_scope:JSON.stringify({coverage:c.attributes.coverage,integration:c.attributes.integration,load:c.attributes.load,environment:c.attributes.environment}),
    operating_scope:JSON.stringify({maintenance:c.attributes.maintenance,response_time:c.attributes.response_time}),responsibility:JSON.stringify(c.projects),source_urls:[...new Set(Object.values(c.attributes).flatMap(a=>a.sources.map(s=>s.url)).filter(Boolean))].slice(0,20),
    notes:JSON.stringify({integrator_selection_provider:{operation_id:operationId,id:c.id,provider_fingerprint:c.provider_fingerprint,evidence_fingerprint:c.evidence_fingerprint}})}}))];
  // Fail visibly rather than truncating evidence to fit a native paragraph.
  for(const item of items)for(const [field,value] of Object.entries(item.data))if(typeof value==='string'&&value.length>(['title','provider'].includes(field)?200:4000))throw Error('This proposal exceeds the Planner field limit. Download it and refine the comparison before saving.');
  const body={revision,operation_id:operationId,source_note:'Buyer-confirmed supervised integrator proposal; catalogue claims are not supplier validation.',items};
  if(JSON.stringify(body).length>55000)throw Error('The proposal exceeds the authorised draft size. Download it for review.');
  return body;
}
export function savedSelection(item) {
  try {const m=JSON.parse(item?.data?.notes||'{}').integrator_selection;return m?.contract_version===VERSION?m:null;}catch{return null;}
}
