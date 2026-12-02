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
