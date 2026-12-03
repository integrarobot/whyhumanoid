import { HttpError } from '../http.js';
import { SOFTWARE_PATH, softwareProfiles } from './software-profiles.js';
export { SOFTWARE_PATH, SOFTWARE_API_PATH } from './software-profiles.js';
export const MAX_SOFTWARE_BYTES = 1024 * 1024;
export async function readPublicSoftware(fetchPublic, { profile, timeoutMs = 15000 } = {}) {
  if(!fetchPublic) throw new HttpError(503,'atlas_unavailable');
  const controller = new AbortController();
  let reader, timer;
  const deadline = new Promise((_,reject)=> { timer=setTimeout(()=>{controller.abort();reject(new Error('deadline'));},timeoutMs); });
  const read = async()=> {
    const r=await fetchPublic(SOFTWARE_PATH,{signal:controller.signal,redirect:'manual',headers:{accept:'application/json','cache-control':'no-cache'}});
    controller.signal.throwIfAborted();
    if(r.status!==200 || !r.headers.get('content-type')?.toLowerCase().includes('application/json') || !r.body) throw new Error('invalid source');
    const length=r.headers.get('content-length');
    if(length && (!/^\d+$/.test(length) || Number(length)>MAX_SOFTWARE_BYTES)) throw new Error('oversized source');
    reader=r.body.getReader(); const chunks=[];let bytes=0;
    while(true){const {done,value}=await reader.read();controller.signal.throwIfAborted();if(done)break;bytes+=value.byteLength;if(bytes>MAX_SOFTWARE_BYTES)throw new Error('oversized source');chunks.push(value);}
    const body=new Uint8Array(bytes);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.byteLength;}
    return softwareProfiles(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body)),profile);
  };
  try{return await Promise.race([read(),deadline]);}
  catch{controller.abort();reader?.cancel().catch(()=>{});throw new HttpError(503,'atlas_unavailable');}
  finally{clearTimeout(timer);try{reader?.releaseLock();}catch{}}
}
