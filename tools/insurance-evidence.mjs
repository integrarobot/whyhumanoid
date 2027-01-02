import assert from 'node:assert/strict';
import {rentalClaimsFile} from './insurance-rental-claims.mjs';
import {mowerFiles} from './insurance-mower-limits.mjs';
import {autonomyFiles} from './insurance-autonomy.mjs';
import {subseaFile} from './insurance-subsea.mjs';
import {lossFile} from './insurance-exposure.mjs';
import {fleetFile} from './insurance-fleet.mjs';
import {usageFile} from './insurance-usage.mjs';
import {priceFile} from './insurance-age.mjs';
import {airFile} from './insurance-air.mjs';
import {operatingFile} from './insurance-delivery.mjs';

// Only fields displayed in the public directory and published research are eligible.
// Each table keeps its own unit of observation. No worksheet state enters the build.
export function evidenceFiles({records,models},{sources,events,histories,scenarios,profiles}) {
  const csvCell=value=>{
    if(value===null||value===undefined)return '';
    assert(typeof value==='string'||Number.isFinite(value),'Unexpected evidence field');
    const s=String(value);
    assert(!/^[\s\uFEFF]*[=+@-]|[\x00-\x1F]|mail\.google|mailto:|\/Users\/|privado\/|@|[?&](?:token|auth|key|signature)=/i.test(s),'Only public data may be exported');
    return '"'+s.replaceAll('"','""')+'"';
  };
  const make=(file,label,headers,rows)=>{
    assert(rows.length && rows.every(r=>r.length===headers.length));
    assert(headers.length===new Set(headers).size);
    const csv=[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\n')+'\n';
    return {file,label,count:rows.length,csv};
  };
  const url=fragment=>'https://whyhumanoid.com/insurance/#'+fragment;
  const join=list=>list.join(' | ');
  const refs=list=>join(list.map(id=>sources[id].url));
  const evidence=make('coverage.csv','Coverage records',
    ['record_id','category','other_categories','market','robot','provider_or_operator','evidence_type','risks',
     'cost_as_published','pricing_basis','limit_or_share','deductible_or_share','scope','check','reviewed','listed_until','source_url','record_url'],
    records.map(r=>[r.id,r.category,join(r.alsoCategories||[]),r.market,r.robot,r.company,r.type,join(r.risks),
     r.cost,r.pricing,r.limit,r.excess,r.scope,r.gap,r.checked,r.validUntil,r.source,url(r.id)]));
  const claims=make('claims-incidents.csv','Events and recalls',
    ['event_id','kind','market','robot','title','use','occurred','reported','impact','evidence',
     'payment_or_settlement_amount','currency','payment_scope','payment_note','repair','retained','downtime',
     'court_date','court_currency','claimed','awarded','court_record_deductible','collection_date','collection_note',
     'question','risk_id','coverage_record_id','reviewed','source_urls','event_url'],
    events.map(e=>[e.id,e.kind,e.market,e.robot,e.title,e.use,e.occurred,e.reported,e.impact,e.evidence,
     e.settlement?.amount,e.settlement?.currency,e.settlement?.scope,e.settlement?.note,e.repair,e.retained,e.downtime,
     e.ruling?.date,e.ruling?.currency,e.ruling?.claimed,e.ruling?.awarded,e.ruling?.deductible,e.ruling?.collection?.date,e.ruling?.collection?.note,
     e.question,e.risk,e.record,e.checked,refs(e.refs),url('case-'+e.id)]));
  const history=make('history.csv','History entries',
    ['history_id','robot','scope','use','step','period','entry','qualification','related_event_ids','related_coverage_ids','risk_id','reviewed','source_url','history_url'],
    histories.flatMap(h=>h.steps.map((s,i)=>[h.id,h.robot,h.scope,h.use,i+1,s.when,s.entry,h.note,join(h.events),join(h.records),h.risk,h.checked,sources[s.ref].url,url('history-'+h.id)])));
  const risks=make('risks.csv','Risk scenarios',
    ['risk_id','title','profiles','exposure','scenario','impact','question','control','comparison','consequence',
     'related_event_ids','related_coverage_ids','reviewed','source_urls','risk_url'],
    scenarios.map(s=>[s.id,s.title,join(profiles.filter(p=>p.risks.includes(s.id)).map(p=>p.title)),s.exposure,s.example,s.impact,s.question,s.control,s.contrast,
     s.consequence,join(s.events),join(s.records),s.checked,refs(s.refs),url('risk-'+s.id)]));
  const scale=make('adoption.csv','Sales and deployment examples',
    ['robot_or_family','reported_scale','basis','protection_context','related_record_id','scale_source_url','comparison_url'],
    models.map(([name,metric,basis,description,id,source])=>[name,metric,basis,description,id,source,url(id)]));
  return [evidence,claims,history,risks,scale,operatingFile(sources,make),airFile(sources,make),priceFile(records,sources,make),usageFile(records,sources,make),fleetFile(sources,make),lossFile(make),subseaFile(sources,make),...autonomyFiles(sources,make),...mowerFiles(sources,make),rentalClaimsFile(sources,make)];
}
