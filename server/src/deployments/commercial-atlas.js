// Bundle only the reviewed public event ledger, never private case or account data.
// CI rebuilds the public snapshot and validates all sources, stages and references.
import review from '../../../tools/commercial-evidence.json' with { type: 'json' };
export const COMMERCIAL_ATLAS = Object.freeze({id:'commercial-evidence', title:'Commercial commitments and follow-up signals', access:'public', path:'/v1/atlases/commercial-evidence', collections:['events','supplier_statements','outcomes'], parameters:['profile']});
const slug = s => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-');
export function readCommercial(profile) {
  if(profile!==undefined && (typeof profile!=='string'||profile.length>80||!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(profile))) return null;
  const events=[];
  for(const r of review.relationships)for(const e of r.events){
    const type=e.kind.replaceAll('_','-');
    if(profile && ![r.buyer,r.supplier,type,e.event_id,r.relationship_id].some(v=>slug(v).includes(profile)))continue;
    events.push({id:e.event_id,relationship_id:r.relationship_id,case_ids:e.case_ids,buyer:r.buyer,supplier:r.supplier,context:r.context,
      type,date:e.source.published,source:e.source.publisher,speaker:e.source.speaker,url:e.source.url,
      evidence:e.statement,model:e.model??null,terms:e.terms??null,value:e.value??null,quantities:e.quantities??[],
      next:r.next_checks.join(' '),gaps:r.gaps,checked_on:e.checked_on});
  }
  events.sort((a,b)=>(b.date ?? '').localeCompare(a.date ?? '')||a.id.localeCompare(b.id));
  const supplier_statements=review.supplier_statements.filter(s=>!profile||slug(s.supplier).includes(profile));
  const byCase = new Map(review.relationships.flatMap(r => r.case_ids.map(id => [id, r])));
  const exactProfile = profile && review.outcomes.some(x=>x.stage===profile || x.price_type===profile);
  const outcomes = review.outcomes.flatMap(o => {
    const r = byCase.get(o.case_id);
    if (!r) return [];
    if (profile && profile !== 'outcomes') {
      const match = exactProfile
        ? o.stage===profile || o.price_type===profile
        : [r.buyer,r.supplier,r.relationship_id,o.case_id].some(v=>slug(v).includes(profile));
      if (!match) return [];
    }
    return [{buyer:r.buyer, supplier:r.supplier, relationship_id:r.relationship_id, ...o}];
  });
  return {outcomes,supplier_statements,version:review.version,reviewed_on:review.reviewed_on,scope:'Public events by source date. An undated source has date null. Plans are not sales. Missing values are unknown. Events may overlap. Outcomes are case reviews, not a conversion cohort. Never add amounts across sites. Only paid denotes an actual payment.',events};
}
