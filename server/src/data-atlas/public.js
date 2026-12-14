import { HttpError } from '../http.js';
import { snapshotProblems } from './atlas.js';
export const DATASETS_PATH='/data/datasets/atlas.json';
export const DATASETS_API_PATH='/v1/atlases/datasets';
export const MAX_DATASETS_BYTES=2*1024*1024;
const PUBLIC_KEYS=new Set(['title','subtitle','note','snapshot','vocabulary','counts','resources','quantities','data_supply']);
export async function readPublicDatasets(fetchPublic, { timeoutMs = 15000 } = {}) {
  if(!fetchPublic) throw new HttpError(503,'atlas_unavailable');
  const controller = new AbortController();
  let reader, timer;
  const deadline = new Promise((_,reject)=> { timer=setTimeout(()=>{controller.abort();reject(new Error('deadline'));},timeoutMs); });
  const read = async()=> {
    const r=await fetchPublic(DATASETS_PATH,{signal:controller.signal,redirect:'manual',headers:{accept:'application/json','cache-control':'no-cache'}});
    controller.signal.throwIfAborted();
    if(r.status!==200 || !r.headers.get('content-type')?.toLowerCase().includes('application/json') || !r.body) throw new Error('invalid source');
    const length=r.headers.get('content-length');
    if(length && (!/^\d+$/.test(length) || Number(length)>MAX_DATASETS_BYTES)) throw new Error('oversized source');
    reader=r.body.getReader(); const chunks=[];let bytes=0;
    while(true){const {done,value}=await reader.read();controller.signal.throwIfAborted();if(done)break;bytes+=value.byteLength;if(bytes>MAX_DATASETS_BYTES)throw new Error('oversized source');chunks.push(value);}
    const body=new Uint8Array(bytes);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.byteLength;}
    const atlas=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));
    if(!atlas || typeof atlas!=='object' || Array.isArray(atlas) || !Array.isArray(atlas.resources) || !Array.isArray(atlas.quantities) || Object.keys(atlas).some(k=>!PUBLIC_KEYS.has(k)) || snapshotProblems(atlas).length) throw new Error('invalid public atlas');
    return atlas;
  };
  try{return await Promise.race([read(),deadline]);}
  catch{controller.abort();reader?.cancel().catch(()=>{});throw new HttpError(503,'atlas_unavailable');}
  finally{clearTimeout(timer);try{reader?.releaseLock();}catch{}}
}
