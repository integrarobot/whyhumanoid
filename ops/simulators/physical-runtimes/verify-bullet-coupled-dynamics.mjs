// Independent ABA regression, including the free base, at a nontrivial pose.
// WH_BULLET_BUILD=/path/to/build node --test ops/simulators/physical-runtimes/verify-bullet-coupled-dynamics.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createG1World} from '../../../simulators/assets/physical-g1.js';
import {physicalManifestFromMujoco} from '../../../simulators/assets/physical-engines/bullet-mujoco.js';
import {createBulletWorld} from '../../../simulators/assets/physical-engines/bullet-runtime.js';
import {loadTaskBullet} from '../../../simulators/assets/physical-engines/bullet-loader.js';
import {add,cross,qrotate,qinv,rpy,compilePhysicalModel} from '../../../simulators/assets/physical-engines/bullet-math.js';

const root=new URL('../../../',import.meta.url);
const build=process.env.WH_BULLET_BUILD?pathToFileURL(`${process.env.WH_BULLET_BUILD}/`):new URL('simulators/assets/vendor/ammo/',root);
const require=createRequire(import.meta.url);
const A=process.env.WH_BULLET_BUILD?await require(fileURLToPath(new URL('ammo.wasm.js',build)))({wasmBinary:readFileSync(new URL('ammo.wasm.wasm',build))}):await loadTaskBullet();
const fetchAsset=async url=>{const u=new URL(url,'https://local.invalid');return new Response(readFileSync(u.protocol==='file:'?u:new URL(u.pathname.slice(1),root)));};

// Pivoted elimination intentionally does not reuse the production controller's
// Cholesky solver. The reference is M(q) a = tau - bias(q,v) from MuJoCo.
function solve(matrix,rhs,n){
  const rows=Array.from({length:n},(_,i)=>[...matrix.slice(i*n,(i+1)*n),rhs[i]]);
  for(let k=0;k<n;k++){
    let pivot=k;for(let i=k+1;i<n;i++)if(Math.abs(rows[i][k])>Math.abs(rows[pivot][k]))pivot=i;
    [rows[k],rows[pivot]]=[rows[pivot],rows[k]];
    assert.ok(Math.abs(rows[k][k])>1e-14,'Reference mass matrix is nonsingular.');
    for(let i=k+1;i<n;i++){const f=rows[i][k]/rows[k][k];for(let j=k;j<=n;j++)rows[i][j]-=f*rows[k][j];}
  }
  const result=new Float64Array(n);
  for(let i=n-1;i>=0;i--){let value=rows[i][n];for(let j=i+1;j<n;j++)value-=rows[i][j]*result[j];result[i]=value/rows[i][i];}
  return result;
}

