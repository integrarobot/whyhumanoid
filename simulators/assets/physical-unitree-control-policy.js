// Actual source walking networks. This module returns joint targets and motor gains.
// It never writes an integration state, root pose, or applied force.
const elu=x=>x>=0?x:Math.expm1(x);
const sigmoid=x=>1/(1+Math.exp(-x));
function tensorReader(config,buffer){const a=buffer instanceof Float32Array?buffer:new Float32Array(buffer);return name=>{const t=config.tensors[name];if(!t||t.offset+t.length>a.length)throw Error(`Missing Unitree policy tensor: ${name}`);return{shape:t.shape,data:a.subarray(t.offset,t.offset+t.length)};};}
export function createUnitreeWalkingPolicy(descriptor,buffer){
  const t=tensorReader(descriptor,buffer),cfg=descriptor.config,isH1=descriptor.kind==='lstm';
  if(!['lstm','mlp-normalized'].includes(descriptor.kind))throw Error('Unsupported Unitree network architecture.');
  const names=cfg.jointNames,initial=cfg.default_angles??cfg.rl_default_pos,kp=cfg.kps??cfg.kp,kd=cfg.kds??cfg.kd,scale=cfg.action_scale;
  let hidden=new Float32Array(64),cell=new Float32Array(64),lastAction=new Float32Array(names.length),targets=Float32Array.from(initial),next=.02,lastObservation=null;
  function dense(x,name,activation){const w=t(`${name}.weight`),b=t(`${name}.bias`),[rows,cols]=w.shape;if(x.length!==cols)throw Error('Unitree policy input dimensions do not match.');const y=new Float32Array(rows);for(let r=0;r<rows;r++){let sum=b.data[r];for(let c=0;c<cols;c++)sum+=w.data[r*cols+c]*x[c];y[r]=activation?elu(sum):sum;}return y;}
  function evaluate(observation){
    const obs=Float32Array.from(observation);if(obs.length!==(isH1?47:83)||!obs.every(Number.isFinite))throw Error('Invalid Unitree walking observation.');let action;
    if(isH1){const ih=t('memory.weight_ih_l0').data,hh=t('memory.weight_hh_l0').data,bi=t('memory.bias_ih_l0').data,bh=t('memory.bias_hh_l0').data,gates=new Float32Array(256);for(let r=0;r<256;r++){let sum=bi[r]+bh[r];for(let c=0;c<47;c++)sum+=ih[r*47+c]*obs[c];for(let c=0;c<64;c++)sum+=hh[r*64+c]*hidden[c];gates[r]=sum;}const h=new Float32Array(64),c=new Float32Array(64);for(let i=0;i<64;i++){c[i]=sigmoid(gates[64+i])*cell[i]+sigmoid(gates[i])*Math.tanh(gates[128+i]);h[i]=sigmoid(gates[192+i])*Math.tanh(c[i]);}hidden=h;cell=c;action=dense(dense(hidden,'actor.0',true),'actor.2',false);}
    else{const mean=t('obs_normalizer._mean').data,denominator=t('onnx::Div_24').data;let x=new Float32Array(obs.length);for(let i=0;i<x.length;i++)x[i]=(obs[i]-mean[i])/denominator[i];for(let i=0;i<4;i++)x=dense(x,`mlp.${i*2}`,i<3);action=x;}
    if(!action.every(Number.isFinite))throw Error('The Unitree network produced non-finite motor targets.');return{action,hidden:Float32Array.from(hidden),cell:Float32Array.from(cell)};
  }
  function reset(){hidden.fill(0);cell.fill(0);lastAction.fill(0);targets=Float32Array.from(initial);next=.02;lastObservation=null;}
  function update({time,quaternionWxyz,gyroBody,jointPositions,jointVelocities,command=[.5,0,0]}={}){
    const read=(x,n,i)=>Array.isArray(x)||ArrayBuffer.isView(x)?x[i]:x[n];
    if(time>=next-1e-8){const obs=new Float32Array(isH1?47:83),[w,x,y,z]=quaternionWxyz;obs.set(gyroBody.map(v=>v*(isH1?.25:1)),0);obs.set([2*(-z*x+w*y),-2*(z*y+w*x),1-2*(w*w+z*z)],3);obs.set(command.map((v,i)=>v*(isH1?[2,2,.25][i]:1)),6);let p=isH1?9:11;
      if(!isH1){const phase=time%.6/.6,moving=Math.hypot(command[0],command[1])+Math.abs(command[2])>.1;obs.set(moving?[Math.sin(2*Math.PI*phase),Math.cos(2*Math.PI*phase)]:[0,0],9);}
      for(let i=0;i<names.length;i++){obs[p+i]=read(jointPositions,names[i],i)-initial[i];obs[p+names.length+i]=read(jointVelocities,names[i],i)*(isH1?.05:1);obs[p+2*names.length+i]=lastAction[i];}
      if(isH1){const phase=time%.8/.8;obs.set([Math.sin(2*Math.PI*phase),Math.cos(2*Math.PI*phase)],45);}lastObservation=obs;lastAction=evaluate(obs).action;targets=Float32Array.from(initial,(v,i)=>v+lastAction[i]*(typeof scale==='number'?scale:scale[i]));next+=.02;
    }
    return{targets:Object.fromEntries(names.map((n,i)=>[n,targets[i]])),gains:Object.fromEntries(names.map((n,i)=>[n,{kp:kp[i],kd:kd[i]}])),action:Float32Array.from(lastAction)};
  }
  return{descriptor,jointNames:names,period:.02,evaluate,update,reset,get diagnostics(){return{lastObservation,lastAction,hidden,cell};}};
}
export async function loadUnitreeWalkingPolicy(robot,{fetchAsset=fetch,base=new URL('./physical-unitree-control/',import.meta.url)}={}){
  const id=robot.replace(/^unitree_/,'');if(!['h1_2','r1'].includes(id))throw Error('No matching source walking policy.');const response=await fetchAsset(new URL(`${id}-walk.json`,base));if(!response.ok)throw Error('Unitree policy descriptor unavailable.');const descriptor=await response.json(),weights=await fetchAsset(new URL(`${id}-walk.f32`,base));if(!weights.ok)throw Error('Unitree policy weights unavailable.');const buffer=await weights.arrayBuffer();if(globalThis.crypto?.subtle){const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),hash=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');if(hash!==descriptor.sha256)throw Error('Unitree policy integrity check failed.');}return createUnitreeWalkingPolicy(descriptor,buffer);
}
