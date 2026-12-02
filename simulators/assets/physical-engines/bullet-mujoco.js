import {origin,compose,inverse,qinv,qmul,qrotate,sub} from './bullet-math.js?v=task-controllers-20261202';

const slice=(a,i,n)=>Array.from(a?.slice(i,i+n)??[]);
const xyzw=(a)=>[a[1],a[2],a[3],a[0]];
const tensor=(v)=>({ixx:v[0],ixy:0,ixz:0,iyy:v[1],iyz:0,izz:v[2]});
const has=(x)=>x!==null&&x!==undefined&&Number.isFinite(x);
function nameReader(model,nameOf) {
  if(nameOf)return nameOf;
  const decoder=new TextDecoder();
  return (type,id)=>{
    const adr=model[`name_${type}adr`]?.[id];if(adr===undefined)return `${type}-${id}`;
    let end=adr;while(model.names[end]!==0&&end<model.names.length)end++;
    return decoder.decode(model.names.slice(adr,end));
  };
}
function poseFromData(data,b) {return {position:slice(data.xpos,b*3,3),quaternion:xyzw(slice(data.xquat,b*4,4))};}

/** Convert compiled MuJoCo data to an explicit robot physical manifest.
 * Supplying data preserves that initialized qpos/body reference pose, including
 * nonzero hinges. It must have been forwarded by mj_forward after initialization.
 * Uses compiled geom_pos/quat with the compiled centred mesh vertices. No mesh
 * recentering, height normalization, original-XML re-interpretation, or qpos edits.
 */
