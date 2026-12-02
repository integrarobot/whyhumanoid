// Deterministic projection of a source URDF manifest. No invented robot mass/inertia/limits.
const esc = (x) => String(x).replace(/[&<>"']/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const vec = (x) => x.map((n)=>{if(!Number.isFinite(n))throw Error('Non-finite source parameter.');return String(n);}).join(' ');
export function rpyQuaternion([r,p,y]) {
  const cr=Math.cos(r/2),sr=Math.sin(r/2),cp=Math.cos(p/2),sp=Math.sin(p/2),cy=Math.cos(y/2),sy=Math.sin(y/2);
  return [cr*cp*cy+sr*sp*sy,sr*cp*cy-cr*sp*sy,cr*sp*cy+sr*cp*sy,cr*cp*sy-sr*sp*cy];
}
function rotation([r,p,y]) { const c=Math.cos,s=Math.sin;return [[c(y)*c(p),c(y)*s(p)*s(r)-s(y)*c(r),c(y)*s(p)*c(r)+s(y)*s(r)],[s(y)*c(p),s(y)*s(p)*s(r)+c(y)*c(r),s(y)*s(p)*c(r)-c(y)*s(r)],[-s(p),c(p)*s(r),c(p)*c(r)]]; }
export function rotatedInertia(inertial) {
  const a=inertial.inertia,I=[[a.ixx,a.ixy,a.ixz],[a.ixy,a.iyy,a.iyz],[a.ixz,a.iyz,a.izz]],R=rotation(inertial.origin.rpy);
  const out=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>R[i].reduce((sum,r,k)=>sum+r*I[k].reduce((s,v,l)=>s+v*R[j][l],0),0)));
  return [out[0][0],out[1][1],out[2][2],out[0][1],out[0][2],out[1][2]];
}
export function physicalMJCF(manifest, {task='pickup', mass=.6, friction=.8, objectX=.55, objectY=-.28, timestep=.002}={}) {
  if(manifest.schema!=='physical-model-v1'||!manifest.rootLink)throw Error('A source physical model is required.');
  if(!['pickup','transport'].includes(task)||![mass,friction,objectX,objectY,timestep].every(Number.isFinite)||mass<=0||friction<0||timestep<=0)throw Error('Invalid experiment parameters.');
  const links=new Map(manifest.links.map(l=>[l.name,l])),children=new Map(),assets=[],meshCache=new Map(),actuators=[],equalities=[],jointNames=[];
  for(const j of manifest.joints){if(!children.has(j.parent))children.set(j.parent,[]);children.get(j.parent).push(j);if(j.type!=='fixed'){if(!['revolute','continuous','prismatic'].includes(j.type)||!Number.isFinite(j.limit.effort)||j.limit.effort<0||!Number.isFinite(j.limit.velocity)||j.limit.velocity<0)throw Error(`Missing physical actuation limits: ${j.name}`);}}
  let serial=0;
  function geom(shape,link,visual) {
    const g=shape.geometry;if(!g)throw Error(`Missing source geometry: ${link}`);
    const name=`robot_geom_${serial++}`, common=`name="${name}" pos="${vec(shape.origin.xyz)}" quat="${vec(rpyQuaternion(shape.origin.rpy))}" density="0" group="${visual?0:1}" contype="${visual?0:1}" conaffinity="${visual?0:1}" rgba="${visual?'.7 .72 .75 1':'.22 .55 .7 .25'}"`;
    if(g.type==='mesh'){if(!g.asset)throw Error(`Missing source mesh: ${link}`);const key=JSON.stringify([g.asset,g.scale]);let mesh=meshCache.get(key);if(!mesh){mesh=`robot_mesh_${assets.length}`;meshCache.set(key,mesh);assets.push(`<mesh name="${mesh}" file="${esc(g.asset)}" scale="${vec(g.scale)}"/>`);}return `<geom ${common} type="mesh" mesh="${mesh}"/>`;}
    if(g.type==='box')return `<geom ${common} type="box" size="${vec(g.size.map(x=>x/2))}"/>`;
    if(g.type==='sphere')return `<geom ${common} type="sphere" size="${g.radius}"/>`;
    if(g.type==='cylinder')return `<geom ${common} type="cylinder" size="${g.radius} ${g.length/2}"/>`;
    throw Error(`Unsupported source shape ${g.type}.`);
  }
  function body(name,incoming=null){const l=links.get(name);if(!l)throw Error(`Missing link ${name}`);let xml=`<body name="${esc(name)}" pos="${vec(incoming?.origin.xyz??[0,0,0])}" quat="${vec(rpyQuaternion(incoming?.origin.rpy??[0,0,0]))}">`;
    if(!incoming)xml+='<freejoint name="robot_free_base"/>';
    if(l.inertial){if(!(l.inertial.mass>0))throw Error(`Invalid mass: ${name}`);xml+=`<inertial pos="${vec(l.inertial.origin.xyz)}" mass="${l.inertial.mass}" fullinertia="${vec(rotatedInertia(l.inertial))}"/>`;}
    else if(l.collisions.length||incoming?.type!=='fixed'&&incoming)throw Error(`No source inertia for physical link ${name}`);
    if(incoming&&incoming.type!=='fixed'){const j=incoming;const limited=j.type==='continuous'?'limited="false"':`limited="true" range="${vec([j.limit.lower,j.limit.upper])}"`;xml+=`<joint name="${esc(j.name)}" type="${j.type==='prismatic'?'slide':'hinge'}" axis="${vec(j.axis)}" ${limited} damping="${j.dynamics.damping??0}" frictionloss="${j.dynamics.friction??0}"/>`;jointNames.push(j.name);if(j.mimic){if(!manifest.joints.some(s=>s.name===j.mimic.joint))throw Error(`Unknown mimic source: ${j.name}`);equalities.push(`<joint joint1="${esc(j.name)}" joint2="${esc(j.mimic.joint)}" polycoef="${Number(j.mimic.offset??0)} ${Number(j.mimic.multiplier??1)} 0 0 0"/>`);}else if(j.limit.effort>0)actuators.push(`<motor name="motor_${esc(j.name)}" joint="${esc(j.name)}" ctrllimited="true" ctrlrange="${-j.limit.effort} ${j.limit.effort}"/>`);}
    xml+=l.collisions.map(s=>geom(s,name,false)).join('')+l.visuals.map(s=>geom(s,name,true)).join('');
    for(const j of children.get(name)??[])xml+=body(j.child,j);return xml+'</body>';
  }
  const robot=body(manifest.rootLink),objectZ=task==='transport'?.36:.095;
  const object=task==='transport'?`<geom name="task_object_geom" type="box" size=".14 .18 .28" mass="${mass-.12}" rgba=".65 .4 .2 1"/><geom name="handle_stem" type="box" pos="0 0 .41" size=".0125 .0125 .13" mass="0" rgba=".5 .5 .5 1"/><geom name="handle_grip" type="box" pos="0 0 .55" size=".12 .0125 .0125" mass="0" rgba=".5 .5 .5 1"/>${[-.11,.11].flatMap((x)=>[-.15,.15].map((y,i)=>`<body name="task_wheel_${x<0?'b':'f'}${i}" pos="${x} ${y} -.30"><joint name="task_wheel_joint_${x<0?'b':'f'}${i}" axis="0 1 0" damping=".001"/><geom type="cylinder" size=".06 .022" quat=".70710678 .70710678 0 0" mass=".03" rgba=".2 .2 .2 1"/></body>`)).join('')}`:`<geom name="task_object_geom" type="box" size=".09 .09 .09" mass="${mass}" rgba=".7 .5 .25 1"/>`;
  if(task==='transport'&&mass<=.12)throw Error('Suitcase mass must exceed its wheel mass.');
  const xml=`<mujoco model="physical_${esc(manifest.id)}_${task}"><compiler angle="radian" autolimits="true" inertiafromgeom="auto"/><option timestep="${timestep}" gravity="0 0 -9.81" integrator="implicitfast" iterations="80"/><default><geom friction="${friction} .005 .0001"/></default><asset>${assets.join('')}</asset><worldbody><geom name="floor" type="plane" size="10 10 .1" rgba=".12 .13 .14 1"/>${robot}<body name="task_object" pos="${objectX} ${objectY} ${objectZ}"><freejoint name="object_free"/>${object}</body></worldbody><actuator>${actuators.join('')}</actuator><equality>${equalities.join('')}</equality></mujoco>`;
  return {xml,jointNames,rootLink:manifest.rootLink,method:{robot:'Masses, full inertias, frame transforms, joint and collision geometry copied from the versioned source URDF. No body translation or pose is prescribed during integration.',controller:'Joint targets are a separate experimental controller, not a manufacturer task policy.',contact:'Source mesh collisions use the engine convex hull approximation. Contact material is an experiment input, not a calibrated robot material.'}};
}
