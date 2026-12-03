// Public projection of the SAME reviewed profiles rendered on /software/<id>/.
// Reuse the master enrichment validator, retain claim kinds and sources, and reject unknown nested fields.
import { ENRICHMENT_HEADERS, parseEnrichmentRow, RESOURCE_TYPES, TASK_IDS } from './software-enrichment.js';

export const SOFTWARE_PATH = '/data/software/atlas.json';
export const SOFTWARE_API_PATH = '/v1/atlases/software';
const PROFILE_KEYS = ['id','name','provider','version_scope','summary','resource_type_label','filter_type','task_ids','classification_source_ids','scope_relationship','access_tags','facts','robot_relations','sources','enrichment_id','reviewed_at','catalogue'];
const CATALOGUE_KEYS = ['list','name','url','description','group','resource_type','task_ids'];
const ownKeys = (x, keys) => x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).every(k => keys.includes(k));
const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])) : value;
const publicUrl = value => {
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && !['docs.google.com','drive.google.com'].includes(u.hostname); }
  catch { return false; }
};
export function softwareProfiles(atlas, profile) {
  if (profile !== undefined && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(profile)) throw new Error('invalid profile id');
  if (!atlas || typeof atlas.snapshot !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(atlas.snapshot) || !Number.isFinite(Date.parse(atlas.snapshot)) || !Array.isArray(atlas.profiles) || atlas.profiles.length > 1000) throw new Error('invalid software snapshot');
  const ids = new Set();
  const profiles = atlas.profiles.map(p => {
    if (!ownKeys(p, PROFILE_KEYS) || ids.has(p.id) || !ownKeys(p.catalogue, CATALOGUE_KEYS)) throw new Error('invalid software profile');
    ids.add(p.id);
    const c = p.catalogue;
    if (!publicUrl(c.url) || !(c.description === null || typeof c.description === 'string') || !(c.group === null || typeof c.group === 'string') || !Object.hasOwn(RESOURCE_TYPES,c.resource_type) || !Array.isArray(c.task_ids) || c.task_ids.some(t=>!TASK_IDS.includes(t))) throw new Error('invalid catalogue scope');
    if (!Array.isArray(p.sources) || p.sources.some(s=>!ownKeys(s,['id','url','title','accessed','locator']) || !publicUrl(s.url))) throw new Error('invalid sources');
    if (!ownKeys(p.facts,['purpose','best_for','requirements','availability','license','evidence','limitations']) || Object.values(p.facts).some(items=>!Array.isArray(items) || items.some(f=>!ownKeys(f,['text','kind','source_ids'])))) throw new Error('invalid facts');
    if (!Array.isArray(p.robot_relations) || p.robot_relations.some(r=>!ownKeys(r,['robot','relationship','evidence','source_ids']))) throw new Error('invalid robot scope');
    const basis = { kind:'unclassified', excerpt:'', reason:'Reviewed public resource profile.', canonical:true, access_tags:p.access_tags,
      profile_resource_type:p.resource_type_label, profile_filter_type:p.filter_type, profile_task_ids:p.task_ids,
      profile_classification_source_ids:p.classification_source_ids, profile_scope_relationship:p.scope_relationship };
    const cells = [p.enrichment_id,c.list,c.name,c.url,JSON.stringify(c.task_ids),c.resource_type,JSON.stringify(basis),p.id,p.name,p.provider,p.version_scope,p.summary,JSON.stringify(p.facts),JSON.stringify(p.robot_relations),JSON.stringify(p.sources),p.reviewed_at];
    if(cells.length !== ENRICHMENT_HEADERS.length) throw new Error('invalid profile contract');
    const problems = [];
    const parsed = parseEnrichmentRow(cells,'public profile',problems);
    if(problems.length || !parsed.profile) throw new Error('invalid reviewed profile');
    const projected = { ...parsed.profile, enrichment_id:parsed.id, reviewed_at:parsed.reviewed_at,
      catalogue:Object.fromEntries(CATALOGUE_KEYS.map(k=>[k,c[k]])) };
    if (JSON.stringify(stable(projected)) !== JSON.stringify(stable(p))) throw new Error('profile fields do not match the reviewed contract');
    return projected;
  });
  return { snapshot:atlas.snapshot, note:'Source-reviewed software profiles. Claims and demonstrations retain their attribution, version, robot scope and limitations; they are not deployment certification.', total:profiles.length,
    profiles: profile === undefined ? profiles : profiles.filter(p=>p.id === profile) };
}
