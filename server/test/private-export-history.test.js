import test from 'node:test';
import assert from 'node:assert/strict';


test('private export history uses authentic payloads without importing historical current rows', async () => {
  const {mkdtempSync,writeFileSync,rmSync} = await import('node:fs');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const {createTestDb,fixtureWorkbook} = await import('./helpers.js');
  const {seedPrivateExportHistory,historyFilesFromArgs} = await import('../../tools/private-export-history.mjs');
  const {recordHash,canonicalPayload} = await import('../src/deployments/records.js');
  const {DATASETS_BY_ID,tabValues} = await import('../src/datasets.js');
  const {normalizeTab} = await import('../src/import/normalize.js');
  const folder=mkdtempSync(join(tmpdir(),'wh-private-history-'));
  try {
    const file=join(folder,'prior.json'),book=fixtureWorkbook(),db=createTestDb();writeFileSync(file,JSON.stringify(book));
    const result=await seedPrivateExportHistory(db,[file,file],1700000000);
    const spec=DATASETS_BY_ID.get('deployments'),rows=normalizeTab(spec,tabValues(book,spec)).rows.filter(r=>r.visibility==='customer').map(r=>r.data);
    assert.equal(result.revisions,rows.length);
    const cached=(await db.prepare('SELECT record_id, sha256, payload_json FROM deployment_record_revisions').all()).results;
    for(const row of rows){const found=cached.find(x=>x.record_id===row.record_id);assert.equal(found.sha256,await recordHash(row));assert.equal(found.payload_json,canonicalPayload(row));}
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM premium_rows').first()).n,0);
    assert.deepEqual(historyFilesFromArgs(['node','--history-from',file,'--history-from',file]),[file,file]);
    assert.throws(()=>historyFilesFromArgs(['--history-from','--check']),/needs a private/);
    const bad=join(folder,'invalid.json');writeFileSync(bad,JSON.stringify({Deployments:[['wrong header']]}));
    const empty=createTestDb();await assert.rejects(seedPrivateExportHistory(empty,[file,bad],1700000000));
    assert.equal((await empty.prepare('SELECT COUNT(*) AS n FROM deployment_record_revisions').first()).n,0);
  } finally {rmSync(folder,{recursive:true,force:true});}
});