const source=await createG1World({mode:'pickup',fetchAsset});
try{
  const {engine:E,model:m,data:d}=source;
  const jointId=name=>E.mj_name2id(m,E.mjtObj.mjOBJ_JOINT.value,name);
  const pose=Float64Array.from(d.qpos),sourceArmature=Float64Array.from(m.dof_armature);
  const orientation=rpy([.23,-.17,.41]);
  pose.set([.1,-.2,3],0);pose.set([orientation[3],...orientation.slice(0,3)],3);
  for(const [i,j] of source.controller.joints.entries()){
    const [lo,hi]=j.limits;
    pose[j.position]=Math.max(lo+.01,Math.min(hi-.01,pose[j.position]+.05*Math.sin(i+1)));
  }
  m.opt.gravity.fill(0);
  m.opt.disableflags|=E.mjtDisableBit.mjDSBL_CONTACT.value|E.mjtDisableBit.mjDSBL_CONSTRAINT.value;
  m.dof_damping.fill(0);m.dof_frictionloss.fill(0);m.jnt_stiffness.fill(0);
  for(const armature of ['zero','source','heterogeneous'])for(const moving of [false,true]){
    await test(`${armature} rotor inertia: ${moving?'coupled Coriolis and torque':'coupled torque'} agrees for 29 joints and 6 free-base velocities`,()=>{
      m.dof_armature.fill(0);
      for(const [i,j] of source.controller.joints.entries())m.dof_armature[j.velocity]=armature==='source'?sourceArmature[j.velocity]:armature==='heterogeneous'?[0,.003,.01,.04,.12][i%5]:0;
      // Rebuild constants after changing test-only armatures, then restore q/v.
      E.mj_setConst(m,d);d.qpos.set(pose);d.qvel.fill(0);
      const linear=moving?[.11,-.23,.31]:[0,0,0],angular=moving?[.2,-.25,.3]:[0,0,0];
      d.qvel.set(linear,0);d.qvel.set(angular,3);
      const velocities={},commands={},tau=new Float64Array(m.nv);
      for(const [i,j] of source.controller.joints.entries()){
        velocities[j.name]=moving?.17*Math.sin(i+1):0;d.qvel[j.velocity]=velocities[j.name];
        const torque=.2*Math.sin(i+1)+.05*Math.cos(2*i+1);
        commands[j.name]={torque};tau[j.velocity]=torque;
      }
      E.mj_forward(m,d);
      const full=new E.DoubleBuffer(m.nv*m.nv);
      let expected;
      try{E.mj_fullM(m,d,full);expected=solve(Float64Array.from(full.GetView()),Float64Array.from(tau,(v,i)=>v-d.qfrc_bias[i]),m.nv);}finally{full.delete();}
      const manifest=physicalManifestFromMujoco(m,{data:d,rootBodyName:'pelvis',nameOf:(type,id)=>E.mj_id2name(m,E.mjtObj[{body:'mjOBJ_BODY',jnt:'mjOBJ_JOINT',geom:'mjOBJ_GEOM'}[type]].value,id)});
      for(const joint of manifest.joints)joint.dynamics={...joint.dynamics,damping:0,friction:0,stiffness:0};
      const compiled=compilePhysicalModel(manifest),rootGroup=compiled.linkFrames.get(manifest.rootLink).group,cluster=compiled.clusters.find(c=>c.name===rootGroup);
      const omega=qrotate(orientation,angular);
      const world=createBulletWorld(A,manifest,{
        formulation:'featherstone',gravity:[0,0,0],selfCollision:false,
        initialJointVelocities:velocities,initialBaseAngularVelocity:omega,
        initialBaseVelocity:add(linear,cross(omega,qrotate(orientation,cluster.comFrame.position))),
      });
      function measuredVelocity(){
        const frame=world.snapshot(),body=world.getBodyState('pelvis');
        return {base:[...world.getPointState('pelvis',[0,0,0]).velocity,...qrotate(qinv(frame.robot.baseQuaternion),body.angularVelocity)],joints:Object.fromEntries(frame.joints.map(j=>[j.name,j.velocity]))};
      }
      try{
        const before=measuredVelocity();
        for(let i=0;i<6;i++)assert.ok(Math.abs(before.base[i]-d.qvel[i])<1e-10,'Initial free-base velocity uses link origin and body angular coordinates.');
        const dt=1e-6;world.step(dt,commands);const after=measuredVelocity(),rows=[];
        for(let i=0;i<6;i++)rows.push({name:`base_${i}`,expected:expected[i],actual:(after.base[i]-before.base[i])/dt});
        for(const joint of manifest.joints.filter(j=>j.type!=='fixed')){
          const dof=m.jnt_dofadr[jointId(joint.name)];
          rows.push({name:joint.name,expected:expected[dof],actual:(after.joints[joint.name]-before.joints[joint.name])/dt});
        }
        const largest=rows.map(r=>({...r,error:Math.abs(r.actual-r.expected)})).sort((a,b)=>b.error-a.error)[0];
        assert.ok(largest.error<3e-6,`Full coupled acceleration mismatch: ${JSON.stringify(largest)}`);
        assert.equal(world.snapshot().contacts.length,0,'This is a free-space dynamics regression; contacts are covered separately.');
        console.log(JSON.stringify({armature,moving,maximumAccelerationError:largest.error,largest}));
      }finally{world.dispose();}
    });
  }
}finally{source.dispose();}
