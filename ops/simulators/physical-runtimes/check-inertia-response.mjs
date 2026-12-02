import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';
import {createG1World} from '../../../simulators/assets/physical-g1.js';
import {physicalManifestFromMujoco} from '../../../simulators/assets/physical-engines/bullet-mujoco.js';
import {createBulletWorld} from '../../../simulators/assets/physical-engines/bullet-runtime.js';
import {solveSPD} from '../../../simulators/assets/physical-stable-pd.js';
import {fileURLToPath} from 'node:url';
const root=new URL('../../../',import.meta.url),require=createRequire(import.meta.url),ammoDir=process.env.WH_BULLET_BUILD?new URL(`file://${process.env.WH_BULLET_BUILD}/`):new URL('simulators/assets/vendor/ammo/',root),A=await require(fileURLToPath(new URL('ammo.wasm.js',ammoDir)))({wasmBinary:readFileSync(new URL('ammo.wasm.wasm',ammoDir))});
const fetchAsset=async(url)=>{const u=new URL(url,'https://local.invalid');return new Response(readFileSync(u.protocol==='file:'?u:new URL(u.pathname.slice(1),root)));};
const source=await createG1World({mode:'pickup',fetchAsset});
try{
 const {engine:E,model:m,data:d}=source;const initialQ=Float64Array.from(d.qpos);if(process.env.WH_BULLET_ARMATURE!=='source')m.dof_armature.fill(0);E.mj_setConst(m,d);d.qpos.set(initialQ);m.opt.gravity.fill(0);m.opt.disableflags|=E.mjtDisableBit.mjDSBL_CONTACT.value|E.mjtDisableBit.mjDSBL_CONSTRAINT.value;d.qvel.fill(0);E.mj_forward(m,d);
 const manifest=physicalManifestFromMujoco(m,{data:d,rootBodyName:'pelvis',nameOf:(type,id)=>E.mj_id2name(m,E.mjtObj[{body:'mjOBJ_BODY',jnt:'mjOBJ_JOINT',geom:'mjOBJ_GEOM'}[type]].value,id)});
 for(const j of manifest.joints)j.dynamics={...j.dynamics,damping:0,friction:0};
 const full=new E.DoubleBuffer(m.nv*m.nv);E.mj_fullM(m,d,full);const M=Float64Array.from(full.GetView());full.delete();
 const joint=process.argv[2]??'waist_yaw_joint',jid=E.mj_name2id(m,E.mjtObj.mjOBJ_JOINT.value,joint),rhs=new Float64Array(m.nv);rhs[m.jnt_dofadr[jid]]=1;const expected=new Float64Array(m.nv),L=new Float64Array(M.length);solveSPD(M,rhs,m.nv,L,expected);
 const runs=[];
 for(const torque of [0,1]){
  const w=createBulletWorld(A,manifest,{gravity:[0,0,0],selfCollision:false,formulation:process.env.WH_BULLET_FORMULATION,solver:process.env.WH_BULLET_SOLVER,solverIterations:Number(process.argv[3]??120),basePose:{...manifest.initialBasePose,position:[0,0,3]}});
  try{const s=w.step(.0002,{[joint]:{torque}});runs.push(s);}finally{w.dispose();}
 }
 const measured=runs[1].joints.map((j,i)=>{const jid=E.mj_name2id(m,E.mjtObj.mjOBJ_JOINT.value,j.name),acc=(j.velocity-runs[0].joints[i].velocity)/.0002;return{name:j.name,expected:expected[m.jnt_dofadr[jid]],actual:acc,ratio:acc/expected[m.jnt_dofadr[jid]]};});
 console.log(JSON.stringify({joint,iterations:process.argv[3]??120,selected:measured.find(j=>j.name===joint),largestErrors:measured.sort((a,b)=>Math.abs(b.actual-b.expected)-Math.abs(a.actual-a.expected)).slice(0,8)}));
}finally{source.dispose();}
