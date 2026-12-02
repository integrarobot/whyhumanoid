// NVIDIA Agile H2 velocity policy, exported from the pinned ONNX graph.
// Numerical inference only: all measurements must come from the executing physics engine.
// Source rights, original revision and tensor hashes are retained beside the weights.
const f=Math.fround;
const flat=(x)=>Float32Array.from(ArrayBuffer.isView(x)?x:x.flat(Infinity));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cross=(a,b)=>[f(f(a[1]*b[2])-f(a[2]*b[1])),f(f(a[2]*b[0])-f(a[0]*b[2])),f(f(a[0]*b[1])-f(a[1]*b[0]))];
const historyNames=['h_policy_base_ang_vel','h_policy_projected_gravity','h_policy_velocity_commands','h_policy_controlled_joint_pos','h_policy_controlled_joint_vel','h_policy_actions'];
const shaped=(values,width)=>Array.from({length:5},(_,i)=>[Array.from(values.subarray(i*width,(i+1)*width))]);

export function createH2VelocityPolicy(descriptor,buffer){
  const weights=buffer instanceof Float32Array?buffer:new Float32Array(buffer);
  const tensor=(name)=>{const t=descriptor.tensors[name];if(!t||t.offset+t.length>weights.length)throw Error(`Missing H2 policy tensor ${name}`);return{...t,data:weights.subarray(t.offset,t.offset+t.length)};};
  const layers=descriptor.nodes.filter(n=>n.op==='Gemm');
  if(layers.length!==4||layers.some(n=>n.attributes.transB!==1||n.attributes.transA!==0))throw Error('Unsupported H2 policy architecture.');
  const model=Object.values(descriptor.config.models)[0];
  const inputNames=model.inputs.find(x=>x.name==='robot_joint_pos').element_names[0];
  const outputNames=model.outputs.find(x=>x.name==='joint_pos').element_names[0];
  const indices=descriptor.constants.val_106.flat();
  if(indices.length!==14||inputNames.length!==31||outputNames.length!==14)throw Error('The H2 policy joint layout changed.');
  const initial=Object.fromEntries(Object.entries(descriptor.initial).map(([name,value])=>[name,flat(value)]));
  const positionDefault=tensor('_tensor_constant9').data,velocityDefault=tensor('_tensor_constant12').data;
  const gyroScale=tensor('_tensor_constant0').data[0],velocityScale=tensor('_tensor_constant13').data[0],actionScale=tensor('val_227').data[0];
  const gravityWorld=tensor('_tensor_constant4').data,crossScale=tensor('val_49').data[0];
  const lower=tensor('_tensor_constant28').data,upper=tensor('_tensor_constant29').data;
  const kp=tensor('joint_pos_kp_gains').data,kd=tensor('joint_pos_kd_gains').data;
  const widths=[3,3,3,14,14,14];let history={...initial};
  function evaluate(feed){
    const q=flat(feed.robot_root_quat_w),gyro=flat(feed.robot_root_ang_vel_b),command=flat(feed.base_velocity),positions=flat(feed.robot_joint_pos),velocities=flat(feed.robot_joint_vel),last=flat(feed.last_action_in??initial.last_action_in);
    if(q.length!==4||gyro.length!==3||command.length!==3||positions.length!==31||velocities.length!==31||last.length!==14)throw Error('The H2 velocity policy received an invalid measured state.');
    if(![...q,...gyro,...command,...positions,...velocities,...last].every(Number.isFinite))throw Error('Non-finite H2 policy input.');
    const xyz=q.subarray(0,3),t=cross(xyz,gravityWorld).map(v=>f(v*crossScale)),c=cross(xyz,t);
    const gravity=Array.from(gravityWorld,(v,i)=>f(f(v-f(q[3]*t[i]))+c[i]));
    const observation=[Array.from(gyro,v=>f(v*gyroScale)),gravity,Array.from(command),indices.map((j,i)=>f(positions[j]-positionDefault[i])),indices.map((j,i)=>f(f(velocities[j]-velocityDefault[i])*velocityScale)),Array.from(last)];
    const next={};let offset=0;const networkInput=new Float32Array(255);
    historyNames.forEach((name,i)=>{const width=widths[i],old=flat(feed[`${name}_in`]??initial[`${name}_in`]);if(old.length!==5*width)throw Error(`Invalid H2 history ${name}`);const values=new Float32Array(old);values.copyWithin(0,width);values.set(observation[i],4*width);next[`${name}_out`]=shaped(values,width);networkInput.set(values,offset);offset+=values.length;});
    let value=networkInput;
    for(let layer=0;layer<layers.length;layer++){
      const n=layers[layer],w=tensor(n.inputs[1]),bias=tensor(n.inputs[2]).data,[rows,cols]=w.shape;
      if(value.length!==cols)throw Error('H2 policy matrix dimension mismatch.');const output=new Float32Array(rows);
      for(let r=0;r<rows;r++){let sum=bias[r];for(let c=0;c<cols;c++)sum+=w.data[r*cols+c]*value[c];sum=f(sum);output[r]=layer<layers.length-1&&sum<0?Math.expm1(sum):sum;}
      value=output;
    }
    if(!value.every(Number.isFinite))throw Error('Non-finite H2 neural action.');
    const target=Array.from(value,(a,i)=>clamp(f(f(a*actionScale)+positionDefault[i]),lower[i],upper[i]));
    return{...next,last_action_out:[Array.from(value)],joint_pos:[target],joint_pos_kp_gains:[Array.from(kp)],joint_pos_kd_gains:[Array.from(kd)]};
  }
  function reset(){history=Object.fromEntries(Object.entries(initial).map(([k,v])=>[k,new Float32Array(v)]));}
  return{evaluate,reset,inputNames,outputNames,period:.02,
    update({quaternionXyzw,gyroBody,jointPositions,jointVelocities,command=[.5,0,0]}){
      const values=(x)=>ArrayBuffer.isView(x)||Array.isArray(x)?x:inputNames.map(n=>x[n]);
      const output=evaluate({...history,robot_root_quat_w:quaternionXyzw,robot_root_ang_vel_b:gyroBody,base_velocity:command,robot_joint_pos:values(jointPositions),robot_joint_vel:values(jointVelocities)});
      for(const name of historyNames)history[`${name}_in`]=flat(output[`${name}_out`]);history.last_action_in=flat(output.last_action_out);
      return{targets:Object.fromEntries(outputNames.map((name,i)=>[name,output.joint_pos[0][i]])),gains:Object.fromEntries(outputNames.map((name,i)=>[name,{kp:kp[i],kd:kd[i]}])),action:output.last_action_out[0],output};
    },
  };
}

export async function loadH2VelocityPolicy({fetchAsset=fetch,base=new URL('./physical-unitree-control/',import.meta.url)}={}){
  const json=await fetchAsset(new URL('h2-agile.json',base).href);if(!json.ok)throw Error('The H2 controller description could not load.');const descriptor=await json.json();
  const response=await fetchAsset(new URL('h2-agile.f32',base).href);if(!response.ok)throw Error('The H2 neural weights could not load.');const buffer=await response.arrayBuffer();
  if(globalThis.crypto?.subtle){const bytes=await crypto.subtle.digest('SHA-256',buffer),sha=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');if(sha!==descriptor.sha256)throw Error('The H2 neural weights failed their source integrity check.');}
  return{descriptor,policy:createH2VelocityPolicy(descriptor,buffer)};
}
