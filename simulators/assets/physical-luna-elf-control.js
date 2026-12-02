import {createStablePD,solveSPD} from './physical-stable-pd.js';
import {createLunaElfTransportController} from './physical-luna-elf-control-walk.js';

export const LUNA_ELF_CONTROL_SPECS={limx_luna:{pickup:'./physical-luna-elf-control/luna-pickup.json',transport:'./physical-luna-elf-control/luna-transport.json'},bxi_elf2:{pickup:'./physical-luna-elf-control/elf2-pickup.json',transport:'./physical-luna-elf-control/elf2-transport.json'}};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/** Experimental authored controller; only source-capped data.ctrl is changed.
 * The world separately models an explicit ideal grip after measured hand contact.
 * Stored root poses are planner evidence only and are never imposed on the live state.
 */
export async function createLunaElfTaskController({engine,model,data,robotId,task='pickup',fetchAsset=fetch,manifest,settings={},referenceSpec=null}={}){
  const asset=LUNA_ELF_CONTROL_SPECS[robotId]?.[task];if(!asset)throw Error('No checked Luna/Elf2 task controller is available for this model and task.');
  const response=referenceSpec?null:await fetchAsset(new URL(asset,import.meta.url));if(response&&!response.ok)throw Error('The task reference could not be loaded.');const spec=referenceSpec??await response.json();
  if(manifest&&manifest.sourceVersion!==spec.source.revision)throw Error('The task reference requires its exact source robot revision.');
  if(task==='transport')return createLunaElfTransportController({engine,model,data,robotId,spec,settings,fetchAsset});
  const n=model.nv,rootName=manifest?.rootLink??'base_link',body=(name)=>{const id=engine.mj_name2id(model,engine.mjtObj.mjOBJ_BODY.value,name);if(id<0)throw Error(`Missing task body: ${name}`);return id;};
  const root=body(rootName),feet=spec.feet.map(body),pd=createStablePD({engine,model,data,gravityBias:false});
  const byName=new Map(pd.joints.map(j=>[j.name,j]));if(spec.jointNames.some(name=>!byName.has(name)))throw Error('The source actuator layout differs from the task reference.');
  const jpBuffer=new engine.DoubleBuffer(3*n),jrBuffer=new engine.DoubleBuffer(3*n),J=new Float64Array(12*n),gram=new Float64Array(36),rhs=new Float64Array(6),lower=new Float64Array(36),dual=new Float64Array(6),wrench=new Float64Array(12),G=new Float64Array(n),kp={},kd={};
  for(const j of pd.joints){const leg=/hip|knee|ankle|waist/.test(j.name);kp[j.name]=leg?spec.gains.legKp:spec.gains.armKp;kd[j.name]=leg?spec.gains.legKd:spec.gains.armKd;}
  let comGoal=Array.from(data.subtree_com.subarray(3*root,3*root+2)),lastCom=[...comGoal],start=data.time;
  function reference(t){const time=spec.timing;let u=t<time.stand?0:t<time.stand+time.reach?(t-time.stand)/time.reach:t<time.stand+time.reach+time.hold?1:1-(t-time.stand-time.reach-time.hold)/time.lift;u=clamp(u,0,1);const f=u*(spec.references.length-1),i=Math.min(Math.floor(f),spec.references.length-2),a=f-i;return spec.references[i].map((v,j)=>v*(1-a)+spec.references[i+1][j]*a);}
  return{spec,joints:pd.joints,duration:spec.timing.duration,
    resetReferenceClock(){start=data.time;comGoal=Array.from(data.subtree_com.subarray(3*root,3*root+2));lastCom=[...comGoal];},
    update(){
      const t=data.time-start,dt=model.opt.timestep,ref=reference(t),targets=Object.fromEntries(spec.jointNames.map((name,i)=>[name,ref[i]])),com=data.subtree_com.subarray(3*root,3*root+2),balance=comGoal.map((v,i)=>clamp(spec.balance.kp*(com[i]-v)+spec.balance.kd*(com[i]-lastCom[i])/dt,-spec.balance.maximumOffsetRad,spec.balance.maximumOffsetRad));
      if(spec.balance.trackFeet)for(let axis=0;axis<2;axis++){const goal=feet.reduce((sum,id)=>sum+data.xpos[id*3+axis],0)/feet.length+(spec.balance.supportOffsetXY?.[axis]??0);balance[axis]=clamp(spec.balance.kp*(com[axis]-goal)+spec.balance.kd*(com[axis]-lastCom[axis])/dt,-spec.balance.maximumOffsetRad,spec.balance.maximumOffsetRad);}
      lastCom[0]=com[0];lastCom[1]=com[1];
      for(const name of spec.jointNames){if(name.includes('ankle_pitch')||name.includes('_ankle_y_joint'))targets[name]+=balance[0];if(name.includes('ankle_roll')||name.includes('_ankle_x_joint'))targets[name]-=balance[1];if(spec.balance.hipStrategy&&name.includes('_hip_y_joint'))targets[name]-=balance[0];if(spec.balance.hipStrategy&&name.includes('_hip_x_joint'))targets[name]+=balance[1];}
      for(let f=0;f<feet.length;f++){engine.mj_jacBody(model,data,jpBuffer,jrBuffer,feet[f]);J.set(jpBuffer.GetView(),f*6*n);J.set(jrBuffer.GetView(),(f*6+3)*n);}
      // Minimum-norm support wrench solves the six unactuated gravity equations.
      // It is used only to compute motor feedforward; no wrench is applied to any body.
      gram.fill(0);for(let i=0;i<6;i++)for(let j=0;j<6;j++)for(let row=0;row<12;row++)gram[i*6+j]+=J[row*n+i]*J[row*n+j];rhs.set(data.qfrc_bias.subarray(0,6));solveSPD(gram,rhs,6,lower,dual);
      for(let row=0;row<12;row++){wrench[row]=0;for(let i=0;i<6;i++)wrench[row]+=J[row*n+i]*dual[i];}
      G.fill(0);for(const j of pd.joints){let support=0;for(let row=0;row<12;row++)support+=J[row*n+j.velocity]*wrench[row];G[j.velocity]=data.qfrc_bias[j.velocity]-support;}
      const control=pd.update({targets,positionGain:kp,velocityGain:kd,feedforward:G});
      return{...control,mode:'source-whole-body-reference-and-stable-PD',referenceTime:t,phase:t<spec.timing.stand?'Stand':t<spec.timing.stand+spec.timing.reach?'Reach to the floor':t<spec.timing.stand+spec.timing.reach+spec.timing.hold?'Contact and ideal grip':t<spec.timing.stand+spec.timing.reach+spec.timing.hold+spec.timing.lift?'Lift':'Hold',grip:spec.grip};
    },
    dispose(){pd.dispose();jpBuffer.delete();jrBuffer.delete();},
  };
}
