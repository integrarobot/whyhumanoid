// Contract of the reviewed capability relations (data/capabilities/relations.json, 17 Dec 2026). Pure: shared by the
// Worker, the page generator and tools/capabilities.mjs. The file relates existing catalogue records by id and never
// copies them. Every stated fact cites a claim, every claim cites one source or one catalogue record with a dated basis,
// and whatever is not settled is an explicit unknown. Exact keys: an unexpected field makes the whole file invalid.

export const CONTRACT = 'whyhumanoid/capabilities@1';
export const CAPABILITY_KINDS = Object.freeze(['robot_task', 'agent_interface', 'skill_library', 'product_claim']);
// Strength of what is documented, never a score or a recommendation.
export const EVIDENCE_STAGES = Object.freeze({
  reported_operation: 'Reported operation',
  provider_described: 'Described by the provider',
  source_code_available: 'Public source code',
  proof_of_concept: 'Proof of concept',
  experimental_demo: 'Experimental demo',
  announced: 'Announced',
});
export const CLAIM_KINDS = Object.freeze(['provider_statement', 'operator_statement', 'experimental_demo', 'proof_of_concept', 'plan', 'historical_figure']);
export const STATEMENT_STATUS = Object.freeze(['stated', 'not_established', 'not_applicable']);
export const SOURCE_BASES = Object.freeze({ source_published: 'published_at', source_updated: 'updated_at', source_checked: 'checked_at' });
export const RECORD_BASES = Object.freeze(['record_reported', 'record_source_published', 'record_checked']);
export const UNKNOWN_TOPICS = Object.freeze(['permission', 'version', 'commercial', 'availability', 'territory', 'cost', 'safety', 'reliability', 'licence', 'robot_identity', 'installation']);
export const REF_ROLES = Object.freeze({ robot: 'other_robot_model', robot_family: 'other_robot_family', case: 'other_robot_case', offer: 'offer', offer_inclusion_unknown: 'offer', software_profile: 'software_profile' });
export const ROBOT_SCOPES = Object.freeze(['catalogue_model', 'named_by_source', 'not_identified']);
export const UPDATE_KINDS = Object.freeze(['new_capability', 'new_evidence', 'correction', 'withdrawal']);

export const REF = /^(?:offer:off_[a-z0-9_]{1,150}|other_robot_model:OR-M-[A-Z0-9-]{1,80}|other_robot_case:OR-C-[A-Z0-9-]{1,80}|other_robot_family:[a-z0-9-]{1,60}|software_profile:[a-z0-9]+(?:-[a-z0-9]+)*)$/;
export const CAPABILITY_ID = /^cap-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const TASK_ID = /^task_[a-z0-9]+(?:_[a-z0-9]+)*_v[1-9][0-9]*$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const refKind = (ref) => String(ref).split(':')[0];
export const refId = (ref) => String(ref).slice(String(ref).indexOf(':') + 1);

