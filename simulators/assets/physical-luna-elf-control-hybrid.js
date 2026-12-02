import{createLunaElfTransportController}from'./physical-luna-elf-control-walk.js';
import{createLunaElfTaskController}from'./physical-luna-elf-control.js';

/** Walk, settle, then actuate a reach plan obtained from the measured WASM walking state.
 * Handoff changes controller references only. The actual qpos/qvel, free root, free
 * object, source inertia, contacts and motor bounds continue without any reset.
 */
export async function createLunaElfApproachPickupController({engine,model,data,robotId,manifest,fetchAsset=fetch,settings={}}){
  const prefix=robotId==='limx_luna'?'luna':robotId==='bxi_elf2'?'elf2':null;if(!prefix)throw Error('Unsupported approach robot.');
  const read=async(name)=>{const response=await fetchAsset(new URL(`./physical-luna-elf-control/${name}.json`,import.meta.url));if(!response.ok)throw Error('The measured approach reference could not load.');return response.json();};
  const spec=await read(prefix+'-approach-pickup'),walkSpec=await read(prefix+'-transport');
  Object.assign(walkSpec.policy,spec.approach.walkingPolicy??{});
  if(manifest.sourceVersion!==spec.source.revision)throw Error('The approach reference needs its exact robot source.');
  const walkSettings={...settings,speed:spec.approach.commandVelocity},walk=await createLunaElfTransportController({engine,model,data,robotId,spec:walkSpec,settings:walkSettings,fetchAsset}),posture=await createLunaElfTaskController({engine,model,data,robotId,manifest,task:'pickup',fetchAsset,settings,referenceSpec:spec});
  if(spec.approach.recoverySeconds>0){
    const ref=spec.approach.recoveryReference,recoverySpec={...spec,balance:spec.approach.recoveryBalance??spec.balance,references:[ref,spec.approach.recoveryTarget??ref],timing:spec.approach.recoveryTarget?{stand:0,reach:spec.approach.recoveryMoveSeconds??3,hold:999,lift:1}:{...spec.timing,stand:999}},recovery=await createLunaElfTaskController({engine,model,data,robotId,manifest,task:'pickup',fetchAsset,settings,referenceSpec:recoverySpec}),start=data.time,walkEnd=spec.approach.walkSeconds+spec.approach.settleSeconds,reachStart=walkEnd+spec.approach.recoverySeconds,blend=spec.approach.blendSeconds??.3;let recoveryActive=false,reachActive=false;
    const transfer=(from,to,t)=>{from.update();const prior=Float64Array.from(data.ctrl),result=to.update(),a=Math.max(0,Math.min(1,t/blend)),u=a*a*(3-2*a);for(const j of walk.joints)data.ctrl[j.actuator]=prior[j.actuator]*(1-u)+data.ctrl[j.actuator]*u;return result;};
    return{spec,policySource:walkSpec.policy,joints:walk.joints,duration:spec.timing.duration,
      update(){const t=data.time-start;if(t<walkEnd-1e-8){walkSettings.speed=t<spec.approach.walkSeconds?spec.approach.commandVelocity:0;return{...walk.update(),phase:t<spec.approach.walkSeconds?'Walk towards the floor object':'Settle before reaching',controllerPhase:'approach'};}
        walkSettings.speed=0;if(!recoveryActive){recovery.resetReferenceClock();recoveryActive=true;}if(t<reachStart-1e-8){const result=t<walkEnd+blend?transfer(walk,recovery,t-walkEnd):recovery.update();return{...result,phase:'Recover standing balance after walking',controllerPhase:'balance-recovery'};}
        if(!reachActive){posture.resetReferenceClock();reachActive=true;}const result=t<reachStart+blend?transfer(recovery,posture,t-reachStart):posture.update();return{...result,controllerPhase:'whole-body-reach-and-lift'};
      },dispose(){walk.dispose();recovery.dispose();posture.dispose();},
    };
  }
  const start=data.time,end=spec.approach.walkSeconds+spec.approach.settleSeconds,blend=spec.approach.blendSeconds??0;let handedOff=false,walkDisposed=false;
  return{spec,policySource:walkSpec.policy,joints:walk.joints,duration:spec.timing.duration,
    update(){const t=data.time-start;if(t<end-1e-8){walkSettings.speed=t<spec.approach.walkSeconds?spec.approach.commandVelocity:0;const state=walk.update();return{...state,phase:t<spec.approach.walkSeconds?'Walk towards the floor object':'Settle before reaching',controllerPhase:'approach'};}if(!handedOff){posture.resetReferenceClock();handedOff=true;}
      let walking;if(blend>0&&t<end+blend){walkSettings.speed=0;walk.update();walking=Float64Array.from(data.ctrl);}const result=posture.update();if(walking){const a=Math.max(0,Math.min(1,(t-end)/blend)),u=a*a*(3-2*a);for(const j of walk.joints)data.ctrl[j.actuator]=walking[j.actuator]*(1-u)+data.ctrl[j.actuator]*u;return{...result,phase:'Transfer balance from walking to reaching',controllerPhase:'motor-control-blend'};}if(!walkDisposed){walk.dispose();walkDisposed=true;}return{...result,controllerPhase:'whole-body-reach-and-lift'};},
    dispose(){walk.dispose();posture.dispose();},
  };
}
