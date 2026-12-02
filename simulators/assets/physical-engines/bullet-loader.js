export const BULLET_BUILD = Object.freeze({id:'bullet-ammo',name:'Bullet / Ammo WebAssembly',version:'ammo-c8779e60159d',commit:'c8779e60159d428f11ff1eb553dc9b6b6e2d317a',runtime:'Fresh WebAssembly computation in browser',licence:'zlib',formulation:'Rigid bodies with maximal-coordinate joint constraints'});
let pending;
export function loadBullet() {
  return pending ??= (async()=>{
    const base=new URL('../vendor/ammo/',import.meta.url);
    if(typeof document==='undefined'&&typeof globalThis.importScripts==='function'&&typeof globalThis.Ammo!=='function')globalThis.importScripts(new URL('ammo.wasm.js',base).href);
    if(typeof document==='undefined'&&typeof globalThis.Ammo!=='function')throw new Error('Pass an instantiated Ammo module outside a browser or classic worker.');
    if(typeof globalThis.Ammo!=='function')await new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src=new URL('ammo.wasm.js',base).href;script.async=true;script.onload=resolve;script.onerror=()=>reject(new Error('Could not load the local Bullet runtime.'));document.head.append(script);
    });
    if(typeof globalThis.Ammo!=='function')throw new Error('Bullet factory was not initialized.');
    const module=await globalThis.Ammo({locateFile:(name)=>new URL(name,base).href});
    if(!module.btRigidBody||!module.btHingeConstraint)throw new Error('The Bullet build lacks articulated-body constraints.');
    return module;
  })().catch((error)=>{pending=null;throw error;});
}

export const TASK_BULLET_FILES=Object.freeze(Object.fromEntries(['ammo.wasm.js','ammo.wasm.wasm','provenance.json'].map(name=>[name,new URL(`../vendor/ammo/task/${name}`,import.meta.url).href])));
let taskPending,taskFactory;
/** The task build preserves source rotor armature in native articulated dynamics.
 * Node and the browser instantiate the same reviewed binary and provenance. */
export function loadTaskBullet(){
  return taskPending??=(async()=>{
    const node=typeof process!=='undefined'&&Boolean(process.versions?.node),digest=async bytes=>Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    let provenance,wasm;
    if(node){
      const [{readFile},{createRequire},{fileURLToPath}]=await Promise.all([import('node:fs/promises'),import('node:module'),import('node:url')]);
      provenance=JSON.parse(await readFile(new URL(TASK_BULLET_FILES['provenance.json']),'utf8'));wasm=new Uint8Array(await readFile(new URL(TASK_BULLET_FILES['ammo.wasm.wasm'])));
      for(const name of ['ammo.wasm.js','ammo.wasm.wasm']){const bytes=name.endsWith('.wasm')?wasm:new Uint8Array(await readFile(new URL(TASK_BULLET_FILES[name]))),expected=provenance.files.find(f=>f.path===name);if(!expected||bytes.byteLength!==expected.bytes||await digest(bytes)!==expected.sha256)throw new Error(`Bullet task build checksum mismatch: ${name}`);}
      taskFactory=createRequire(import.meta.url)(fileURLToPath(TASK_BULLET_FILES['ammo.wasm.js']));
    }else{
      const read=async name=>{const response=await fetch(TASK_BULLET_FILES[name]);if(!response.ok)throw new Error(`Could not load the reviewed Bullet task build: ${name}`);return response;};
      const [json,binary]=await Promise.all([read('provenance.json'),read('ammo.wasm.wasm')]);provenance=await json.json();wasm=new Uint8Array(await binary.arrayBuffer());
      const expected=provenance.files.find(f=>f.path==='ammo.wasm.wasm');if(!expected||wasm.byteLength!==expected.bytes||await digest(wasm)!==expected.sha256)throw new Error('Bullet task WebAssembly checksum mismatch.');
      if(!taskFactory){
        if(typeof globalThis.importScripts==='function')globalThis.importScripts(TASK_BULLET_FILES['ammo.wasm.js']);
        else if(typeof document!=='undefined')await new Promise((resolve,reject)=>{const script=document.createElement('script'),hash=provenance.files.find(f=>f.path==='ammo.wasm.js')?.sha256;if(!hash)return reject(new Error('Missing Bullet script provenance'));script.src=TASK_BULLET_FILES['ammo.wasm.js'];script.integrity=`sha256-${btoa(String.fromCharCode(...hash.match(/../g).map(h=>parseInt(h,16))))}`;script.onload=resolve;script.onerror=()=>reject(new Error('Could not load the reviewed Bullet task script'));document.head.append(script);});
        else throw new Error('The task build requires a classic worker, browser document or Node.');
        taskFactory=globalThis.WhTaskBullet;
      }
    }
    if(typeof taskFactory!=='function')throw new Error('Bullet task factory was not initialized.');
    const module=await taskFactory({wasmBinary:wasm,locateFile:name=>new URL(`../vendor/ammo/task/${name}`,import.meta.url).href});if(!module.btMultiBody?.prototype?.finalizeMultiDof||!module.btMultiBody?.prototype?.setJointArmature||!module.btTaskRaycaster||!module.btTaskGraphHull)throw new Error('Bullet task build lacks the reviewed articulated-body and armature bindings.');
    module.WH_BUILD=Object.freeze(provenance);return module;
  })().catch(error=>{taskPending=null;throw error;});
}

