import {readFileSync} from 'node:fs';
import {createMujocoPhysicalWorld} from '../../simulators/assets/physical-engines/mujoco.js';
const root=new URL('../../',import.meta.url);
const id=process.argv[2];
if(!['unitree_h2','unitree_r1','limx_luna','bxi_elf2','unitree_h1_2'].includes(id))throw new Error('Choose an audited source model.');
const read=(path)=>readFileSync(new URL(path,root));
const manifest=JSON.parse(read(`simulators/assets/physical-models/${id}/manifest.json`));
const world=await createMujocoPhysicalWorld({manifest,settings:{task:'pickup',mass:.6},fetchAsset:async(url)=>new Response(read(new URL(url,'https://local.invalid').pathname.slice(1)))});
try{console.log(JSON.stringify({id,massKg:world.snapshot().robot.massKg,motors:world.model.nu,equalities:world.model.neq,mocap:world.model.nmocap,freeRoot:/<freejoint name="robot_free_base"/.test(world.xml)}));}finally{world.dispose();}