export const realDay = (s) => { if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const t = new Date(`${s}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === s; };
const utcTime = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(s) && realDay(s.slice(0, 10)) && !Number.isNaN(Date.parse(s));
const publicUrl = (s) => { try { const u = new URL(s); return u.protocol === 'https:' && !u.username && !u.password && !/(^|\.)(docs|drive|sheets)\.google\.com$/.test(u.hostname); } catch { return false; } };

const KEYS = {
  file: ['contract', 'title', 'note', 'reviewed_at', 'baseline', 'sources', 'interfaces', 'tasks', 'capabilities', 'updates'],
  baseline: ['recorded_at', 'note'],
  source: ['id', 'url', 'title', 'publisher', 'published_at', 'updated_at', 'checked_at', 'locator', 'scope'],
  interface: ['id', 'name', 'provider', 'software_profile'],
  task: ['id', 'label', 'label_es', 'phrases', 'summary', 'validation', 'next_checks'],
  check: ['id', 'text', 'closes'],
  capability: ['id', 'task_id', 'kind', 'title', 'summary', 'interface_id', 'robot_scope', 'evidence_stage', 'refs', 'claims', 'actions', 'observations', 'permission', 'enabled_version', 'commercial', 'dependencies', 'portability', 'human_work', 'economics', 'unknowns'],
  scope: ['kind', 'refs', 'names', 'manufacturer', 'note'],
  ref: ['ref', 'role', 'reviewed', 'pending'],
  claim: ['id', 'kind', 'text', 'source_id', 'record', 'as_of'],
  asOf: ['date', 'basis'],
  item: ['text', 'claim_ids'],
  statement: ['status', 'text', 'claim_ids'],
  commercial: ['status', 'text', 'ref_ids', 'claim_ids'],
  portability: ['skill', 'licence'],
  economics: ['installation', 'runtime'],
  unknown: ['id', 'topic', 'text'],
  update: ['id', 'kind', 'capability_ids', 'claim_ids', 'summary', 'first_published_at'],
};

// All problems of the file; empty when valid. Never throws, whatever the input.
export function capabilityProblems(file) {
  const problems = [];
  const bad = (where, what) => { problems.push(`${where}: ${what}`); };
  try { check(file, bad); } catch { bad('file', 'malformed'); }
  return problems;
}

function check(file, bad) {
  const shape = (o, keys, where) => {
    if (!o || typeof o !== 'object' || Array.isArray(o)) { bad(where, 'not an object'); return false; }
    const want = KEYS[keys];
    if (Object.keys(o).length !== want.length || want.some((k) => !Object.hasOwn(o, k))) { bad(where, 'fields differ from the contract'); return false; }
    return true;
  };
  const text = (s, where, max = 600) => { if (typeof s !== 'string' || !s.trim() || s.length > max || /[<>]/.test(s)) bad(where, 'invalid text'); };
  const list = (a, where, max = 200) => { if (!Array.isArray(a) || a.length > max) { bad(where, 'not a bounded list'); return []; } return a; };
  const seen = new Set();
  const unique = (id, pattern, where) => { if (typeof id !== 'string' || !pattern.test(id)) bad(where, 'invalid id'); else if (seen.has(id)) bad(where, 'duplicate id'); else seen.add(id); };

  if (!shape(file, 'file', 'file')) return;
  if (file.contract !== CONTRACT) bad('file', `contract is not ${CONTRACT}`);
  text(file.title, 'title'); text(file.note, 'note');
  if (!realDay(file.reviewed_at)) bad('reviewed_at', 'invalid date');
  if (shape(file.baseline, 'baseline', 'baseline')) { text(file.baseline.note, 'baseline.note'); if (!realDay(file.baseline.recorded_at) || file.baseline.recorded_at > file.reviewed_at) bad('baseline', 'invalid date'); }

  const sources = new Map();
  for (const s of list(file.sources, 'sources')) {
    if (!shape(s, 'source', `source ${s?.id}`)) continue;
    unique(s.id, SLUG, `source ${s.id}`); sources.set(s.id, s);
    for (const k of ['title', 'publisher', 'locator', 'scope']) text(s[k], `source ${s.id}.${k}`);
    if (!publicUrl(s.url)) bad(`source ${s.id}`, 'invalid public URL');
    if (!realDay(s.checked_at) || s.checked_at > file.reviewed_at) bad(`source ${s.id}`, 'invalid checked_at');
    for (const k of ['published_at', 'updated_at']) if (s[k] !== null && (!realDay(s[k]) || s[k] > s.checked_at)) bad(`source ${s.id}`, `invalid ${k}`);
  }
  const interfaces = new Map();
  for (const i of list(file.interfaces, 'interfaces')) {
    if (!shape(i, 'interface', `interface ${i?.id}`)) continue;
    // An interface may share its slug with a source or a profile; ids are unique within interfaces.
    if (!SLUG.test(i.id) || interfaces.has(i.id)) bad(`interface ${i.id}`, 'invalid or duplicate id');
    interfaces.set(i.id, i); text(i.name, `interface ${i.id}.name`); text(i.provider, `interface ${i.id}.provider`);
    if (i.software_profile !== null && !SLUG.test(i.software_profile)) bad(`interface ${i.id}`, 'invalid profile id');
  }

  const tasks = new Map();
  for (const t of list(file.tasks, 'tasks')) {
    if (!shape(t, 'task', `task ${t?.id}`)) continue;
    unique(t.id, TASK_ID, `task ${t.id}`); tasks.set(t.id, t);
    for (const k of ['label', 'label_es', 'summary']) text(t[k], `task ${t.id}.${k}`);
    if (!list(t.phrases, `task ${t.id}.phrases`).length || !list(t.validation, `task ${t.id}.validation`).length || !list(t.next_checks, `task ${t.id}.next_checks`).length) bad(`task ${t.id}`, 'needs phrases, validation and next checks');
    t.phrases.forEach((p) => text(p, `task ${t.id}.phrases`, 100));
    t.validation.forEach((p) => text(p, `task ${t.id}.validation`));
    for (const c of t.next_checks) if (shape(c, 'check', `check ${c?.id}`)) { unique(c.id, SLUG, `check ${c.id}`); text(c.text, `check ${c.id}`); }
  }

  const unknownTask = new Map();
  const claimCapability = new Map();
  const capabilities = new Set();
  for (const c of list(file.capabilities, 'capabilities')) {
    const at = `capability ${c?.id}`;
    if (!shape(c, 'capability', at)) continue;
    unique(c.id, CAPABILITY_ID, at); capabilities.add(c.id);
    text(c.title, `${at}.title`); text(c.summary, `${at}.summary`);
    if (!tasks.has(c.task_id)) bad(at, 'unknown task');
    if (!CAPABILITY_KINDS.includes(c.kind)) bad(at, 'unknown kind');
    if (!Object.hasOwn(EVIDENCE_STAGES, c.evidence_stage)) bad(at, 'unknown evidence stage');
    if (c.interface_id !== null && !interfaces.has(c.interface_id)) bad(at, 'unknown interface');
    if (['agent_interface', 'skill_library'].includes(c.kind) !== (c.interface_id !== null)) bad(at, 'kind and interface disagree');

    const refs = new Set();
    for (const r of list(c.refs, `${at}.refs`)) {
      if (!shape(r, 'ref', `${at}.refs`)) continue;
      if (!REF.test(r.ref) || refs.has(r.ref)) bad(at, `invalid or duplicate ref ${r.ref}`);
      refs.add(r.ref);
      if (!Object.hasOwn(REF_ROLES, r.role) || REF_ROLES[r.role] !== refKind(r.ref)) bad(at, `role does not fit ${r.ref}`);
      if (typeof r.pending !== 'boolean' || (r.pending && r.role !== 'software_profile')) bad(at, `only a software profile may be pending: ${r.ref}`);
      if (r.role === 'robot_family' ? r.reviewed !== null : typeof r.reviewed !== 'string' || !r.reviewed) bad(at, `invalid reviewed marker: ${r.ref}`);
    }
    if (c.interface_id !== null) { const p = interfaces.get(c.interface_id)?.software_profile; if (p && !refs.has(`software_profile:${p}`)) bad(at, 'interface profile is not referenced'); }

    if (shape(c.robot_scope, 'scope', `${at}.robot_scope`)) {
      const s = c.robot_scope;
      const rs = list(s.refs, `${at}.robot_scope.refs`); const ns = list(s.names, `${at}.robot_scope.names`);
      text(s.note, `${at}.robot_scope.note`); text(s.manufacturer, `${at}.robot_scope.manufacturer`); ns.forEach((n) => text(n, `${at}.robot_scope.names`, 80));
      const ok = { catalogue_model: rs.length > 0 && ns.length > 0, named_by_source: !rs.length && ns.length > 0, not_identified: !rs.length && !ns.length }[s.kind];
      if (!ROBOT_SCOPES.includes(s.kind) || !ok) bad(at, 'robot scope does not fit its kind');
      if (rs.some((r) => refKind(r) !== 'other_robot_model' || !refs.has(r))) bad(at, 'robot scope cites a model that is not referenced');
    }

    const claims = new Set();
    for (const k of list(c.claims, `${at}.claims`)) {
      if (!shape(k, 'claim', `claim ${k?.id}`)) continue;
      unique(k.id, /^clm-[a-z0-9-]+$/, `claim ${k.id}`); claims.add(k.id); claimCapability.set(k.id, c.id); text(k.text, `claim ${k.id}`);
      if (!CLAIM_KINDS.includes(k.kind)) bad(`claim ${k.id}`, 'unknown kind');
      if ((k.source_id === null) === (k.record === null)) { bad(`claim ${k.id}`, 'needs exactly one source or record'); continue; }
      if (!shape(k.as_of, 'asOf', `claim ${k.id}.as_of`)) continue;
      if (!realDay(k.as_of.date) || k.as_of.date > file.reviewed_at) bad(`claim ${k.id}`, 'invalid date');
      if (k.source_id !== null) {
        const s = sources.get(k.source_id);
        if (!s) bad(`claim ${k.id}`, 'unknown source');
        else if (!Object.hasOwn(SOURCE_BASES, k.as_of.basis) || s[SOURCE_BASES[k.as_of.basis]] !== k.as_of.date) bad(`claim ${k.id}`, 'date is not the one its source gives');
        else if (k.as_of.basis === 'source_checked' && (s.published_at || s.updated_at)) bad(`claim ${k.id}`, 'uses the checking date although the source is dated');
      } else if (!refs.has(k.record)) bad(`claim ${k.id}`, 'cites a record the capability does not reference');
      else if (!RECORD_BASES.includes(k.as_of.basis)) bad(`claim ${k.id}`, 'unknown date basis');
    }
    if (!claims.size) bad(at, 'has no claim');

    const cites = (ids, where, needed) => { const l = list(ids, where); if (needed && !l.length) bad(where, 'a stated fact cites no claim'); if (!needed && l.length) bad(where, 'cites claims for something not stated'); if (l.some((x) => !claims.has(x))) bad(where, 'cites an unknown claim'); };
    for (const k of ['actions', 'observations', 'dependencies']) for (const i of list(c[k], `${at}.${k}`)) if (shape(i, 'item', `${at}.${k}`)) { text(i.text, `${at}.${k}`); cites(i.claim_ids, `${at}.${k}`, true); }
    const statement = (s, where) => { if (!shape(s, 'statement', where)) return; text(s.text, where); if (!STATEMENT_STATUS.includes(s.status)) bad(where, 'unknown status'); cites(s.claim_ids, where, s.status === 'stated'); };
    statement(c.permission, `${at}.permission`); statement(c.enabled_version, `${at}.enabled_version`); statement(c.human_work, `${at}.human_work`);
    if (shape(c.portability, 'portability', `${at}.portability`)) { statement(c.portability.skill, `${at}.portability.skill`); statement(c.portability.licence, `${at}.portability.licence`); }
    if (shape(c.economics, 'economics', `${at}.economics`)) { statement(c.economics.installation, `${at}.economics.installation`); statement(c.economics.runtime, `${at}.economics.runtime`); }
    if (shape(c.commercial, 'commercial', `${at}.commercial`)) {
      const m = c.commercial; const offers = list(m.ref_ids, `${at}.commercial.ref_ids`); text(m.text, `${at}.commercial`);
      if (!['stated', 'not_established'].includes(m.status)) bad(`${at}.commercial`, 'unknown status');
      if (offers.some((r) => !c.refs.some((x) => x.ref === r && x.role === 'offer'))) bad(`${at}.commercial`, 'cites an offer the capability does not reference');
      if (list(m.claim_ids, `${at}.commercial.claim_ids`).some((x) => !claims.has(x))) bad(`${at}.commercial`, 'cites an unknown claim');
      if ((m.status === 'stated') !== (offers.length + m.claim_ids.length > 0)) bad(`${at}.commercial`, 'status and evidence disagree');
    }
    if (!list(c.unknowns, `${at}.unknowns`).length) bad(at, 'lists no unknown');
    for (const u of c.unknowns) if (shape(u, 'unknown', `unknown ${u?.id}`)) { unique(u.id, /^unk-[a-z0-9-]+$/, `unknown ${u.id}`); unknownTask.set(u.id, c.task_id); text(u.text, `unknown ${u.id}`); if (!UNKNOWN_TOPICS.includes(u.topic)) bad(`unknown ${u.id}`, 'unknown topic'); }
  }
  for (const t of tasks.values()) {
    if (![...file.capabilities].some((c) => c.task_id === t.id)) bad(`task ${t.id}`, 'has no capability');
    for (const c of t.next_checks) if (!list(c.closes, `check ${c.id}`).length || c.closes.some((u) => unknownTask.get(u) !== t.id)) bad(`check ${c.id}`, 'must close unknowns of its own task');
  }
  for (const u of list(file.updates, 'updates', 2000)) {
    if (!shape(u, 'update', `update ${u?.id}`)) continue;
    unique(u.id, /^upd-[a-z0-9-]+$/, `update ${u.id}`); text(u.summary, `update ${u.id}`);
    if (!UPDATE_KINDS.includes(u.kind)) bad(`update ${u.id}`, 'unknown kind');
    if (!list(u.capability_ids, `update ${u.id}`).length || u.capability_ids.some((x) => !capabilities.has(x))) bad(`update ${u.id}`, 'unknown capability');
    if (list(u.claim_ids, `update ${u.id}`).some((x) => !u.capability_ids.includes(claimCapability.get(x)))) bad(`update ${u.id}`, 'cites a claim of another capability');
    // A product update needs the verified time it was first live, after the baseline.
    if (!utcTime(u.first_published_at) || u.first_published_at.slice(0, 10) < file.baseline.recorded_at) bad(`update ${u.id}`, 'needs a publication time after the baseline');
  }
}
