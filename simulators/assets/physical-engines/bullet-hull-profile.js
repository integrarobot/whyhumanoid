const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
export const G1_HULL_PROFILE_SHA256='f7c5989eb79cdd50006e9e4e8ba9267f26a156010d2efe23825996c110132589';
/** Attach a certified support accelerator. Raw visual/collision vertices remain
 * untouched. Missing or mismatched profiles retain the complete original cloud. */
export async function applyCertifiedHullProfile(manifest,bytes,{expectedSha256=G1_HULL_PROFILE_SHA256}={}){
 const sha256=await digest(bytes);if(sha256!==expectedSha256)throw new Error('Unreviewed hull profile checksum');
 const profile=JSON.parse(new TextDecoder().decode(bytes));if(profile.schema!=='bullet-source-hulls-v1'||profile.source?.commit!==manifest.source?.commit)throw new Error('Hull profile source does not match the robot');
 const entries=new Map(profile.meshes.map(m=>[m.compiledMeshId,m])),verified=new Map(),gaps=[],pending=[];
 for(const geometry of manifest.links.flatMap(l=>(l.collisions??[]).map(c=>c.geometry)).filter(g=>g.type==='mesh')){
  const id=geometry.compiledMeshId,item=entries.get(id);if(!item){gaps.push({mesh:id,reason:'No certified support graph; all raw vertices retained'});continue;}
  if(!verified.has(id)){
   const raw=geometry.vertices,n=raw.length/3,cert=item.certificate,indices=item.vertexIndices,offsets=item.offsets,neighbors=item.neighbors;
   if(item.status!=='certified'||item.rawVertexCount!==n||!cert?.connected||!cert.reciprocal||cert.toleranceM>1e-12||cert.maximumOutsidePlaneM>cert.toleranceM||cert.supportMaximumErrorM>1e-12)throw new Error('Uncertified source hull');
   if(!Array.isArray(indices)||indices.length<4||!indices.every(i=>Number.isInteger(i)&&i>=0&&i<n)||new Set(indices).size!==indices.length||offsets.length!==indices.length+1||offsets[0]!==0||offsets.at(-1)!==neighbors.length||!offsets.every((v,i)=>Number.isInteger(v)&&v>=0&&v<=neighbors.length&&(i===0||v>offsets[i-1]))||!neighbors.every(i=>Number.isInteger(i)&&i>=0&&i<indices.length))throw new Error('Invalid source hull graph');
   const packed=new ArrayBuffer(raw.length*4),view=new DataView(packed);for(let i=0;i<raw.length;i++)view.setFloat32(i*4,raw[i],true);
   if(await digest(packed)!==item.rawFloat32Sha256)throw new Error(`Compiled source vertices changed for mesh ${id}`);
   verified.set(id,{vertexIndices:indices,offsets,neighbors,sourceRawSha256:item.rawFloat32Sha256});
  }
  pending.push([geometry,verified.get(id)]);
 }
 for(const [geometry,hull] of pending)geometry.supportHull=hull;
 return{schema:profile.schema,sha256,meshes:verified.size,rawVertices:[...verified.keys()].reduce((s,id)=>s+entries.get(id).rawVertexCount,0),supportVertices:[...verified.values()].reduce((s,v)=>s+v.vertexIndices.length,0),scope:'Original raw-vertex convex shape with a certified graph support search. Coordinates, margins, mass and inertia are unchanged. Equal-support vertex tie-breaking can differ.',gaps};
}
