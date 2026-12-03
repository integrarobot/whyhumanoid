// A fresh worker/heap per run; only reviewed local engine assets. No original video or image bytes enter this module.
export function runPhysicalExperiment(run,{runtimeRevision,signal,onProgress=()=>{},onReady=()=>{},onFrame=()=>{}}={}){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./physical-worker.js?planner='+runtimeRevision,import.meta.url));let metadata,first,last,geometry=[],samples=[],finished=false;
  const session=1,timeout=setTimeout(()=>end(new Error('The physical runtime did not finish within two minutes.')),120000);
  function end(error,result){if(finished)return;finished=true;clearTimeout(timeout);signal?.removeEventListener('abort',cancel);worker.terminate();error?reject(error):resolve(result);}
  function cancel(){end(new DOMException('Simulation cancelled','AbortError'));}
  if(signal?.aborted)return cancel();signal?.addEventListener('abort',cancel,{once:true});
  function sample(f,final=false){if(!f)return;const row=[f.time,f.object.travelM,f.object.liftM,f.baseTiltDeg,f.maximumTorqueNm].map(x=>Number(Number(x).toFixed(6)));if(row.some(x=>!Number.isFinite(x)))throw Error('Non-finite physical measurement.');if(!samples.length||row[0]-samples.at(-1)[0]>=.199||final&&row[0]>samples.at(-1)[0]+1e-8)samples.push(row);}
  worker.onerror=e=>end(new Error(e.message||'Physical worker failed.'));
  worker.onmessage=event=>{const d=event.data;if(finished||d.session!==session)return;try{
   if(d.type==='progress')onProgress(d.message);
   else if(d.type==='error')end(new Error(d.message));
   else if(d.type==='ready'){
    if(!d.taskReady)return end(new Error('No reviewed controller is available for this configuration.'));
    metadata=d.metadata;first=last=d.frame;geometry=d.geometry.filter(g=>/object|case_body|case_wheel/.test(g.name??'')).map(g=>({type:g.type,size:g.size}));sample(first);onReady(d);onFrame(first);worker.postMessage({type:'run',session,kind:'task'});
   }else if(d.type==='frame'){
    last=d.frame;for(const m of d.measurements??[])sample(m);if(d.final)sample(last,true);onFrame(last);
   }else if(d.type==='complete'){
    sample(last,true);end(null,{id:run.id,status:'completed',samples,report:{configuration:metadata.configuration,engine_version:metadata.engine.version,model_mass_kg:first.robot.massKg,object_mass_kg:first.object.massKg,object_geometry:geometry,controller_passed:d.outcome.passed===true,effort_caps_known:last.effortCapsKnown===true,fall_at_s:d.outcome.fallAtS??null,torque_limit_violations:d.outcome.torqueLimitViolations??[]}});
   }
  }catch(e){end(e);}};
  worker.postMessage({type:'init',session,assetRevision:runtimeRevision,configuration:run.configuration});
 });
}
