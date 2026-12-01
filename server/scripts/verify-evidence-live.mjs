import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const [origin,reportPath]=process.argv.slice(2);assert.ok(origin?.startsWith('https://'));assert.ok(reportPath);
const read=(p)=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const requests=read('../test/fixtures/evidence/regression.json');
async function get(path){const r=await fetch(origin+path);assert.equal(r.status,200,path);return r.json();}
const [dep,hum,contract]=await Promise.all(['/v1/datasets/deployments/preview','/v1/datasets/humanoids/preview','/v1/evidence/contract'].map(get));
assert.equal(dep.rows.length,dep.total_rows);assert.equal(hum.rows.length,hum.total_rows);
const db=new DatabaseSync(':memory:');const fields=contract.contract.evidence_fields;db.exec('CREATE TABLE evidence ('+fields.map(f=>'"'+f+'" TEXT').join(',')+')');
const insert=db.prepare('INSERT INTO evidence VALUES ('+fields.map(()=>'?').join(',')+')');for(const r of dep.rows)insert.run(...fields.map(f=>r[f]??null));
const caseCounts=new Map();for(const r of dep.rows.filter(r=>/^GXO\b/.test(r.organization_name)&&r.robot_model==='Digit'))caseCounts.set(r.deployment_id,(caseCounts.get(r.deployment_id)??0)+1);
const selectedCase=[...caseCounts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0];assert.ok(selectedCase);requests[1].request.filters={deployment_id:selectedCase};for(const i of [4,5])requests[i].request.deployment_id=selectedCase;
const sql=[
 'SELECT COUNT(DISTINCT deployment_id) cases, COUNT(DISTINCT record_id) records FROM evidence',
 "SELECT COUNT(DISTINCT deployment_id) cases, COUNT(DISTINCT record_id) records FROM evidence WHERE deployment_id=?",
 "SELECT robot_model,COUNT(DISTINCT deployment_id) cases FROM evidence WHERE organization_name LIKE 'BMW%' GROUP BY robot_model ORDER BY robot_model",
 'SELECT operational_status,verification_status,COUNT(DISTINCT record_id) records FROM evidence GROUP BY operational_status,verification_status ORDER BY operational_status,verification_status',
 "SELECT record_id,publication_date,operational_status,verification_status,source_url FROM evidence WHERE deployment_id=? ORDER BY publication_date DESC,record_id ASC LIMIT 1",
 "SELECT record_id,publication_date,operational_status,source_url FROM evidence WHERE deployment_id=? AND publication_date<='2023-12-31' ORDER BY publication_date DESC,record_id ASC LIMIT 1",
 "SELECT COUNT(DISTINCT deployment_id) cases FROM evidence WHERE operational_status='planned'",
 'SELECT country,COUNT(DISTINCT deployment_id) cases FROM evidence GROUP BY country ORDER BY country',
];
const figure=hum.rows.find(r=>/^Figure 03\b/.test(r.Robot)),neo=hum.rows.find(r=>r.Robot==='NEO (Home Robot)'),atlas=hum.rows.find(r=>/^Atlas.*Electric/i.test(r.Robot))??hum.rows.find(r=>/^Atlas/.test(r.Robot));assert.ok(figure&&neo&&atlas);
for(const i of [2,8]) requests[i].request.filters.organization_name=[...new Set(dep.rows.filter(r=>/^BMW/.test(r.organization_name)).map(r=>r.organization_name))];
requests[8].request.catalogue_id=figure.id;requests[9].request.robot=neo.Robot;requests[10].request.robot=atlas.Robot;
assert.ok(dep.rows.some(r=>r.robot_model==='Figure 02'&&/^BMW/.test(r.organization_name)));assert.ok(dep.rows.some(r=>/^GXO/.test(r.organization_name)));
const client=new Client({name:'whyhumanoid-live-controls-check',version:'1.0.0'});await client.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp')));
assert.ok((await client.listTools()).tools.some(t=>t.name==='query_evidence'));
const report={checked_at:new Date().toISOString(),origin,contract_version:contract.contract.version,public_records:dep.rows.length,public_robots:hum.rows.length,checks:[]};
try{
 for(const [i,c] of requests.entries()){
  const response=await fetch(origin+'/v1/evidence/query',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(c.request)});assert.equal(response.status,200,c.id);assert.match(response.headers.get('cache-control'),/private.*no-store/);assert.match(response.headers.get('vary'),/Authorization/i);
  const http=await response.json(),mcp=JSON.parse((await client.callTool({name:'query_evidence',arguments:{request:c.request}})).content[0].text);assert.deepEqual(mcp,http,c.id+' HTTP/MCP parity');const partialLatest=[4,5].includes(i)&&dep.rows.some(r=>r.deployment_id===c.request.deployment_id&&!/^\d{4}-\d{2}-\d{2}$/.test(r.publication_date??''));const expectedStatus=partialLatest?'insufficient_evidence':c.status;assert.equal(http.status,expectedStatus,c.id);assert.equal(http.trace.snapshot_sha256,contract.trace.snapshot_sha256,'snapshot drift');
  if(partialLatest){assert.equal(http.rows,null);assert.deepEqual(http.reason_codes,['insufficient_publication_date_precision']);}else if(i<8)assert.deepEqual(http.rows,db.prepare(sql[i]).all(...([1,4,5].includes(i)?[selectedCase]:[])).map(r=>({...r})),c.id+' independent SQL');else{assert.deepEqual(http.reason_codes,c.reason_codes,c.id);assert.equal(http.rows,null);assert.ok(http.provenance.catalogue_ids.length||http.provenance.record_ids.length,'gap grounded in existing source/target');}
  for(const id of http.provenance.record_ids)assert.ok(dep.rows.some(r=>r.record_id===id),'provenance public');
  report.checks.push({id:c.id,request:c.request,status:http.status,rows:http.rows,reason_codes:http.reason_codes,record_count:http.provenance.record_ids.length,case_count:http.provenance.case_ids.length});
 }
 for(const path of ['/v1/evidence/query','/mcp']){
  const r=await fetch(origin+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer invalid-live-controls-check',accept:'application/json, text/event-stream'},body:JSON.stringify(path==='/mcp'?{jsonrpc:'2.0',id:1,method:'tools/list'}:requests[0].request)});assert.equal(r.status,401);report.checks.push({check:'invalid credential '+path,status:401});
 }
 for(const request of [{operation:'sql',sql:'SELECT * FROM accounts'},{operation:'aggregate',metrics:['cases'],dimensions:['city']},{operation:'aggregate',metrics:['cases'],sql:'SELECT *'},{operation:'latest_evidence',deployment_id:'x',published_on_or_before:'2026-02-30'}]){
  const r=await fetch(origin+'/v1/evidence/query',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request)});assert.equal(r.status,200);assert.equal((await r.json()).status,'not_evaluated');
 }
 const hq={operation:'aggregate',metrics:['cases'],dimensions:['organization_country']};const hqResult=await(await fetch(origin+'/v1/evidence/query',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(hq)})).json();assert.deepEqual(hqResult.rows,db.prepare('SELECT organization_country,COUNT(DISTINCT deployment_id) cases FROM evidence GROUP BY organization_country ORDER BY organization_country').all().map(r=>({...r})));
 report.snapshot_sha256=contract.trace.snapshot_sha256;report.snapshots=contract.trace.snapshots;report.result='PASS';report.twelve_questions=12;report.additional={unsupported_requests:4,organization_country:true,invalid_credentials:2};writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({origin,result:'PASS',questions:12,totals:report.checks[0].rows,snapshot_sha256:report.snapshot_sha256}));
}finally{await client.close();db.close();}
