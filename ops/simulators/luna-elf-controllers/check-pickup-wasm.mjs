import{controlOutputFile}from'./paths.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {readNativeContacts} from '../../../simulators/assets/physical-task-tools.js';
import {loadEngine} from '../../../simulators/assets/engine-loader.js';
import {physicalMJCF} from '../../../simulators/assets/physical-model-mjcf.js';
import {createLunaElfTaskController} from '../../../simulators/assets/physical-luna-elf-control.js';
const root=new URL('../../../',import.meta.url),read=(p)=>readFileSync(new URL(p,root));
const robotId=process.argv[2]??'limx_luna',spec=JSON.parse(read('simulators/assets/physical-luna-elf-control/'+(robotId==='limx_luna'?'luna':'elf2')+'-pickup.json')); const manifest=JSON.parse(read('simulators/assets/physical-models/'+robotId+'/manifest.json')); const handName=spec.handBody;
const engine=await loadEngine(),base='/luna-control';engine.FS.mkdirTree(base);
for(const a of manifest.assets.filter(a=>/\.(stl|obj|png|jpg|msh)$/i.test(a.path))){const p=base+'/'+a.path;engine.FS.mkdirTree(p.slice(0,p.lastIndexOf('/')));engine.FS.writeFile(p,new Uint8Array(read(a.url.slice(1))));}
const xml=physicalMJCF(manifest,{task:'pickup',mass:.6,friction:.8,objectX:.36,objectY:-.4}).xml.replace('<equality>','<equality><weld name="contact_grasp" body1="'+handName+'" body2="task_object" active="false" solref=".015 1"/>');const excluded=spec.collisionProfile?.exclude??[];const scene=excluded.length?xml.replace('<actuator>','<contact>'+excluded.map(([a,b])=>`<exclude body1="${a}" body2="${b}"/>`).join('')+'</contact><actuator>'):xml;engine.FS.writeFile(base+'/world.xml',scene);const model=engine.MjModel.from_xml_path(base+'/world.xml'),data=new engine.MjData(model);
const body=(n)=>engine.mj_name2id(model,engine.mjtObj.mjOBJ_BODY.value,n),robot=body(manifest.rootLink),hand=body(handName),object=body('task_object'),eq=engine.mj_name2id(model,engine.mjtObj.mjOBJ_EQUALITY.value,'contact_grasp');
engine.mj_forward(model,data);let minimum=Infinity;const names=new Set(manifest.links.map(l=>l.name));
for(let g=0;g<model.ngeom;g++){if(!model.geom_contype[g]||!names.has(engine.mj_id2name(model,engine.mjtObj.mjOBJ_BODY.value,model.geom_bodyid[g])))continue;const z=data.geom_xpos[g*3+2],R=data.geom_xmat.subarray(g*9,g*9+9),type=model.geom_type[g];if(type===7){const id=model.geom_dataid[g],va=model.mesh_vertadr[id]*3,vn=model.mesh_vertnum[id]*3;for(let v=va;v<va+vn;v+=3)minimum=Math.min(minimum,z+R[6]*model.mesh_vert[v]+R[7]*model.mesh_vert[v+1]+R[8]*model.mesh_vert[v+2]);}else if(type===6)minimum=Math.min(minimum,z-Math.abs(R[6])*model.geom_size[g*3]-Math.abs(R[7])*model.geom_size[g*3+1]-Math.abs(R[8])*model.geom_size[g*3+2]);else minimum=Math.min(minimum,z-model.geom_rbound[g]);}
data.qpos[2]+=-minimum+.003;engine.mj_forward(model,data);
const controller=await createLunaElfTaskController({engine,model,data,robotId,manifest,fetchAsset:async(url)=>new Response(readFileSync(url))});
const qmul=([w,x,y,z],[v,a,b,c])=>[w*v-x*a-y*b-z*c,w*a+x*v+y*c-z*b,w*b-x*c+y*v+z*a,w*c+x*b-y*a+z*v];
const startZ=data.xpos[object*3+2],trace=[],caps=controller.joints;let lift=0,graspAtS=null,engaged=false,maxGrip=0,maxTorque=0,fallAtS=null,contactSeen=false,holdStart=null,heldAbove30Seconds=0;
try{
for(let step=0;step<Math.round(spec.timing.duration/.002);step++){
 const c=controller.update();maxTorque=Math.max(maxTorque,c.maximumTorqueNm);
 for(const j of caps)if(data.ctrl[j.actuator]<j.force[0]-1e-8||data.ctrl[j.actuator]>j.force[1]+1e-8)throw Error('Source effort cap exceeded');
 if(graspAtS===null&&data.time>2)for(const {a,b} of readNativeContacts(model,data)){if(!((a===hand&&b===object)||(a===object&&b===hand)))continue;contactSeen=true;const R=data.xmat.subarray(hand*9,hand*9+9),delta=[0,1,2].map(j=>data.xpos[object*3+j]-data.xpos[hand*3+j]);for(let j=0;j<3;j++)model.eq_data[eq*11+3+j]=R[j]*delta[0]+R[3+j]*delta[1]+R[6+j]*delta[2];const qh=Array.from(data.xquat.subarray(hand*4,hand*4+4));qh[1]*=-1;qh[2]*=-1;qh[3]*=-1;model.eq_data.set(qmul(qh,Array.from(data.xquat.subarray(object*4,object*4+4))),eq*11+6);data.eq_active[eq]=1;engaged=true;graspAtS=data.time;break;}
 engine.mj_step(model,data);lift=Math.max(lift,data.xpos[object*3+2]-startZ);if(data.xpos[object*3+2]-startZ>.3){holdStart??=data.time;heldAbove30Seconds=data.time-holdStart;}else{holdStart=null;heldAbove30Seconds=0;}
 if(engaged){const forces=[];for(let i=0;i<data.nefc;i++)if(data.efc_type[i]===engine.mjtConstraint.mjCNSTR_EQUALITY.value&&data.efc_id[i]===eq)forces.push(data.efc_force[i]);const force=Math.hypot(...forces.slice(0,3));maxGrip=Math.max(maxGrip,force);if(force>80){data.eq_active[eq]=0;engaged=false;}}
 if(!Array.from(data.qpos).every(Number.isFinite)||!Array.from(data.qvel).every(Number.isFinite))throw Error('Non-finite physical state');
 if(step%50===0)trace.push({time:data.time,base:Array.from(data.xpos.subarray(robot*3,robot*3+3)),object:Array.from(data.xpos.subarray(object*3,object*3+3)),qpos:Array.from(data.qpos),graspEngaged:engaged});
 if(data.xpos[robot*3+2]<.15||data.xmat[robot*9+8]<Math.cos(1.5)){fallAtS=data.time;break;}
}
const result={engine:'MuJoCo '+engine.mj_versionString()+' WebAssembly',robot:robotId,time:data.time,maximumLiftM:lift,heldAbove30Seconds,physicalContactSeen:contactSeen,graspAtS,graspEngaged:engaged,maximumGripForceN:maxGrip,maximumMotorTorqueNm:maxTorque,fallAtS,passed:lift>.3&&heldAbove30Seconds>=2&&contactSeen&&fallAtS===null&&engaged,scope:'Experimental source controller and explicit ideal contact-activated rigid grip, not a hardware validation.',trace};writeFileSync(controlOutputFile(robotId+'-wasm-pickup.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({...result,trace:undefined}));if(!result.passed)process.exitCode=1;
}finally{controller.dispose();data.delete();model.delete();}
