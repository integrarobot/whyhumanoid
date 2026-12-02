// Historical analytical-control experiment; not imported by the public task runtime.
import {solveSPD} from '../../../../simulators/assets/physical-stable-pd.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const id=(e,m,type,name)=>e.mj_name2id(m,e.mjtObj[type].value,name);
const DEFAULT_POINTS=[[-.05,.025,-.03],[-.05,-.025,-.03],[.12,.03,-.03],[.12,-.03,-.03]];

/** Analytical controller evaluated ONLY at measured Bullet state.
 * The caller synchronizes this scratch qpos/qvel and calls mj_forward, with
 * scratch contacts/constraints disabled. This helper never calls mj_step,
 * never reads MuJoCo constraint forces, and never mutates any integration state.
 * Only returned source-capped joint torques may be sent to the Bullet plant.
 */
export function createBulletModelControl({engine:e,model:m,data:d,jointNames,rootBodyName='pelvis',footBodies=['left_ankle_roll_link','right_ankle_roll_link'],footPoints=DEFAULT_POINTS}={}){
  const n=m.nv,root=id(e,m,'mjOBJ_BODY',rootBodyName),feet=footBodies.map(name=>({name,id:id(e,m,'mjOBJ_BODY',name)}));
  if(root<0||feet.some(f=>f.id<0)||m.nmocap)throw Error('The analytical controller requires the exact free source robot.');
  const bodyByName=new Map(Array.from({length:m.nbody},(_,b)=>[e.mj_id2name(m,e.mjtObj.mjOBJ_BODY.value,b),b]));
  const joints=jointNames.map(name=>{const j=id(e,m,'mjOBJ_JOINT',name),actuator=Array.from({length:m.nu},(_,a)=>a).find(a=>m.actuator_trnid[2*a]===j);if(j<0||actuator===undefined)throw Error(`Analytical source motor missing: ${name}`);return{name,joint:j,position:m.jnt_qposadr[j],velocity:m.jnt_dofadr[j],actuator,limits:m.jnt_limited[j]?Array.from(m.jnt_range.subarray(2*j,2*j+2)):[-Infinity,Infinity],force:Array.from(m.actuator_ctrlrange.subarray(2*actuator,2*actuator+2))};});
  const matrix=new e.DoubleBuffer(n*n),jp=new e.DoubleBuffer(3*n),jr=new e.DoubleBuffer(3*n),A=new Float64Array(n*n),M=new Float64Array(n*n),L=new Float64Array(n*n),rhs=new Float64Array(n),acceleration=new Float64Array(n),P=new Float64Array(n),D=new Float64Array(n),G=new Float64Array(n),p=new Float64Array(n),v=new Float64Array(n),gram=new Float64Array(36),gramL=new Float64Array(36),rootRhs=new Float64Array(6),dual=new Float64Array(6);
  let previousCOM=null,goal=null,heading=null,disposed=false,handDiagnostics=[];
  const gain=(value,name,fallback)=>typeof value==='number'?value:Number(value?.[name]??fallback);
  const worldPoint=(body,point)=>{const R=d.xmat.subarray(body*9,body*9+9),t=d.xpos.subarray(body*3,body*3+3);return point.map((_,k)=>t[k]+R[3*k]*point[0]+R[3*k+1]*point[1]+R[3*k+2]*point[2]);};
  function update({targets,timestep=m.opt.timestep,comGoalWorld=null,combinedCOMWorld=null,comVelocityWorld=null,footContact=[true,true],kp=null,kd=null,balance={kp:2,kd:.6,maximumOffsetRad:.3},feedforwardScale=1,centroidal=false,contactProjection=false,supportPoints=[]}={}){
    if(disposed)throw Error('The analytical Bullet controller was disposed.');if(!(timestep>0)||!targets)throw Error('Measured targets and a positive plant step are required.');
    const com=combinedCOMWorld??Array.from(d.subtree_com.subarray(root*3,root*3+3));if(!com.every(Number.isFinite))throw Error('Invalid measured Bullet centre of mass.');
    const center=feet.map(f=>worldPoint(f.id,[.035,0,-.03]));if(goal===null)goal=comGoalWorld?[...comGoalWorld]:center[0].map((x,i)=>(x+center[1][i])/2);if(comGoalWorld)goal=[...comGoalWorld];
    if(heading===null){const R=d.xmat.subarray(root*9,root*9+9);heading=Math.atan2(R[3],R[0]);}
    const cv=comVelocityWorld??(previousCOM?com.map((x,i)=>(x-previousCOM[i])/timestep):[0,0,0]);previousCOM=[...com];
    const cy=Math.cos(heading),sy=Math.sin(heading),local=x=>[cy*x[0]+sy*x[1],-sy*x[0]+cy*x[1]],error=local([com[0]-goal[0],com[1]-goal[1]]),speed=local(cv),offset=error.map((x,i)=>clamp(Number(balance.kp??2)*x+Number(balance.kd??.6)*speed[i],-Number(balance.maximumOffsetRad??.3),Number(balance.maximumOffsetRad??.3)));
    // Minimum-norm support balances source gravity/Coriolis and optional desired
    // centroidal acceleration at the measured state. This is inverse-dynamics
    // arithmetic, never an applied root force or a solved physical contact.
    e.mj_fullM(m,d,matrix);M.set(matrix.GetView());const desiredAcceleration=new Float64Array(n),desiredEffort=Float64Array.from(d.qfrc_bias);
    if(centroidal){const K=centroidal.kp??9,Damp=centroidal.kd??6,maximum=centroidal.maximumAcceleration??4;for(let i=0;i<2;i++)desiredAcceleration[i]=clamp(K*(goal[i]-com[i])-Damp*cv[i],-maximum,maximum);const R=d.xmat.subarray(root*9,root*9+9),roll=Math.atan2(R[7],R[8]),pitch=Math.atan2(-R[6],R[8]),angularK=centroidal.orientationKp??25,angularD=centroidal.orientationKd??10;desiredAcceleration[3]=clamp(-angularK*roll-angularD*d.qvel[3],-10,10);desiredAcceleration[4]=clamp(-angularK*pitch-angularD*d.qvel[4],-10,10);for(let r=0;r<n;r++)for(let c=0;c<n;c++)desiredEffort[r]+=M[r*n+c]*desiredAcceleration[c];}
    const rows=[];feet.forEach((f,i)=>{if(footContact[i]===false)return;for(const point of footPoints){e.mj_jac(m,d,jp,jr,worldPoint(f.id,point),f.id);const jac=jp.GetView();for(let axis=0;axis<3;axis++)rows.push(Float64Array.from(jac.subarray(axis*n,(axis+1)*n)));}});
    gram.fill(0);for(let a=0;a<6;a++)for(let b=0;b<6;b++)for(const row of rows)gram[a*6+b]+=row[a]*row[b];rootRhs.set(desiredEffort.subarray(0,6));let supportValid=rows.length>=9;
    if(supportValid){try{solveSPD(gram,rootRhs,6,gramL,dual);}catch{supportValid=false;dual.fill(0);}}else dual.fill(0);
    const support=new Float64Array(n),forces=[];for(const row of rows){let force=0;for(let k=0;k<6;k++)force+=row[k]*dual[k];forces.push(force);for(let k=0;k<n;k++)support[k]+=row[k]*force;}
    P.fill(0);D.fill(0);G.fill(0);p.fill(0);v.fill(0);
    const requested={};
    for(const [i,j]of joints.entries()){
      const leg=/hip|knee|ankle|waist/.test(j.name),Kp=gain(kp,j.name,leg?200:100),Kd=gain(kd,j.name,leg?15:5);if(!Number.isFinite(Kp)||Kp<0||!Number.isFinite(Kd)||Kd<0)throw Error('Invalid analytical motor gains.');
      let target=Array.isArray(targets)||ArrayBuffer.isView(targets)?targets[i]:targets[j.name];if(!Number.isFinite(target))throw Error(`Invalid measured hold target ${j.name}`);if(j.name.includes('ankle_pitch'))target+=offset[0];if(j.name.includes('ankle_roll'))target-=offset[1];target=clamp(target,...j.limits);requested[j.name]=target;
      P[j.velocity]=Kp;D[j.velocity]=Kd;G[j.velocity]=clamp(feedforwardScale,0,1)*(desiredEffort[j.velocity]-support[j.velocity]);p[j.velocity]=Kp*(target-d.qpos[j.position]-timestep*d.qvel[j.velocity]);v[j.velocity]=-Kd*d.qvel[j.velocity];
    }
    A.set(M);for(let k=0;k<n;k++){A[k*n+k]+=D[k]*timestep;rhs[k]=-d.qfrc_bias[k]+p[k]+v[k]+G[k]+clamp(feedforwardScale,0,1)*support[k];}
    // No MuJoCo qfrc_constraint or contact force is used. The inverse-static
    // support estimate enters ONLY this acceleration prediction, so a supported
    // static state predicts zero root acceleration. Bullet alone supplies the
    // actual plant constraints; this estimate is never applied as a body force.
    solveSPD(A,rhs,n,L,acceleration);
    let projectedConstraintRank=0,projectedConstraintAccelerationNorm=null;
    if(contactProjection&&supportPoints.length){
      const independent=[],basis=[];
      for(const contact of supportPoints){const b=bodyByName.get(contact.bodyName);if(b===undefined||!feet.some(f=>f.id===b)||!contact.positionWorld?.every(Number.isFinite))throw Error('Projection requires measured native foot contact points.');e.mj_jac(m,d,jp,jr,contact.positionWorld,b);const values=jp.GetView();for(let axis=0;axis<3;axis++){const row=Float64Array.from(values.subarray(axis*n,(axis+1)*n)),residual=Float64Array.from(row),original=Math.hypot(...row);for(const q of basis){let dot=0;for(let k=0;k<n;k++)dot+=residual[k]*q[k];for(let k=0;k<n;k++)residual[k]-=dot*q[k];}const length=Math.hypot(...residual);if(length<=1e-8*Math.max(1,original)||basis.length>=12)continue;const normalized=Float64Array.from(residual,x=>x/length);basis.push(normalized);independent.push(normalized);}}
      const r=independent.length,QJ=[];
      const factoredSolve=(b)=>{const x=new Float64Array(n);for(let i=0;i<n;i++){let v=b[i];for(let j=0;j<i;j++)v-=L[i*n+j]*x[j];x[i]=v/L[i*n+i];}for(let i=n-1;i>=0;i--){let v=x[i];for(let j=i+1;j<n;j++)v-=L[j*n+i]*x[j];x[i]=v/L[i*n+i];}return x;};
      for(const row of independent)QJ.push(factoredSolve(row));
      if(r){const C=new Float64Array(r*r),b=new Float64Array(r);for(let i=0;i<r;i++){for(let k=0;k<n;k++)b[i]+=independent[i][k]*acceleration[k];for(let j=0;j<r;j++){for(let k=0;k<n;k++)C[i*r+j]+=independent[i][k]*QJ[j][k];if(i===j)C[i*r+j]+=1e-8;}}const lambda=solveSPD(C,b,r);for(let k=0;k<n;k++)for(let j=0;j<r;j++)acceleration[k]-=QJ[j][k]*lambda[j];projectedConstraintRank=r;projectedConstraintAccelerationNorm=Math.hypot(...independent.map(row=>{let x=0;for(let k=0;k<n;k++)x+=row[k]*acceleration[k];return x;}));}
    }
    const torques=joints.map(j=>{const tau=p[j.velocity]+v[j.velocity]-timestep*D[j.velocity]*acceleration[j.velocity]+G[j.velocity];if(!Number.isFinite(tau))throw Error('Non-finite analytical motor effort.');return clamp(tau,...j.force);});
    const residual=Array.from({length:6},(_,k)=>desiredEffort[k]-support[k]),normal=forces.filter((_,i)=>i%3===2),minimumNormalN=normal.length?Math.min(...normal):null,maximumFrictionRatio=normal.length?Math.max(...normal.map((z,i)=>z>1e-8?Math.hypot(forces[3*i],forces[3*i+1])/z:Infinity)):null;
    return{torques,byName:Object.fromEntries(joints.map((j,i)=>[j.name,torques[i]])),targets:requested,diagnostics:{scope:'Analytical source mass/Jacobian evaluated at measured Bullet state; Bullet alone integrates.',supportValid,projectedConstraintRank,projectedConstraintAccelerationNorm,supportResidualNorm:Math.hypot(...residual),minimumPredictedNormalN:minimumNormalN,maximumPredictedFrictionRatio:Number.isFinite(maximumFrictionRatio)?maximumFrictionRatio:null,supportEstimateFeasible:minimumNormalN!==null&&minimumNormalN>=-.01&&maximumFrictionRatio<=(centroidal?.friction??.8),desiredRootAcceleration:Array.from(desiredAcceleration.subarray(0,6)),comWorld:[...com],comGoalWorld:[...goal],comVelocityWorld:[...cv],comErrorLocal:error,ankleOffsetRad:offset,capturePointLocal:error.map((x,i)=>x+speed[i]/Math.sqrt(9.81/Math.max(.2,com[2]))),maximumTorqueNm:Math.max(...torques.map(Math.abs)),mode:'measured-Bullet-state-inverse-statics-and-implicit-PD'}};
  }

  function solveHandTargets({baseTargets,goals,maxStepRad=.05,damping=.03}={}){
    if(disposed)throw Error('The analytical Bullet controller was disposed.');if(!baseTargets||!Array.isArray(goals)||!(maxStepRad>0)||!(damping>0))throw Error('Invalid analytical hand goal.');
    const result=Float64Array.from(joints,(j,i)=>Array.isArray(baseTargets)||ArrayBuffer.isView(baseTargets)?baseTargets[i]:baseTargets[j.name]);handDiagnostics=[];
    for(const hand of goals){
      const body=id(e,m,'mjOBJ_BODY',hand.bodyName);if(body<0||!hand.positionWorld?.every(Number.isFinite))throw Error('Missing source hand body or goal.');const side=hand.bodyName.startsWith('left')?'left':hand.bodyName.startsWith('right')?'right':null;if(!side)throw Error('A named left/right source arm is required.');const arm=joints.map((j,i)=>({...j,index:i})).filter(j=>j.name.startsWith(side+'_')&&/shoulder|elbow|wrist/.test(j.name));
      if(arm.length<3)throw Error('The source arm has insufficient actuated joints.');const point=worldPoint(body,hand.localPoint??[0,0,0]),error=hand.positionWorld.map((v,i)=>v-point[i]);e.mj_jac(m,d,jp,jr,point,body);const jac=jp.GetView(),normal=new Float64Array(9),lower=new Float64Array(9),solution=new Float64Array(3);for(let a=0;a<3;a++)for(let b=0;b<3;b++){normal[a*3+b]=a===b?damping*damping:0;for(const j of arm)normal[a*3+b]+=jac[a*n+j.velocity]*jac[b*n+j.velocity];}solveSPD(normal,error,3,lower,solution);
      let largest=0;const delta=arm.map(j=>{let v=0;for(let axis=0;axis<3;axis++)v+=jac[axis*n+j.velocity]*solution[axis];largest=Math.max(largest,Math.abs(v));return v;}),ratio=Math.min(1,maxStepRad/Math.max(largest,1e-12));for(let i=0;i<arm.length;i++){const j=arm[i];result[j.index]=clamp(d.qpos[j.position]+delta[i]*ratio,...j.limits);}handDiagnostics.push({body:hand.bodyName,currentPointWorld:point,goalWorld:[...hand.positionWorld],errorM:Math.hypot(...error),maximumStepRad:largest*ratio});
    }
    if(!result.every(Number.isFinite))throw Error('Non-finite analytical arm target.');return result;
  }
  return{joints,update,solveHandTargets,get handDiagnostics(){return handDiagnostics;},reset({comGoalWorld=null}={}){goal=comGoalWorld?[...comGoalWorld]:null;previousCOM=null;heading=null;},dispose(){if(disposed)return;disposed=true;matrix.delete();jp.delete();jr.delete();}};
}
