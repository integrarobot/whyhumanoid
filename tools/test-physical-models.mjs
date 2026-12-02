import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {physicalMJCF,rotatedInertia} from '../simulators/assets/physical-model-mjcf.js';
import {createMujocoPhysicalWorld} from '../simulators/assets/physical-engines/mujoco.js';
const root=new URL('../',import.meta.url),read=(p)=>readFileSync(new URL(p,root));
const manifest=(id)=>JSON.parse(read(`simulators/assets/physical-models/${id}/manifest.json`));
const asset=async(url)=>new Response(read(url.slice(1)));
test('source tensors are rotated into the link frame without dropping products of inertia',()=>{
  const i={origin:{rpy:[0,0,Math.PI/2]},inertia:{ixx:2,iyy:3,izz:4,ixy:.2,ixz:.3,iyz:.4}};
  const r=rotatedInertia(i),expected=[3,2,4,-.2,-.4,.3];r.forEach((v,n)=>assert.ok(Math.abs(v-expected[n])<1e-10));
});
test('missing source inertias and effort bounds prevent a fabricated articulated model',()=>{
  const m=manifest('unitree_h2'),missing=structuredClone(m);missing.links[0].inertial=null;assert.throws(()=>physicalMJCF(missing),/No source inertia/);
  const effort=structuredClone(m);effort.joints.find(j=>j.type!=='fixed').limit.effort=null;assert.throws(()=>physicalMJCF(effort),/physical actuation limits/);
});
test('source masses survive compilation in isolated runtimes, including fixed visual frames and mimic constraints',()=>{
  for(const id of ['unitree_h2','unitree_r1','limx_luna','bxi_elf2','unitree_h1_2']){
    // The browser terminates the previous worker on every model change. Match that
    // lifecycle: large source models must not share one growing WASM heap.
    const result=spawnSync(process.execPath,['--no-warnings',fileURLToPath(new URL('./simulators/check-source-model.mjs',import.meta.url)),id],{encoding:'utf8',timeout:180000,maxBuffer:1024*1024});
    assert.equal(result.status,0,`${id}: ${result.stderr}\n${result.stdout}`);
    const compiled=JSON.parse(result.stdout.trim().split('\n').at(-1)),m=manifest(id);
    const sourceMass=m.links.reduce((s,l)=>s+(l.inertial?.mass??0),0);
    assert.ok(Math.abs(compiled.massKg-sourceMass)<1e-7,`${id}: no density-derived robot mass`);
    assert.equal(compiled.motors,m.joints.filter(j=>j.type!=='fixed'&&!j.mimic&&j.limit.effort>0).length,`${id}: passive mimic joints have no independent motor`);
    assert.equal(compiled.equalities,m.joints.filter(j=>j.mimic).length,`${id}: source mimic coupling is physical equality`);
    assert.equal(compiled.freeRoot,true);assert.equal(compiled.mocap,0);
  }
});
test('free-base H2 responds to gravity; source effort bounds limit applied joint torque',async()=>{
  const m=manifest('unitree_h2'),world=await createMujocoPhysicalWorld({manifest:m,settings:{task:'transport',mass:2},fetchAsset:asset});
  try{const initial=world.snapshot(),targets=Object.fromEntries(m.joints.filter(j=>j.type!=='fixed').map(j=>[j.name,999]));let frame;
    for(let i=0;i<100;i++)frame=world.step({targets});
    for(const j of frame.joints){const source=m.joints.find(s=>s.name===j.name);assert.ok(Math.abs(j.torque)<=source.limit.effort+1e-7);}
    assert.ok(Math.abs(frame.robot.basePosition[2]-initial.robot.basePosition[2])>.001,'The base is integrated, not prescribed.');
    assert.ok(world.model.nv>world.model.nu,'Free root and object have no hidden position actuators.');assert.equal(world.model.nmocap,0);
  }finally{world.dispose();}
});
