// Fixed public Datasets snapshot, shared by HTTP and MCP; no workbook or D1 reader.
import { HttpError } from '../http.js';
import { buildAtlas, snapshotProblems, MODALITIES, LEARNING_USES, useLabel } from './atlas.js';

export const DATASETS_PATH = '/data/datasets/atlas.json';
export const DATASETS_API_PATH = '/v1/atlases/datasets';
export const DATASETS_ATLAS = Object.freeze({ id:'datasets', title:'Robot learning resources and source-reviewed data suppliers', access:'public', path:DATASETS_API_PATH, collections:['resources','quantities','data_supply.providers'] });
export const MAX_DATASETS_BYTES = 2 * 1024 * 1024;
const skeleton = buildAtlas({ catalogue:[], metrics:[] });
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, allowed) => object(value) && Object.keys(value).every(key=>allowed.includes(key));
const scalar = value => value === null || ['string','boolean'].includes(typeof value) || (typeof value === 'number' && Number.isFinite(value));
const stable = value => Array.isArray(value) ? value.map(stable) : object(value) ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])])) : value;
const same = (a,b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));

export function publicDatasetsSnapshot(atlas) {
  if (!keys(atlas,[...Object.keys(skeleton),'data_supply']) || !['title','subtitle','note'].every(key=>typeof atlas[key]==='string') || !keys(atlas.snapshot,['exported_at','built_at']) || Object.keys(atlas.snapshot).length!==2 || Object.values(atlas.snapshot).some(value=>value!==null && (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value))))) throw Error('invalid snapshot');
  if (!Array.isArray(atlas.resources) || atlas.resources.length>5000 || !Array.isArray(atlas.quantities) || atlas.quantities.length>50000) throw Error('invalid rows');
  const stringArrays=['learning_uses','body_families','parents','children'];
  for (const resource of atlas.resources) {
    if (!object(resource) || typeof resource.id!=='string' || typeof resource.name!=='string') throw Error('invalid resource');
    for (const [key,value] of Object.entries(resource)) {
      if (stringArrays.includes(key)) { if (!Array.isArray(value) || value.some(item=>typeof item!=='string')) throw Error('invalid list'); }
      else if (key==='modalities') { if (!Array.isArray(value) || value.some(item=>!keys(item,['key','partial']) || Object.keys(item).length!==2 || !Object.hasOwn(MODALITIES,item.key) || typeof item.partial!=='boolean')) throw Error('invalid modality'); }
      else if (key==='related_benchmarks') { if (!Array.isArray(value) || value.some(item=>!keys(item,['id','name']) || Object.keys(item).length!==2 || typeof item.id!=='string' || !(item.name===null || typeof item.name==='string'))) throw Error('invalid benchmark'); }
      else if (!scalar(value)) throw Error('invalid resource field');
    }
  }
  for (const quantity of atlas.quantities) if (!object(quantity) || typeof quantity.id!=='string' || Object.values(quantity).some(value=>!scalar(value))) throw Error('invalid quantity');
  if (!keys(atlas.counts,Object.keys(skeleton.counts)) || Object.keys(atlas.counts).length!==Object.keys(skeleton.counts).length) throw Error('invalid counts');
  for (const [key,value] of Object.entries(atlas.counts)) {
    if (['by_lane','by_class'].includes(key)) { if (!keys(value,Object.keys(skeleton.counts[key])) || Object.keys(value).length!==Object.keys(skeleton.counts[key]).length || Object.values(value).some(n=>!Number.isSafeInteger(n)||n<0)) throw Error('invalid count group'); }
    else if (!Number.isSafeInteger(value) || value<0) throw Error('invalid count');
  }
  const modalities=new Set(atlas.resources.flatMap(resource=>resource.modalities.map(item=>item.key)));
  const uses=new Set(atlas.resources.flatMap(resource=>resource.learning_uses));
  const vocabulary={ ...skeleton.vocabulary, modalities:Object.fromEntries(Object.entries(MODALITIES).filter(([key])=>modalities.has(key))), learning_uses:LEARNING_USES.filter(key=>uses.has(key)).map(key=>({key,label:useLabel(key)})) };
  if (!same(atlas.vocabulary,vocabulary) || snapshotProblems(atlas).length) throw Error('invalid public contract');
  return atlas;
}

export async function readPublicDatasets(fetchPublic,{timeoutMs=15000}={}) {
  if (!fetchPublic) throw new HttpError(503,'atlas_unavailable');
  const controller=new AbortController();let reader,timer;
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('deadline'));},timeoutMs);});
  const read=async()=>{
    const response=await fetchPublic(DATASETS_PATH,{signal:controller.signal,redirect:'manual',headers:{accept:'application/json','cache-control':'no-cache'}});
    controller.signal.throwIfAborted();
    if (response.status!==200 || !response.headers.get('content-type')?.toLowerCase().includes('application/json') || !response.body) throw Error('invalid source');
    const length=response.headers.get('content-length');if(length && (!/^\d+$/.test(length)||Number(length)>MAX_DATASETS_BYTES)) throw Error('oversized source');
    reader=response.body.getReader();const chunks=[];let bytes=0;
    while(true){const {done,value}=await reader.read();controller.signal.throwIfAborted();if(done)break;bytes+=value.byteLength;if(bytes>MAX_DATASETS_BYTES)throw Error('oversized source');chunks.push(value);}
    const body=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
    return publicDatasetsSnapshot(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body)));
  };
  try { return await Promise.race([read(),deadline]); }
  catch {controller.abort();reader?.cancel().catch(()=>{});throw new HttpError(503,'atlas_unavailable');}
  finally {clearTimeout(timer);try{reader?.releaseLock();}catch{}}
}