export async function loadCollisionVertices(model,{fetchFile=fetch}={}) {
  const vertices=new Map();
  const geoms=model.links.flatMap((l)=>(l.collisions??[]).map((c)=>c.geometry)).filter((g)=>g.type==='mesh'&&!g.vertices);
  await Promise.all(geoms.map(async(g)=>{
    const data=g.vertexData,key=data?.url??data?.path;
    if(!data||data.encoding!=='float32-le-xyz'||!key)throw new Error('Collision mesh has no reviewed vertex data.');
    if(vertices.has(key))return;
    const response=await fetchFile(data.url??new URL(data.path,model.browserBase).href);
    if(!response.ok)throw new Error(`Could not load collision vertices: ${key}`);
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength!==data.count*12)throw new Error(`Collision vertex count mismatch: ${key}`);
    if(data.sha256&&globalThis.crypto?.subtle){const digest=await crypto.subtle.digest('SHA-256',bytes);const actual=[...new Uint8Array(digest)].map((v)=>v.toString(16).padStart(2,'0')).join('');if(actual!==data.sha256)throw new Error(`Collision vertex checksum mismatch: ${key}`);}
    const view=new DataView(bytes),values=new Float32Array(data.count*3);
    for(let i=0;i<values.length;i++)values[i]=view.getFloat32(i*4,true);
    if(!values.every(Number.isFinite))throw new Error(`Invalid collision vertices: ${key}`);
    vertices.set(key,values);
  }));
  return vertices;
}

export function parseSTL(bytes) {
  const view=new DataView(bytes),count=bytes.byteLength>=84?view.getUint32(80,true):0;
  if(count>0&&84+count*50<=bytes.byteLength){
    const vertices=new Float32Array(count*9),faces=new Uint32Array(count*3);
    for(let i=0;i<count;i++)for(let v=0;v<3;v++)for(let axis=0;axis<3;axis++)vertices[i*9+v*3+axis]=view.getFloat32(84+i*50+12+v*12+axis*4,true);
    for(let i=0;i<faces.length;i++)faces[i]=i;
    return {vertices,faces};
  }
  const values=[];for(const m of new TextDecoder().decode(bytes).matchAll(/\bvertex\s+([-+.\deE]+)\s+([-+.\deE]+)\s+([-+.\deE]+)/g))values.push(Number(m[1]),Number(m[2]),Number(m[3]));
  if(!values.length||values.length%9||!values.every(Number.isFinite))throw new Error('Invalid source STL mesh');
  return {vertices:Float32Array.from(values),faces:Uint32Array.from({length:values.length/3},(_,i)=>i)};
}
export async function loadVisualMeshes(model,{fetchFile=fetch}={}) {
  const result=new Map(),pending=new Map();
  for(const item of model.links.flatMap((l)=>l.visuals?.length?l.visuals:l.collisions??[])){
    const g=item.geometry;if(g.type!=='mesh'||g.vertices)continue;const key=g.asset??g.filename;
    if(!key||pending.has(key))continue;
    const asset=model.assets?.find((a)=>a.path===key);
    if(!asset?.url)throw new Error(`Visual mesh is absent from the source asset manifest: ${key}`);
    pending.set(key,(async()=>{const r=await fetchFile(asset.url);if(!r.ok)throw new Error(`Could not load original visual mesh ${key}`);const bytes=await r.arrayBuffer();
      if(/\.stl$/i.test(key))result.set(key,parseSTL(bytes));else throw new Error(`Visual mesh format needs a reviewed parser: ${key}`);
    })());
  }
  await Promise.all(pending.values());return result;
}
