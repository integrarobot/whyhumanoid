// Pure browser/Node rules. User assessments are not independently verified evidence.
export const MAX_BYTES = 262144;
const plain = x => x && typeof x === 'object' && !Array.isArray(x);
const str = x => typeof x === 'string' && x.length <= 8000;
const present = x => str(x) && x.trim().length > 0;
const date = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const keys = (x, allowed, where) => assert(plain(x) && Object.keys(x).every(k => allowed.includes(k)), `Unexpected fields in ${where}`);
export const scopeKey = w => JSON.stringify([w.scope, w.must_have]);
const blankItem = () => ({state:'unknown',reason:'',evidence:[],accepted_na:false});
export function newWorksheet(f, cutoff = new Date().toISOString().slice(0,10)) {
  return {version:f.version,cutoff,scope:{...Object.fromEntries(f.scope_fields.map(x => [x.id,''])),stage:'shortlist'},must_have:[],providers:[]};
}
export function newProvider(f, id, name) {
  return {id,name,reviewed_scope:'',gates:Object.fromEntries(f.gates.map(x=>[x.id,blankItem()])),criteria:Object.fromEntries(f.criteria.map(x=>[x.id,blankItem()])),rollout:{accepted:false,scope:'',note:'',evidence:[]}};
}
export function parseWorksheet(text, f) {
  assert(typeof text === 'string' && new TextEncoder().encode(text).length <= MAX_BYTES,'Worksheet exceeds 256 KiB');
  const w = JSON.parse(text); validateWorksheet(w,f,{draft:true}); return w;
}
// A draft checkpoint may hold partially entered evidence (blank locator, dates or claim); evaluation stays strict.
function evidence(list, f, cutoff, where, draft = false) {
  assert(Array.isArray(list) && list.length <= 15,`Invalid evidence in ${where}`);
  for (const e of list) {
    keys(e,['kind','source','locator','observed_at','checked_at','claim','limitations'],where);
    assert(f.evidence_kinds.includes(e.kind),`Invalid evidence kind in ${where}`);
    for (const k of ['source','locator','claim']) assert(draft ? str(e[k]) : present(e[k]),`Missing ${k} in ${where}`);
    assert(str(e.limitations),`Missing limitations field in ${where}`);
    for (const k of ['observed_at','checked_at']) assert((draft && e[k] === '') || (date(e[k]) && e[k] <= cutoff),`Invalid or post-cut-off ${k} in ${where}`);
    if (e.observed_at && e.checked_at) assert(e.observed_at <= e.checked_at,`Evidence checked before observation in ${where}`);
  }
}
export function validateWorksheet(w,f,{draft=false}={}) {
  assert(new TextEncoder().encode(JSON.stringify(w)).length <= MAX_BYTES,'Worksheet exceeds 256 KiB');
  keys(w,['version','cutoff','scope','must_have','providers'],'worksheet');
  assert(w.version === f.version,'Unsupported framework version');
  assert(date(w.cutoff),'Invalid evidence cut-off');
  keys(w.scope,[...f.scope_fields.map(x=>x.id),'stage'],'scope');
  for (const x of f.scope_fields) assert(str(w.scope[x.id]),`Missing scope field: ${x.id}`);
  assert(['shortlist','pilot','rollout'].includes(w.scope.stage),'Invalid decision stage');
  assert(Array.isArray(w.must_have) && new Set(w.must_have).size === w.must_have.length && w.must_have.every(x=>f.criteria.some(c=>c.id===x)),'Invalid must-have criteria');
  assert(Array.isArray(w.providers) && w.providers.length <= 3,'Select zero to three providers');
  assert(new Set(w.providers.map(p=>p.id)).size === w.providers.length,'Duplicate provider');
  for (const p of w.providers) {
    keys(p,['id','name','reviewed_scope','gates','criteria','rollout'],'provider');
    assert(present(p.id) && present(p.name) && str(p.reviewed_scope),'Invalid provider identity or review scope');
    for (const [type,rows] of [['gates',f.gates],['criteria',f.criteria]]) {
      keys(p[type],rows.map(x=>x.id),type);
      for (const row of rows) {
        const x=p[type][row.id], where=`${p.name}: ${row.label}`;
        keys(x,['state','reason','evidence','accepted_na'],where);
        assert(f.assessment_states.includes(x.state) && str(x.reason) && typeof x.accepted_na === 'boolean',`Invalid assessment in ${where}`);
        evidence(x.evidence,f,w.cutoff,where,draft);
        if (!draft && x.state !== 'unknown') assert(present(x.reason),`Explain the assessment in ${where}`);
        if (!draft && x.state === 'not_applicable') assert(x.accepted_na,`Buyer must accept the exemption in ${where}`);
        if (!draft && ['meets','partial','does_not_meet'].includes(x.state)) {
          assert(x.evidence.some(e=>!['hypothesis','not_documented'].includes(e.kind)),`Evidence required in ${where}`);
          if (row.id === 'fleet_performance' && x.state === 'meets') assert(x.evidence.some(e=>!['hypothesis','not_documented','contracted'].includes(e.kind)),`A contract is not fleet performance in ${where}`);
        }
      }
    }
    keys(p.rollout,['accepted','scope','note','evidence'],'rollout');
    assert(typeof p.rollout.accepted === 'boolean' && str(p.rollout.scope) && str(p.rollout.note),'Invalid rollout acceptance');
    evidence(p.rollout.evidence,f,w.cutoff,'rollout',draft);
    if(!draft && p.rollout.accepted) assert(present(p.rollout.note) && p.rollout.evidence.some(e=>e.kind==='buyer_observed'),'Rollout requires buyer-observed acceptance evidence and a note');
  }
  return w;
}
export function evaluateWorksheet(w,f) {
  validateWorksheet(w,f);
  const incomplete=f.scope_fields.filter(x=>!present(w.scope[x.id])).map(x=>x.label);
  return {version:f.version,cutoff:w.cutoff,assessment_basis:'Buyer-entered assessments; not independently verified by Why Humanoid?',providers:w.providers.map(p=>{
    const mandatory=[...f.gates.map(r=>({...r,...p.gates[r.id]})),...f.criteria.filter(r=>w.must_have.includes(r.id)).map(r=>({...r,...p.criteria[r.id]}))];
    const failed=mandatory.filter(x=>x.state==='does_not_meet').map(x=>x.label);
    const unresolved=mandatory.filter(x=>['unknown','conflicting','partial'].includes(x.state)).map(x=>x.label);
    const stale=p.reviewed_scope!==scopeKey(w);
    const reasons=[];
    let status;
    // Never use stale assessments to decide suitability for a changed scope.
    if(stale || incomplete.length) {status='resolve_before_selection';if(stale)reasons.push('Review the current scope and must-haves');if(incomplete.length)reasons.push(`Define: ${incomplete.join(', ')}`);}
    else if(failed.length) {status='not_suitable_for_scope';reasons.push(`Failed must-haves: ${failed.join(', ')}`);}
    else if(unresolved.length) {status='resolve_before_selection';reasons.push(`Resolve: ${unresolved.join(', ')}`);}
    else if(w.scope.stage==='rollout' && !(p.rollout.accepted && p.rollout.scope===scopeKey(w))) {status='resolve_before_rollout';reasons.push('Buyer acceptance of results, requirements and economics for this scope is missing or stale');}
    else status=w.scope.stage==='rollout'?'candidate_for_rollout':'candidate_for_scoped_pilot';
    return {id:p.id,name:p.name,status,label:f.outcomes[status],reasons,gaps:f.criteria.filter(r=>['unknown','partial','conflicting','does_not_meet'].includes(p.criteria[r.id].state)).map(r=>({criterion:r.id,state:p.criteria[r.id].state,next_question:r.question})),exemptions:mandatory.filter(x=>x.state==='not_applicable').map(x=>({criterion:x.id,reason:x.reason})),next_step:status==='not_suitable_for_scope'?'Change the scope or consider another provider; retain the reason.':status.startsWith('resolve_')?'Resolve the listed items before choosing or expanding.':'Review evidence and agree a scoped next step. This is not purchase authority, certification or a validated supplier rating.'};
  })};
}
