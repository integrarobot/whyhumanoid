import{readFileSync,writeFileSync}from'node:fs';import{createRequire}from'node:module';
const require=createRequire(import.meta.url),logic=require('../assets/benchmark-evidence-core.js'),core=require('../assets/atlas-core.js');
const root=new URL('../',import.meta.url),read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
export const MODEL_FILE='data/benchmarks/model-evidence.json';
export const modelPath=id=>`/benchmarks/models/${id}/`;
export function buildModelEvidence(atlas,identity,sources){
 const cp=new Map(identity.checkpoints.map(c=>[c.id,c])),relations=new Map(identity.results.map(r=>[r.id,r])),locations=core.locate(atlas);
 const models=identity.models.map(m=>{
  const records=atlas.results.filter(r=>cp.get(relations.get(r.id)?.checkpoint_id)?.model_id===m.id);
  return{...m,path:modelPath(m.id),checkpoints:identity.checkpoints.filter(c=>c.model_id===m.id),benchmarks:[...new Set(records.map(r=>r.benchmark_id))],observation_ids:records.map(r=>r.id)};
 });
 const ids=new Set(models.flatMap(m=>m.observation_ids));
 return{contract:'benchmark-model-evidence/1',title:'Model evidence passports',snapshot:atlas.snapshot,review:identity.review,limitations:['Only explicitly mapped checkpoints are included. Unresolved results remain in the full Atlas.','Different adaptations and embodiments are separate conditions, not repeated tests of one universal model.','Evidence grades describe who reports a result; the registry remains under review.'],sources,models,results:atlas.results.filter(r=>ids.has(r.id)).map(r=>({...r,checkpoint_id:relations.get(r.id).checkpoint_id,grade:relations.get(r.id).grade,path:locations[r.id]+'#'+r.id,binomial_reference:logic.interval(r)})),benchmarks:atlas.benchmarks.map(b=>({id:b.id,name:b.name,source_url:b.source_url}))};
}
export function modelEvidence(){return read(MODEL_FILE);}
if(process.argv[1]?.endsWith('/benchmark-model-evidence.mjs')){
 const out=buildModelEvidence(read('data/benchmarks/atlas.json'),read('data/benchmarks/identity.json'),read('data/benchmarks/source-archives.json'));
 const text=JSON.stringify(out,null,1)+'\n';if(process.argv.includes('--check')){if(readFileSync(new URL(MODEL_FILE,root),'utf8')!==text)throw Error('Model evidence is stale');}else writeFileSync(new URL(MODEL_FILE,root),text);console.log(out.models.length+' model passports; '+out.results.length+' mapped observations');
}
