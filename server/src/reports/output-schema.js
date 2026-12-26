// Strict Responses API output schemas, derived from the same model the Planner validates.
import { RELEASE_SECTIONS } from '../planner/release.js';
import { KINDS } from '../planner/model.js';
import { TASK_TAGS, SECTORS } from './evidence.js';
const object=properties=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
const nullable=s=>({...s,type:[s.type,'null'],...(s.enum?{enum:[...s.enum,null]}:{})});
export const INTAKE_OUTPUT_SCHEMA=object({sufficient:{type:'boolean'},coverage:{type:'string'},limits:{type:'string'},questions:{type:'array',items:{type:'string'}},country:{type:'string'},sector:{type:'string',enum:SECTORS},task_tags:{type:'array',items:{type:'string',enum:TASK_TAGS}}});
export const VERDICT_OUTPUT_SCHEMA=object({pass:{type:'boolean'},problems:{type:'array',items:{type:'string'}}});
function scalar(field){
  const base=field.kind==='select'?{type:'string',enum:field.options.map(([key])=>key)}:field.kind==='number'?{type:'number'}:field.kind==='urls'?{type:'array',items:{type:'string'}}:{type:'string'};
  return {...(field.required?base:nullable(base)),description:field.label};
}
function entry(section){
  const fields=(section.record?KINDS[section.record].fields:section.entry).filter(f=>!['ref','progress','economics','scope','intervention'].includes(f.kind));
  const properties=Object.fromEntries(fields.map(f=>[f.id,scalar(f)]));
  if(section.dated){properties.due_on=nullable({type:'string'});properties.initial_status=nullable({type:'string',enum:KINDS[section.record].statusOptions.map(([key])=>key)});}
  if(section.record==='action')properties.depends_on_key=nullable({type:'string'});
  return object(properties);
}
export function releaseOutputSchema({evidence}={}){
  const properties={};
  // The scene and its absence are never written by a model: the autonomous flow adds the absence itself (review R1).
  for(const section of RELEASE_SECTIONS.filter(s=>!['replay','replay_absence'].includes(s.kind))){
    const base=section.kind==='list'?{type:'array',items:entry(section)}:section.kind==='group'?entry(section):scalar({...section,required:true});
    properties[section.id]=section.required?base:nullable(base);
  }
  // Constrained decoding excludes discovery-only URLs; validation remains authoritative.
  if(evidence?.length){
    const urls=[...new Set(evidence.map(source=>source.url))],ids=[...new Set(evidence.map(source=>source.source_id))];
    for(const section of ['alternatives','providers']){
      const fields=properties[section]?.items?.properties;
      if(fields?.source_urls)fields.source_urls.items.enum=urls;
      if(fields?.purchase_url)fields.purchase_url.enum=[...urls,null];
    }
    properties.sources.items.properties.url.enum=urls;
    properties.sources.items.properties.id.enum=ids;
    properties.claims.items.properties.source_id.enum=ids;
  }
  return object(properties);
}
