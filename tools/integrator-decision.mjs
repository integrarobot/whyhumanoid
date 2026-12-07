import {readFileSync,writeFileSync} from 'node:fs';
import {newWorksheet,evaluateWorksheet,parseWorksheet} from '../assets/integrator-decision-core.js';
const root=new URL('../',import.meta.url);
const f=JSON.parse(readFileSync(new URL('data/integrators/decision-framework.json',root),'utf8'));
const text={type:'string',maxLength:8000};
// Draft checkpoints may hold partially entered evidence; the shared core enforces completeness at evaluation.
const evidenceDate={anyOf:[{const:''},{type:'string',format:'date'}]};
const evidence={type:'object',additionalProperties:false,required:['kind','source','locator','observed_at','checked_at','claim','limitations'],properties:{kind:{enum:f.evidence_kinds},source:text,locator:text,observed_at:evidenceDate,checked_at:evidenceDate,claim:text,limitations:text}};
const evidenceList={type:'array',maxItems:15,items:{$ref:'#/$defs/evidence'}};
const item={type:'object',additionalProperties:false,required:['state','reason','evidence','accepted_na'],properties:{state:{enum:f.assessment_states},reason:text,evidence:evidenceList,accepted_na:{type:'boolean'}}};
const object=properties=>({type:'object',additionalProperties:false,required:Object.keys(properties),properties});
const provider=object({id:{...text,minLength:1},name:{...text,minLength:1},reviewed_scope:text,gates:object(Object.fromEntries(f.gates.map(x=>[x.id,{$ref:'#/$defs/assessment'}]))),criteria:object(Object.fromEntries(f.criteria.map(x=>[x.id,{$ref:'#/$defs/assessment'}]))),rollout:object({accepted:{type:'boolean'},scope:text,note:text,evidence:evidenceList})});
const schema={$schema:'https://json-schema.org/draft/2020-12/schema',title:'Private integrator decision worksheet',description:'Structural validation only. The shared decision core also validates evidence dates, scope, conditional proof and acceptance.',$defs:{evidence,assessment:item},...object({version:{const:f.version},cutoff:{type:'string',format:'date'},scope:object({...Object.fromEntries(f.scope_fields.map(x=>[x.id,text])),stage:{enum:['shortlist','pilot','rollout']}}),must_have:{type:'array',uniqueItems:true,items:{enum:f.criteria.map(x=>x.id)}},providers:{type:'array',maxItems:3,items:provider}})};
const files={'data/integrators/decision-worksheet.json':newWorksheet(f,f.updated_at),'data/integrators/decision-worksheet.schema.json':schema};
if(process.argv[2]==='--worksheet'){
  if(!process.argv[3])throw Error('Provide the private worksheet path');
  console.log(JSON.stringify(evaluateWorksheet(parseWorksheet(readFileSync(process.argv[3],'utf8'),f),f),null,2));
}else{
  for(const [path,value]of Object.entries(files)){
    const output=JSON.stringify(value,null,2)+'\n';
    if(process.argv.includes('--check')){if(readFileSync(new URL(path,root),'utf8')!==output)throw Error(`Regenerate ${path}`);}
    else writeFileSync(new URL(path,root),output);
  }
  console.log(process.argv.includes('--check')?'Decision method downloads are current':'Decision method downloads generated');
}
