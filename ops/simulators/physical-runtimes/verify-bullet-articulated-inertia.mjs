import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createG1World} from '../../../simulators/assets/physical-g1.js';
import {physicalManifestFromMujoco} from '../../../simulators/assets/physical-engines/bullet-mujoco.js';
import {createBulletWorld} from '../../../simulators/assets/physical-engines/bullet-runtime.js';
import {solveSPD} from '../../../simulators/assets/physical-stable-pd.js';
import {loadTaskBullet} from '../../../simulators/assets/physical-engines/bullet-loader.js';
const root=new URL('../../../',import.meta.url),require=createRequire(import.meta.url),dir=process.env.WH_BULLET_BUILD?new URL(`file://${process.env.WH_BULLET_BUILD}/`):new URL('simulators/assets/vendor/ammo/',root);
const A=process.env.WH_BULLET_BUILD?await require(fileURLToPath(new URL('ammo.wasm.js',dir)))({wasmBinary:readFileSync(new URL('ammo.wasm.wasm',dir))}):await loadTaskBullet();
const fetchAsset=async url=>{const u=new URL(url,'https://local.invalid');return new Response(readFileSync(u.protocol==='file:'?u:new URL(u.pathname.slice(1),root)));};
const source=await createG1World({mode:'pickup',fetchAsset});
try{
 const {engine:E,model:m,data:d}=source,initial=Float64Array.from(d.qpos),id=(type,name)=>E.mj_name2id(m,E.mjtObj[type].value,name);
 // Recompute constants, then restore the actual task pose; mj_setConst uses data as scratch.
 E.mj_setConst(m,d);d.qpos.set(initial);d.qvel.fill(0);m.opt.gravity.fill(0);m.opt.disableflags|=E.mjtDisableBit.mjDSBL_CONTACT.value|E.mjtDisableBit.mjDSBL_CONSTRAINT.value;E.mj_forward(m,d);
 const manifest=physicalManifestFromMujoco(m,{data:d,rootBodyName:'pelvis',nameOf:(type,i)=>E.mj_id2name(m,E.mjtObj[{body:'mjOBJ_BODY',jnt:'mjOBJ_JOINT',geom:'mjOBJ_GEOM'}[type]].value,i)});
 for(const j of manifest.joints)j.dynamics={...j.dynamics,damping:0,friction:0};
 const full=new E.DoubleBuffer(m.nv*m.nv);E.mj_fullM(m,d,full);const M=Float64Array.from(full.GetView());full.delete();
 const solve=rhs=>solveSPD(M,rhs,m.nv),compare=(actual,expected)=>{let error=0;for(const j of manifest.joints.filter(j=>j.type!=='fixed')){const dof=m.jnt_dofadr[id('mjOBJ_JOINT',j.name)],value=actual[j.name];assert.ok(Number.isFinite(value),`${j.name} finite native response`);error=Math.max(error,Math.abs(value-expected[dof]));}assert.ok(error<1e-6,`native inverse inertia differs by ${error}`);return error;};
 for(const name of ['waist_yaw_joint','right_ankle_roll_joint','left_shoulder_yaw_joint','right_wrist_roll_joint'])await test(`Source armature: 1 Nm at ${name} follows full articulated inertia`,()=>{
  const rhs=new Float64Array(m.nv);rhs[m.jnt_dofadr[id('mjOBJ_JOINT',name)]]=1;const expected=solve(rhs),runs=[];
  for(const torque of [0,1]){const w=createBulletWorld(A,manifest,{formulation:'featherstone',gravity:[0,0,0],selfCollision:false,basePose:{...manifest.initialBasePose,position:[0,0,3]}});try{runs.push(w.step(.0002,{[name]:{torque}}));}finally{w.dispose();}}
  compare(Object.fromEntries(runs[1].joints.map((j,i)=>[j.name,(j.velocity-runs[0].joints[i].velocity)/.0002])),expected);
 });
 for(const name of ['right_ankle_roll_link','left_wrist_yaw_link'])for(const axis of [[0,0,1],[1,0,0]])await test(`Source armature also enters native contact impulse: ${name} ${axis}`,()=>{
  const w=createBulletWorld(A,manifest,{formulation:'featherstone',gravity:[0,0,0],selfCollision:false}),body=id('mjOBJ_BODY',name),position=w.getPointState(name,[.035,.01,-.02]).position,jp=new E.DoubleBuffer(3*m.nv),jr=new E.DoubleBuffer(3*m.nv);
  try{E.mj_jac(m,d,jp,jr,position,body);const jac=jp.GetView(),rhs=Float64Array.from({length:m.nv},(_,k)=>axis.reduce((s,n,a)=>s+n*jac[a*m.nv+k],0));compare(w.unitPointImpulseResponse(name,position,axis),solve(rhs));}
  finally{jp.delete();jr.delete();w.dispose();}
 });
}finally{source.dispose();}
