import {loadBullet,loadCollisionVertices,loadVisualMeshes} from './bullet-loader.js?v=task-controllers-20261202';
import {createBulletWorld} from './bullet-runtime.js?v=task-controllers-20261202';
import {compilePhysicalModel,origin,identity,compose,inverse,qrotate,scale,unit,point} from './bullet-math.js?v=task-controllers-20261202';

export function initializeBulletJointPose(manifest,positions={}) {
  return {...manifest,joints:manifest.joints.map((j)=>{
    if(j.type==='fixed'||positions[j.name]===undefined)return j;
    let value=Number(positions[j.name]);if(!Number.isFinite(value))throw new Error(`Invalid initial joint pose: ${j.name}`);
    if(j.type!=='continuous'){if(!Number.isFinite(j.limit?.lower)||!Number.isFinite(j.limit?.upper))throw new Error(`Missing initial joint limits ${j.name}`);value=Math.max(j.limit.lower,Math.min(j.limit.upper,value));}
    const theta=value-(j.referencePosition??0),axis=unit(j.axis),pivot=origin(j.childOrigin),p=origin(j.origin);
    const motion=j.type==='prismatic'?{position:scale(axis,theta),quaternion:[0,0,0,1]}:{position:[0,0,0],quaternion:[...scale(axis,Math.sin(theta/2)),Math.cos(theta/2)]};
    const next=compose(p,compose(pivot,compose(motion,inverse(pivot))));
    return {...j,referencePosition:value,origin:{xyz:next.position,quaternion:next.quaternion}};
  })};
}
export function minimumCollisionHeight(manifest,meshVertices,basePose=identity()) {
  const c=compilePhysicalModel(manifest),groups=new Map(c.clusters.map((g)=>[g.name,g]));let minimum=Infinity;
  for(const l of manifest.links){const f=c.linkFrames.get(l.name),base=compose(basePose,compose(groups.get(f.group).zeroPose,f.pose));
    for(const item of l.collisions??[]){const t=compose(base,origin(item.origin)),g=item.geometry;
      if(g.type==='mesh'){
        const key=g.vertexData?.url??g.vertexData?.path,v=g.vertices??meshVertices.get(key),s=g.scale??[1,1,1];if(!v)throw new Error(`Missing floor-placement vertices ${key}`);
        for(let i=0;i<v.length;i+=3)minimum=Math.min(minimum,point(t,[v[i]*s[0],v[i+1]*s[1],v[i+2]*s[2]])[2]);
      }else if(g.type==='box'){const axes=[[1,0,0],[0,1,0],[0,0,1]].map((a)=>qrotate(t.quaternion,a));minimum=Math.min(minimum,t.position[2]-g.size.reduce((s,v,i)=>s+Math.abs(axes[i][2])*v/2,0));}
      else if(g.type==='sphere')minimum=Math.min(minimum,t.position[2]-g.radius);
      else if(g.type==='capsule')minimum=Math.min(minimum,t.position[2]-g.radius-Math.abs(qrotate(t.quaternion,[0,0,1])[2])*g.length/2);
      else if(g.type==='cylinder'){const z=Math.abs(qrotate(t.quaternion,[0,0,1])[2]);minimum=Math.min(minimum,t.position[2]-g.radius*Math.sqrt(Math.max(0,1-z*z))-g.length*z/2);}
      else throw new Error(`Unsupported floor-placement shape ${g.type}`);
    }
  }
  if(!Number.isFinite(minimum))throw new Error('The physical model has no reviewed floor-contact geometry.');return minimum;
}

// Matches createMujocoPhysicalWorld's high-level step and renderer contract.
export async function createBulletPhysicalWorld({manifest,settings={},fetchAsset=fetch,progress=()=>{},ammo=null}) {
  progress('Loading Bullet WebAssembly');const A=ammo??await loadBullet(),posed=initializeBulletJointPose(manifest,settings.initialJointPositions??{});
  progress('Loading source collision geometry');const meshVertices=await loadCollisionVertices(posed,{fetchFile:fetchAsset});
  progress('Loading original visual meshes');const visualMeshes=await loadVisualMeshes(posed,{fetchFile:fetchAsset});
  let basePose=origin(settings.basePose??posed.initialBasePose??identity());
  if(!settings.basePose){const bottom=minimumCollisionHeight(posed,meshVertices,basePose);basePose={...basePose,position:[basePose.position[0],basePose.position[1],basePose.position[2]-bottom+.003]};}
  const rt=createBulletWorld(A,posed,{basePose,meshVertices,visualMeshes,friction:settings.friction??.6,collisionMargin:.001,selfCollision:settings.selfCollision!==false,task:settings.task??'pickup',parameters:settings});
  const handLink=posed.links.find((l)=>/right_rubber_hand|right_hand|R_hand|r_hand/.test(l.name))?.name??posed.links.find((l)=>/right_wrist_yaw_link/.test(l.name))?.name;
  return {engine:rt.engine,manifest:posed,geometry:rt.geometry,timestep:.002,snapshot:rt.snapshot,method:rt.modelInfo,native:rt,
    step({targets={},kp=60,kd=3,grasp=false,gripForce=60}={}){
      rt.setGrasp(handLink?{enabled:grasp,robotLink:handLink,robotPoint:settings.robotGraspPoint??[0,0,0],objectPoint:settings.objectGraspPoint??(settings.task==='transport'?[0,0,.55]:[0,0,0]),maxDistance:.16,kp:200,kd:12,maxForce:gripForce}:null);
      const jointTargets=Object.fromEntries(posed.joints.filter(j=>j.type!=='fixed').map((j)=>[j.name,{position:targets[j.name]??j.referencePosition??0,kp,kd}]));
      return rt.step(.002,jointTargets);
    },dispose:rt.dispose};
}
