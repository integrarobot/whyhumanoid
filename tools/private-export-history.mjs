// A fresh in-memory export needs the authentic prior payloads that live D1 already retains.
// Seed only its private revision cache from explicitly supplied, independently retained workbook exports.
// This neither imports their current rows nor proves that a revision exists in production: the live scoped dry run
// still checks D1. Never print or write these payloads/hashes to a public artifact.
import {readFileSync} from 'node:fs';
import {DATASETS_BY_ID,tabValues} from '../server/src/datasets.js';
import {normalizeTab} from '../server/src/import/normalize.js';
import {revisionsOf,revisionStatements,storedRevisionKeys} from '../server/src/deployments/import.js';
export async function seedPrivateExportHistory(db, files = [], now = Math.floor(Date.now()/1000)) {
  const revisions=[];
  for(const file of files){
    const book=JSON.parse(readFileSync(file,'utf8')),spec=DATASETS_BY_ID.get('deployments'),values=tabValues(book,spec);
    if(!values)throw new Error('Private history export has no Deployments tab');
    const rows=normalizeTab(spec,values).rows.filter(r=>r.visibility==='customer').map(r=>r.data);
    revisions.push(...await revisionsOf(rows));
  }
  const pending=revisionStatements(db,revisions,{stored:await storedRevisionKeys(db),now,runId:'private-export-history'});
  if(pending.statements.length)await db.batch(pending.statements);
  return {files:files.length,revisions:pending.inserted};
}
export const historyFilesFromArgs = (args=process.argv) => args.flatMap((x,i)=>x==='--history-from'?[args[i+1]]:[]).map(x=>{
  if(!x||x.startsWith('--'))throw new Error('--history-from needs a private historical workbook export path');
  return x;
});
