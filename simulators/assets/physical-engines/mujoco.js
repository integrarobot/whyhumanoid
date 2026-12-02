import {loadEngine} from '../engine-loader.js';
import {physicalMJCF} from '../physical-model-mjcf.js';
function quaternion(m){const trace=m[0]+m[4]+m[8];let x,y,z,w;if(trace>0){const s=Math.sqrt(trace+1)*2;w=s/4;x=(m[7]-m[5])/s;y=(m[2]-m[6])/s;z=(m[3]-m[1])/s;}else if(m[0]>m[4]&&m[0]>m[8]){const s=Math.sqrt(1+m[0]-m[4]-m[8])*2;w=(m[7]-m[5])/s;x=s/4;y=(m[1]+m[3])/s;z=(m[2]+m[6])/s;}else if(m[4]>m[8]){const s=Math.sqrt(1+m[4]-m[0]-m[8])*2;w=(m[2]-m[6])/s;x=(m[1]+m[3])/s;y=s/4;z=(m[5]+m[7])/s;}else{const s=Math.sqrt(1+m[8]-m[0]-m[4])*2;w=(m[3]-m[1])/s;x=(m[2]+m[6])/s;y=(m[5]+m[7])/s;z=s/4;}return[x,y,z,w];}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export async function createMujocoPhysicalWorld({manifest,settings={},fetchAsset=fetch,progress=()=>{},prepareXML=null}){
  const engine=await loadEngine(),base=`/physical/${manifest.id}`,compiled=physicalMJCF(manifest,settings);
  if(prepareXML){compiled.xml=prepareXML(compiled.xml);if(typeof compiled.xml!=='string')throw Error('The task world compiler did not return XML.');}
  engine.FS.mkdirTree(base);
  const assets=manifest.assets.filter(a=>/\.(?:stl|obj|png|jpg|jpeg|msh)$/i.test(a.path));let cursor=0;
  await Promise.all(Array.from({length:4},async()=>{while(cursor<assets.length){const a=assets[cursor++];progress(`Loading source geometry ${cursor}/${assets.length}`);const response=await fetchAsset(a.url);if(!response.ok)throw Error(`Source asset unavailable: ${a.path}`);const path=`${base}/${a.path}`;engine.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));engine.FS.writeFile(path,new Uint8Array(await response.arrayBuffer()));}}));
  engine.FS.writeFile(`${base}/world.xml`,compiled.xml);
  const model=engine.MjModel.from_xml_path(`${base}/world.xml`);let data;try{data=new engine.MjData(model);}catch(e){model.delete();throw e;}
  const name=(type,id)=>engine.mj_id2name(model,engine.mjtObj[type].value,id);
  const bodyId=(n)=>engine.mj_name2id(model,engine.mjtObj.mjOBJ_BODY.value,n);
  const root=bodyId(manifest.rootLink),object=bodyId('task_object');
  const robotNames=new Set(manifest.links.map(l=>l.name));
  const joints=Array.from({length:model.nu},(_,a)=>{const j=model.actuator_trnid[2*a],n=name('mjOBJ_JOINT',j),source=manifest.joints.find(s=>s.name===n);return{actuator:a,id:j,name:n,position:model.jnt_qposadr[j],velocity:model.jnt_dofadr[j],source,initial:0};});
  for(const j of joints){const requested=settings.initialJointPositions?.[j.name]??0;data.qpos[j.position]=j.source.type==='continuous'?requested:clamp(requested,j.source.limit.lower,j.source.limit.upper);j.initial=data.qpos[j.position];}
  engine.mj_forward(model,data);
  // Place the physical robot on its source collision geometry once, before integration.
  const geometry=[];const visualBodies=new Set(Array.from({length:model.ngeom},(_,g)=>g).filter(g=>model.geom_group[g]===0&&model.geom_contype[g]===0).map(g=>model.geom_bodyid[g]));
  let minimum=Infinity;
  for(let g=0;g<model.ngeom;g++){
    const type=model.geom_type[g],meshId=model.geom_dataid[g],body=model.geom_bodyid[g],size=Array.from(model.geom_size.slice(g*3,g*3+3));
    const descriptor={id:g,name:name('mjOBJ_GEOM',g),bodyId:body,type:{0:'plane',2:'sphere',3:'capsule',4:'ellipsoid',5:'cylinder',6:'box',7:'mesh'}[type],size,rgba:Array.from(model.geom_rgba.slice(g*4,g*4+4)),hidden:model.geom_group[g]===1&&visualBodies.has(body)};
    if(type===7){const va=model.mesh_vertadr[meshId]*3,vn=model.mesh_vertnum[meshId]*3,fa=model.mesh_faceadr[meshId]*3,fn=model.mesh_facenum[meshId]*3;descriptor.vertices=Array.from(model.mesh_vert.slice(va,va+vn));descriptor.faces=Array.from(model.mesh_face.slice(fa,fa+fn));}
    if(!descriptor.type){data.delete();model.delete();throw Error(`Unsupported compiled geometry type ${type}`);}geometry.push(descriptor);
    if(robotNames.has(name('mjOBJ_BODY',body))&&model.geom_contype[g]){const z=data.geom_xpos[g*3+2],R=data.geom_xmat.slice(g*9,g*9+9);if(type===7){for(let v=0;v<descriptor.vertices.length;v+=3)minimum=Math.min(minimum,z+R[6]*descriptor.vertices[v]+R[7]*descriptor.vertices[v+1]+R[8]*descriptor.vertices[v+2]);}else if(type===6)minimum=Math.min(minimum,z-Math.abs(R[6])*size[0]-Math.abs(R[7])*size[1]-Math.abs(R[8])*size[2]);else minimum=Math.min(minimum,z-model.geom_rbound[g]);}
  }
  if(!Number.isFinite(minimum)){data.delete();model.delete();throw Error('The model has no physical floor-contact geometry.');}
  data.qpos[2]+=-minimum+.003;
  engine.mj_forward(model,data);
  let disposed=false,engaged=false,forceN=0,previousHand=null,previousObject=null;
  const handLink=manifest.links.find(l=>/right_wrist_yaw_link|right_hand|R_hand|r_hand/.test(l.name))?.name;
  const hand=handLink?bodyId(handLink):-1;
  const scratch=new Float64Array(model.nv),force=new Float64Array(3),torque=new Float64Array(3),point=new Float64Array(3);
  function applyAt(body,position,F){force.set(F);point.set(position);scratch.fill(0);engine.mj_applyFT(model,data,force,torque,point,body,scratch);for(let i=0;i<model.nv;i++)data.qfrc_applied[i]+=scratch[i];}
  const initialRobotMass=Array.from({length:model.nbody},(_,b)=>robotNames.has(name('mjOBJ_BODY',b))?model.body_mass[b]:0).reduce((a,b)=>a+b,0);
  function snapshot(){return{time:data.time,engine:{id:'mujoco',version:engine.mj_versionString(),execution:'fresh browser computation'},robot:{basePosition:Array.from(data.xpos.slice(root*3,root*3+3)),baseQuaternion:[data.xquat[root*4+1],data.xquat[root*4+2],data.xquat[root*4+3],data.xquat[root*4]],massKg:initialRobotMass},object:{position:Array.from(data.xpos.slice(object*3,object*3+3)),quaternionXyzw:[data.xquat[object*4+1],data.xquat[object*4+2],data.xquat[object*4+3],data.xquat[object*4]],speed:Math.hypot(...data.qvel.slice(model.jnt_dofadr[engine.mj_name2id(model,engine.mjtObj.mjOBJ_JOINT.value,'object_free')],model.jnt_dofadr[engine.mj_name2id(model,engine.mjtObj.mjOBJ_JOINT.value,'object_free')]+3))},geoms:geometry.map(g=>({id:g.id,position:Array.from(data.geom_xpos.slice(g.id*3,g.id*3+3)),quaternionXyzw:quaternion(data.geom_xmat.slice(g.id*9,g.id*9+9))})),joints:joints.map(j=>({name:j.name,position:data.qpos[j.position],velocity:data.qvel[j.velocity],torque:data.ctrl[j.actuator]})),contacts:data.ncon,graspEngaged:engaged,forceN,handPosition:hand>=0?Array.from(data.xpos.slice(hand*3,hand*3+3)):null};}
  return{engine,model,data,geometry,manifest,method:compiled.method,xml:compiled.xml,timestep:model.opt.timestep,snapshot,
    step({targets={},kp=60,kd=3,grasp=false,gripForce=60}={}){if(disposed)throw Error('World disposed.');data.qfrc_applied.fill(0);data.xfrc_applied.fill(0);
      for(const j of joints){const target=clamp(Number(targets[j.name]??j.initial),j.source.limit.lower??-Infinity,j.source.limit.upper??Infinity);let effort=kp*(target-data.qpos[j.position])-kd*data.qvel[j.velocity];if(Math.abs(data.qvel[j.velocity])>j.source.limit.velocity&&Math.sign(effort)===Math.sign(data.qvel[j.velocity]))effort=0;data.ctrl[j.actuator]=clamp(effort,-j.source.limit.effort,j.source.limit.effort);}
      forceN=0;
      if(hand>=0){const hp=Array.from(data.xpos.slice(hand*3,hand*3+3)),op=Array.from(data.xpos.slice(object*3,object*3+3));if(settings.task==='transport')op[2]+=.55;const delta=hp.map((p,i)=>p-op[i]);if(grasp&&Math.hypot(...delta)<.16)engaged=true;if(!grasp)engaged=false;
        if(engaged){let F=delta.map((d,i)=>200*d+12*((previousHand?(hp[i]-previousHand[i])/model.opt.timestep:0)-(previousObject?(op[i]-previousObject[i])/model.opt.timestep:0)));forceN=Math.hypot(...F);const scale=Math.min(1,gripForce/Math.max(forceN,1e-8));F=F.map(v=>v*scale);forceN*=scale;applyAt(object,op,F);applyAt(hand,hp,F.map(v=>-v));}previousHand=hp;previousObject=op;}
      engine.mj_step(model,data);return snapshot();},
    dispose(){if(disposed)return;disposed=true;data.delete();model.delete();}
  };
}
