import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {createG1World} from '../../../simulators/assets/physical-g1.js';
import {physicalManifestFromMujoco} from '../../../simulators/assets/physical-engines/bullet-mujoco.js';
import {applyCertifiedHullProfile} from '../../../simulators/assets/physical-engines/bullet-hull-profile.js';
import {loadTaskBullet} from '../../../simulators/assets/physical-engines/bullet-loader.js';
const root=new URL('../../../',import.meta.url),file=p=>readFileSync(new URL(p,root)),fetchAsset=async url=>{const u=new URL(url,'https://local.invalid');return new Response(readFileSync(u.protocol==='file:'?u:new URL(u.pathname.slice(1),root)));};
const A=await loadTaskBullet(),world=await createG1World({mode:'pickup',fetchAsset});
try{
 const {engine:E,model:m,data:d}=world,manifest=physicalManifestFromMujoco(m,{data:d,rootBodyName:'pelvis',source:world.metadata.source,nameOf:(type,id)=>E.mj_id2name(m,E.mjtObj[{body:'mjOBJ_BODY',jnt:'mjOBJ_JOINT',geom:'mjOBJ_GEOM'}[type]].value,id)});
 const rawBefore=manifest.links.flatMap(l=>l.collisions??[]).filter(g=>g.geometry.type==='mesh').map(g=>g.geometry.vertices);
 const report=await applyCertifiedHullProfile(manifest,new Uint8Array(file('simulators/assets/physical-controllers/g1-bullet-hulls.json')));
 await test('All 46 active source meshes match reviewed raw-byte hashes and all-point convex certificates',()=>{assert.equal(report.meshes,46);assert.equal(report.gaps.length,0);assert.equal(report.rawVertices,103865);assert.equal(report.supportVertices,29220);assert.deepEqual(manifest.links.flatMap(l=>l.collisions??[]).filter(g=>g.geometry.type==='mesh').map(g=>g.geometry.vertices),rawBefore);});
 const unique=new Map(manifest.links.flatMap(l=>l.collisions??[]).map(g=>g.geometry).filter(g=>g.supportHull).map(g=>[g.compiledMeshId,g]));
 await test('Native graph hill-climb preserves raw support in 134 ordered directions for every active mesh',()=>{
  const directions=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];for(let i=0;i<128;i++){const z=1-2*(i+.5)/128,r=Math.sqrt(1-z*z),phi=i*2.399963229728653;directions.push([r*Math.cos(phi),r*Math.sin(phi),z]);}
  let maximumError=0,totalVisited=0,totalBrutePoints=0;
  for(const geometry of unique.values()){
   const graph=geometry.supportHull,shape=new A.btTaskGraphHull(),point=new A.btVector3(0,0,0),direction=new A.btVector3(0,0,0);
   try{for(const index of graph.vertexIndices){point.setValue(...geometry.vertices.slice(index*3,index*3+3));shape.addPoint(point,false);}assert.ok(shape.setGraph(graph.offsets,graph.offsets.length,graph.neighbors,graph.neighbors.length));
    for(const dir of directions){direction.setValue(...dir);const value=shape.support(direction),actual=value.x()*dir[0]+value.y()*dir[1]+value.z()*dir[2];let expected=-Infinity;for(let i=0;i<geometry.vertices.length;i+=3)expected=Math.max(expected,geometry.vertices[i]*dir[0]+geometry.vertices[i+1]*dir[1]+geometry.vertices[i+2]*dir[2]);maximumError=Math.max(maximumError,Math.abs(actual-expected));totalVisited+=shape.supportVisits();totalBrutePoints+=geometry.vertices.length/3;assert.ok(Math.abs(actual-expected)<1e-12,`mesh ${geometry.compiledMeshId} support changed: ${actual-expected}`);}
   }finally{A.destroy(direction);A.destroy(point);A.destroy(shape);}
  }
  console.log(JSON.stringify({maximumSupportErrorM:maximumError,totalVisited,totalBrutePoints,scope:'Native support returns unchanged original points; no coordinate quantization'}));
 });
 await test('Sub-grid protrusions remain physical extremes and malformed graph input is rejected',()=>{
  const points=[...[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>[x,y,z]))),[1+1e-7,0,0]],shape=new A.btTaskGraphHull(),v=new A.btVector3(0,0,0),direction=new A.btVector3(1,0,0),offsets=[0],neighbors=[];
  try{for(const p of points){v.setValue(...p);shape.addPoint(v,false);}for(let i=0;i<points.length;i++){for(let j=0;j<points.length;j++)if(j!==i)neighbors.push(j);offsets.push(neighbors.length);}assert.ok(!shape.setGraph([0,99],2,[0],1));assert.ok(shape.setGraph(offsets,offsets.length,neighbors,neighbors.length));assert.equal(shape.support(direction).x(),1+1e-7);}
  finally{A.destroy(direction);A.destroy(v);A.destroy(shape);}
 });
}finally{world.dispose();}