export function physicalManifestFromMujoco(model,{data=null,nameOf=null,rootBodyId=null,rootBodyName=null,id='compiled-mjcf-robot',name=id,source={}}={}) {
  const getName=nameReader(model,nameOf),bodyName=(b)=>getName('body',b),jointName=(j)=>getName('jnt',j);
  const root=rootBodyId??(rootBodyName===null?1:Array.from({length:model.nbody},(_,b)=>b).find((b)=>bodyName(b)===rootBodyName));
  if(!Number.isInteger(root)||root<=0||root>=model.nbody)throw new Error('Choose a physical robot root body, not the world.');
  const included=new Set();for(let b=root;b<model.nbody;b++){let p=b;while(p>0&&p!==root)p=model.body_parentid[p];if(p===root)included.add(b);}
  const gaps=[],links=[],joints=[];
  const relative=(b)=>data?compose(inverse(poseFromData(data,model.body_parentid[b])),poseFromData(data,b)):{position:slice(model.body_pos,b*3,3),quaternion:xyzw(slice(model.body_quat,b*4,4))};
  function geometry(g) {
    const type=model.geom_type[g],s=slice(model.geom_size,g*3,3),mesh=model.geom_dataid[g];
    if(type===2)return {type:'sphere',radius:s[0]};
    if(type===3)return {type:'capsule',radius:s[0],length:2*s[1]};
    if(type===5)return {type:'cylinder',radius:s[0],length:2*s[1]};
    if(type===6)return {type:'box',size:s.map((v)=>2*v)};
    if(type===7){const v=model.mesh_vertadr[mesh]*3,n=model.mesh_vertnum[mesh]*3,f=model.mesh_faceadr[mesh]*3,nf=model.mesh_facenum[mesh]*3;return {type:'mesh',vertices:slice(model.mesh_vert,v,n),faces:slice(model.mesh_face,f,nf),scale:[1,1,1],compiledMeshId:mesh,scope:'Compiled centred mesh vertices with compiled geom pose; convex hull in Bullet.'};}
    throw new Error(`Unsupported compiled MuJoCo geometry type ${type}; it is not replaced with a box.`);
  }
  function effort(j) {
    if(model.jnt_actfrclimited?.[j]){const r=slice(model.jnt_actfrcrange,j*2,2);if(r.length===2&&r[0]<0&&r[1]>0)return {value:Math.min(-r[0],r[1]),range:r,source:'compiled joint actuator force range'};}
    let total=0,found=false;
    for(let a=0;a<model.nu;a++)if(model.actuator_trnid[a*2]===j){
      const gear=Math.abs(model.actuator_gear[a*6]);let range=null;
      if(model.actuator_forcelimited?.[a])range=slice(model.actuator_forcerange,a*2,2);
      else if(model.actuator_ctrllimited?.[a]&&model.actuator_gaintype[a]===0&&model.actuator_biastype[a]===0){const gain=model.actuator_gainprm[a*10];range=slice(model.actuator_ctrlrange,a*2,2).map((v)=>v*gain).sort((a,b)=>a-b);}
      if(range?.length===2&&range[0]<0&&range[1]>0&&gear>0){total+=Math.min(-range[0],range[1])*gear;found=true;}
    }
    return found?{value:total,source:'compiled bounded direct actuator force/control and gear'}:{value:null,source:'No bounded actuator force found'};
  }
  for(const b of included){
    const mass=model.body_mass[b],i=slice(model.body_inertia,b*3,3),link={name:bodyName(b),inertial:mass>0?{mass,origin:{xyz:slice(model.body_ipos,b*3,3),quaternion:xyzw(slice(model.body_iquat,b*4,4))},inertia:tensor(i)}:null,collisions:[],visuals:[]};
    for(let g=0;g<model.ngeom;g++)if(model.geom_bodyid[g]===b){
      const item={name:getName('geom',g)||`geom-${g}`,sourceGeomId:g,origin:{xyz:slice(model.geom_pos,g*3,3),quaternion:xyzw(slice(model.geom_quat,g*4,4))},geometry:geometry(g),material:{rgba:slice(model.geom_rgba,g*4,4)},contact:{friction:slice(model.geom_friction,g*3,3),condim:model.geom_condim?.[g]??null,contype:model.geom_contype[g],conaffinity:model.geom_conaffinity[g],solref:slice(model.geom_solref,g*2,2)}};
      if(model.geom_contype[g]||model.geom_conaffinity[g])link.collisions.push(item);
      link.visuals.push({...item,hidden:Boolean(model.geom_group?.[g]===3||slice(model.geom_rgba,g*4,4)[3]===0)});
    }
    if(link.visuals.some((v)=>!v.hidden&&!v.contact.contype&&!v.contact.conaffinity))for(const v of link.visuals)if(v.contact.contype||v.contact.conaffinity)v.hidden=true;
    links.push(link);if(b===root)continue;
    const parent=model.body_parentid[b],count=model.body_jntnum[b],first=model.body_jntadr[b],t=relative(b);
    if(!included.has(parent))throw new Error('Robot subtree has an external parent.');
    if(count===0){joints.push({name:`fixed-${bodyName(b)}`,type:'fixed',parent:bodyName(parent),child:bodyName(b),origin:{xyz:t.position,quaternion:t.quaternion}});continue;}
    if(count!==1)throw new Error(`Body ${bodyName(b)} has ${count} joints; an explicit intermediate-frame conversion is required.`);
    const j=first,type=model.jnt_type[j];if(type!==2&&type!==3)throw new Error(`Unsupported non-root MuJoCo joint type ${type}`);
    const limited=Boolean(model.jnt_limited[j]),range=slice(model.jnt_range,j*2,2),force=effort(j),qadr=model.jnt_qposadr[j],dadr=model.jnt_dofadr[j],ref=(data?.qpos??model.qpos0)[qadr];
    const joint={name:jointName(j),type:type===2?'prismatic':limited?'revolute':'continuous',parent:bodyName(parent),child:bodyName(b),origin:{xyz:t.position,quaternion:t.quaternion},childOrigin:{xyz:slice(model.jnt_pos,j*3,3),rpy:[0,0,0]},axis:slice(model.jnt_axis,j*3,3),referencePosition:ref,
      limit:{lower:limited?range[0]:null,upper:limited?range[1]:null,effort:force.value,velocity:null,effortProvenance:force.source},
      dynamics:{damping:model.dof_damping?.[dadr]??null,friction:model.dof_frictionloss?.[dadr]??null,armature:model.dof_armature?.[dadr]??null,stiffness:model.jnt_stiffness?.[j]??null,springReference:model.qpos_spring?.[qadr]??null},mimic:null,compiledJointId:j};
    if(!has(force.value))gaps.push({kind:'actuator-effort',joint:joint.name,consequence:'Actuation blocked unless a bounded source effort is supplied.'});
    if(joint.dynamics.armature>0)gaps.push({kind:'armature-not-mapped',joint:joint.name,value:joint.dynamics.armature,consequence:'Bullet rigid-body constraints do not reproduce the MuJoCo scalar rotor armature.'});
    joints.push(joint);
  }
  const initial=data?poseFromData(data,root):{position:slice(model.body_pos,root*3,3),quaternion:xyzw(slice(model.body_quat,root*4,4))};
  return {schema:'physical-model-v1',id,name,variant:'Exact compiled MJCF physical subtree; Bullet solver conversion',source:{...source,format:'compiled MuJoCo MJCF'},units:{length:'m',mass:'kg',angle:'rad',inertia:'kg m2'},rootLink:bodyName(root),initialBasePose:initial,links,joints,gaps,
    conversion:{qposReference:data?'Supplied initialized data state':'Compiled qpos0',meshes:'Compiled centred vertices paired with compiled geom_pos/geom_quat; no original mesh_pos/quat applied again.',inertia:'Compiled principal moments and inertial-frame quaternion preserved; Bullet transforms to its principal COM frame.',limits:'Compiled force caps preserved; joint speed limits are absent from general MJCF and remain null.',contacts:'Bullet uses native hull/contact/solver behaviour; MuJoCo contact softening and scalar joint armature are not equivalent.'}};
}
