// Source-bounded implicit joint PD. The full source mass matrix is read, never modified.
// Kinematic references may come from a separate planner. Only the live data.ctrl is written.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function solveSPD(matrix,rhs,n,lower=new Float64Array(n*n),result=new Float64Array(n)){
  lower.fill(0);
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
    let value=matrix[i*n+j];for(let k=0;k<j;k++)value-=lower[i*n+k]*lower[j*n+k];
    if(i===j){if(!(value>0)&&value>-1e-12)value=1e-12;if(!(value>0)||!Number.isFinite(value))throw Error('The physical controller mass matrix is not positive definite.');lower[i*n+j]=Math.sqrt(value);}
    else lower[i*n+j]=value/lower[j*n+j];
  }
  for(let i=0;i<n;i++){let value=rhs[i];for(let j=0;j<i;j++)value-=lower[i*n+j]*result[j];result[i]=value/lower[i*n+i];}
  for(let i=n-1;i>=0;i--){let value=result[i];for(let j=i+1;j<n;j++)value-=lower[j*n+i]*result[j];result[i]=value/lower[i*n+i];}
  return result;
}

export function bindSourceMotors(engine,model,data){
  return Array.from({length:model.nu},(_,a)=>{
    const joint=model.actuator_trnid[a*2];if(joint<0)throw Error('The source controller requires a joint torque actuator.');
    const gear=model.actuator_gear[a*6];if(gear!==1)throw Error('A non-unit actuator transmission requires an explicit controller mapping.');
    const limited=!!model.jnt_limited[joint];const force=model.actuator_ctrllimited[a]?Array.from(model.actuator_ctrlrange.subarray(2*a,2*a+2)):null;
    if(!force?.every(Number.isFinite)||!(force[0]<0&&force[1]>0))throw Error('A source motor torque bound is required.');
    return{name:engine.mj_id2name(model,engine.mjtObj.mjOBJ_JOINT.value,joint),joint,actuator:a,position:model.jnt_qposadr[joint],velocity:model.jnt_dofadr[joint],limits:limited?Array.from(model.jnt_range.subarray(2*joint,2*joint+2)):[-Infinity,Infinity],force,initial:data.qpos[model.jnt_qposadr[joint]]};
  });
}

/** M+dt*Kd formulation matching the independently tested native implementation.
 * feedforward is a generalized joint effort vector or a map by joint name. It
 * can contain inverse-static support compensation; it is never applied to the root.
 */
export function createStablePD({engine,model,data,joints=bindSourceMotors(engine,model,data),kp=500,kd=30,gravityBias=true}={}){
  const n=model.nv,buffer=new engine.DoubleBuffer(n*n),A=new Float64Array(n*n),P=new Float64Array(n),D=new Float64Array(n),G=new Float64Array(n),p=new Float64Array(n),v=new Float64Array(n),rhs=new Float64Array(n),L=new Float64Array(n*n),acceleration=new Float64Array(n);
  let disposed=false;
  const gain=(value,name)=>typeof value==='number'?value:value[name]??0;
  return{joints,
    update({targets={},positionGain=kp,velocityGain=kd,feedforward=null}={}){
      if(disposed)throw Error('The physical controller was disposed.');const dt=model.opt.timestep;
      P.fill(0);D.fill(0);G.fill(0);p.fill(0);v.fill(0);
      for(const j of joints){
        const k=Number(gain(positionGain,j.name)),d=Number(gain(velocityGain,j.name));if(!Number.isFinite(k)||k<0||!Number.isFinite(d)||d<0)throw Error('Invalid physical controller gain.');
        const target=clamp(Number(targets[j.name]??j.initial),...j.limits);if(!Number.isFinite(target))throw Error('Invalid physical joint reference.');
        let error=target-data.qpos[j.position];if(!Number.isFinite(j.limits[0]))error=Math.atan2(Math.sin(error),Math.cos(error));
        P[j.velocity]=k;D[j.velocity]=d;p[j.velocity]=k*(error-dt*data.qvel[j.velocity]);v[j.velocity]=-d*data.qvel[j.velocity];
        G[j.velocity]=feedforward?Number(feedforward[j.name]??feedforward[j.velocity]??0):(gravityBias?data.qfrc_bias[j.velocity]:0);
      }
      engine.mj_fullM(model,data,buffer);A.set(buffer.GetView());
      for(let i=0;i<n;i++){A[i*n+i]+=D[i]*dt;rhs[i]=-data.qfrc_bias[i]+p[i]+v[i]+G[i]+data.qfrc_constraint[i];}
      solveSPD(A,rhs,n,L,acceleration);
      let maximum=0;
      for(const j of joints){const torque=p[j.velocity]+v[j.velocity]-D[j.velocity]*acceleration[j.velocity]*dt+G[j.velocity];if(!Number.isFinite(torque))throw Error('The physical controller generated a non-finite motor effort.');data.ctrl[j.actuator]=clamp(torque,...j.force);maximum=Math.max(maximum,Math.abs(data.ctrl[j.actuator]));}
      return{mode:'source-mass-matrix-stable-PD',maximumTorqueNm:maximum};
    },
    dispose(){if(disposed)return;disposed=true;buffer.delete();},
  };
}
