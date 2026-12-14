#!/usr/bin/env node
// Explicit reviewed product IDs only. Preserve every other published product, including products absent from the
// native export, and update coverage from this public union rather than replacing it with the whole master.
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {readDatabase,validateDatabase,isInternalField} from './export-database.mjs';
import {componentsCore,coverageProblems} from './export-components.mjs';
import {COMPONENT_FIELDS,COMPONENT_WITHHELD,componentProblems} from '../server/src/components/catalogue.js';

const root=new URL('../',import.meta.url);
const publicFields=new Set(['_row',...COMPONENT_FIELDS.filter(k=>!COMPONENT_WITHHELD.includes(k))]);
const clone=x=>JSON.parse(JSON.stringify(x));
const tally=(rows,key)=>rows.reduce((out,r)=>({...out,[key(r)]:(out[key(r)]??0)+1}),{});

// The backend's scoped import applies the normal Components parser and public projection in a disposable database.
// Unrelated workbook tabs, including private deployment history, cannot change or block this product-only source.
export async function componentSource(values,exportedAt) {
  if(!Number.isFinite(Date.parse(exportedAt)))throw new Error('A valid export timestamp is required');
  const {createTestDb}=await import('../server/test/helpers.js');
  const {runScopedImport}=await import('../server/src/import/scoped.js');
  const db=createTestDb();
  const result=await runScopedImport(db,values,Math.floor(Date.parse(exportedAt)/1000),{datasets:['hardware','component-software']});
  if(!result.ok)throw new Error(`Components source import failed: ${result.error}`);
  const {results}=await db.prepare("SELECT preview_rank, data, preview_data FROM premium_rows WHERE dataset = 'hardware' AND visibility = 'customer' ORDER BY position").all();
  const rows=results.map(r=>({_row:r.preview_rank,...Object.fromEntries(Object.entries(JSON.parse(r.preview_data??r.data)).filter(([k])=>!isInternalField(k)))}));
  return {tabs:{hardware:{rows}}};
}

export function upsertComponentSnapshot(database,coverage,fresh,ids,{exportedAt}) {
  if(!Array.isArray(ids)||!ids.length||ids.length>50||new Set(ids).size!==ids.length||ids.some(id=>!/^CMP-[A-Z]{3}-\d{3,}$/.test(id)))throw new Error('Review 1 to 50 distinct Component IDs');
  if(!Number.isFinite(Date.parse(exportedAt)))throw new Error('A valid export timestamp is required');
  const W=componentsCore(),current=database.tabs.hardware,software=database.tabs['component-software'];
  const priorIds=current.rows.map(r=>r.component_id);
  if(new Set(priorIds).size!==priorIds.length||!isDeepStrictEqual(priorIds,coverage.ids.products))throw new Error('Published coverage and product IDs disagree');
  if(!isDeepStrictEqual(software.rows.map(r=>r.component_id),coverage.ids.software))throw new Error('Related software coverage disagrees');
  const source=new Map();
  for(const id of ids){
    const candidates=fresh.tabs.hardware.rows.filter(r=>r.component_id===id);
    if(candidates.length!==1)throw new Error(`${id}: expected one source product, found ${candidates.length}`);
    const r=candidates[0];
    for(const key of Object.keys(r))if(!publicFields.has(key))throw new Error(`${id}: withheld or unknown field ${key}`);
    source.set(id,r);
  }
  const problems=componentProblems([...source.values()],[]);
  if(problems.length)throw new Error(problems.join('; '));
  const added=ids.filter(id=>!priorIds.includes(id)),updated=[],unchanged=[];
  const rows=current.rows.map(r=>{
    if(!source.has(r.component_id))return r;
    const next={...source.get(r.component_id),_row:r._row};
    if(isDeepStrictEqual(r,next)){unchanged.push(r.component_id);return r;}
    updated.push(r.component_id);return next;
  });
  rows.push(...added.map(id=>source.get(id)));
  if(!added.length&&!updated.length)return {database,coverage,added,updated,unchanged};
  const index={...database.index,tabs:database.index.tabs.map(t=>t.id!=='hardware'?t:{
    ...t,entries_total:t.entries_total+added.length,source_rows_total:t.source_rows_total+added.length,
    preview_entries:rows.length,preview_source_rows:t.preview_source_rows+added.length,
    ...(added.length?{additions:[...(t.additions??[]),{ids:added,snapshot:exportedAt}]}:{}),
    ...(updated.length?{revisions:[...(t.revisions??[]),{ids:updated,snapshot:exportedAt}]}:{}),
  })};
  const tabs={...database.tabs,hardware:{...current,rows}};
  const bad=validateDatabase(index,tabs);if(bad.length)throw new Error(bad.join('; '));
  const next=clone(coverage);
  next.counts={
    ...next.counts,products:rows.length,software:software.rows.length,
    references:[...rows,...software.rows].reduce((n,r)=>n+W.parseSources(r.sources).length,0),
    by_class:tally(rows,r=>W.classOf(r.group)),by_principle:tally(rows,r=>W.facetsOf(r).principle),
    by_family:tally(rows,r=>r.family),by_component_class:tally(rows,r=>W.familyOf(r)),by_review:tally(rows,r=>W.reviewState(r)),
  };
  next.ids={products:rows.map(r=>r.component_id),software:[...coverage.ids.software]};
  next.snapshot={...next.snapshot,
    ...(added.length?{additions:[...(next.snapshot.additions??[]),{ids:added,exported_at:exportedAt}]}:{}),
    ...(updated.length?{revisions:[...(next.snapshot.revisions??[]),{ids:updated,exported_at:exportedAt}]}:{}),
  };
  const errors=coverageProblems(next);if(errors.length)throw new Error(errors.join('; '));
  return {database:{index,tabs},coverage:next,added,updated,unchanged};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const arg=n=>process.argv.includes(n)?process.argv[process.argv.indexOf(n)+1]:null;
  if(!arg('--from')||!arg('--ids')||!arg('--exported-at'))throw new Error('usage: node tools/upsert-components.mjs --from <private export> --ids <reviewed IDs> --exported-at <ISO> [--receipt <private receipt>]');
  const ids=arg('--ids').split(',').map(s=>s.trim()).filter(Boolean),exportedAt=new Date(arg('--exported-at')).toISOString();
  const current=readDatabase(),coverage=JSON.parse(readFileSync(new URL('data/components/coverage.json',root)));
  const fresh=await componentSource(JSON.parse(readFileSync(arg('--from'),'utf8')),exportedAt);
  const result=upsertComponentSnapshot(current,coverage,fresh,ids,{exportedAt});
  if(result.added.length||result.updated.length){
    writeFileSync(new URL('data/preview/index.json',root),JSON.stringify(result.database.index,null,1)+'\n');
    writeFileSync(new URL('data/preview/hardware.json',root),JSON.stringify(result.database.tabs.hardware)+'\n');
    writeFileSync(new URL('data/components/coverage.json',root),JSON.stringify(result.coverage,null,1)+'\n');
  }
  const receipt={ids,exported_at:exportedAt,added:result.added,updated:result.updated,unchanged:result.unchanged,products_before:current.tabs.hardware.rows.length,products_after:result.database.tabs.hardware.rows.length,unselected_products_preserved:true,related_software_preserved:true};
  if(arg('--receipt'))writeFileSync(arg('--receipt'),JSON.stringify(receipt,null,2)+'\n');
  console.log(JSON.stringify(receipt));
}
