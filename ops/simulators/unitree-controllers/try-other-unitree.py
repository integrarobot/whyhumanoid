"""Transfer tests on exact full source robot variants; actuator control only."""
import argparse,json,time,xml.etree.ElementTree as ET
from pathlib import Path
import mujoco as mj,numpy as np,yaml,torch,onnxruntime as ort
P=Path(__file__).resolve().parents[3];S=P.parents[1]/'outputs/simulators-real-physics-2026-12-02';torch.set_num_threads(1)
def gravity(q):
 w,x,y,z=q;return np.array([2*(-z*x+w*y),-2*(z*y+w*x),1-2*(w*w+z*z)],np.float32)
def run(robot='h1_2',speed=.5,seconds=8,task='walk'):
 
 if task=='transport':
  path=Path(__file__).with_name('unitree_'+robot+'-transport.xml');tree=ET.fromstring(path.read_text());hand=tree.find(".//body[@name='"+('R_hand_base_link' if robot=='h1_2' else 'right_wrist_roll_link')+"']");ET.SubElement(hand,'site',name='palm_tether',pos='0 0 0',size='.01');obj=tree.find(".//body[@name='task_object']");ET.SubElement(obj,'site',name='case_tether',pos='0 0 .55',size='.01');td=ET.SubElement(tree,'tendon');sp=ET.SubElement(td,'spatial',name='physical_strap',stiffness='80',damping='6',springlength='.5',width='.005');ET.SubElement(sp,'site',site='palm_tether');ET.SubElement(sp,'site',site='case_tether');xml=ET.tostring(tree,encoding='unicode').replace('../../../simulators/assets/physical-models/unitree_'+robot,str(P/'simulators/assets/physical-models'/('unitree_'+robot)));m=mj.MjModel.from_xml_string(xml)
 else:m=mj.MjModel.from_xml_path(str(Path(__file__).with_name('unitree_'+robot+'.xml')))
 d=mj.MjData(m);m.opt.timestep=.001
 joints=[int(x) for x in m.actuator_trnid[:,0]];names=[mj.mj_id2name(m,mj.mjtObj.mjOBJ_JOINT,x) for x in joints];qa=m.jnt_qposadr[joints];va=m.jnt_dofadr[joints];n=12 if robot=='h1_2' else 24
 target=np.zeros(m.nu);kp=np.ones(m.nu)*40;kd=np.ones(m.nu)*2
 if robot=='h1_2':
  c=yaml.safe_load((S/'unitree-rl-gym/deploy/deploy_mujoco/configs/h1_2.yaml').read_text());target[:12]=c['default_angles'];
  if task=='transport':target[names.index('right_shoulder_pitch_joint')]=.7
  kp[:12]=c['kps'];kd[:12]=c['kds'];policy=torch.jit.load(str(S/'unitree-rl-gym/deploy/pre_train/h1_2/motion.pt'));default=target[:12].copy();scale=np.ones(12)*.25;obs=np.zeros(47,np.float32)
 else:
  c=yaml.safe_load((S/'r1-spacemit.yaml').read_text())['rl_policy']['onnx_infer']['policies']['motion'];target[:24]=c['rl_default_pos'];kp[:24]=c['kp'];kd[:24]=c['kd'];default=target[:24].copy();scale=np.array(c['action_scale']);policy=ort.InferenceSession(str(S/'r1-spacemit.onnx'),providers=['CPUExecutionProvider']);obs=np.zeros(83,np.float32)
 
 if robot=='r1':m.dof_armature[va[:24]]=.01
 d.qpos[qa]=target;mj.mj_forward(m,d);minz=1e5
 for g in range(m.ngeom):
  b=m.geom_bodyid[g]
  if b==0 or not m.geom_contype[g] or mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY,b)=='task_object':continue
  if m.geom_type[g]==7:
   i=m.geom_dataid[g];v=m.mesh_vert[m.mesh_vertadr[i]:m.mesh_vertadr[i]+m.mesh_vertnum[i]]@d.geom_xmat[g].reshape(3,3).T+d.geom_xpos[g];minz=min(minz,v[:,2].min())
 d.qpos[2]-=minz-.003;mj.mj_forward(m,d);obj=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'task_object');obj0=d.xpos[obj].copy();origin=d.qpos[:3].copy();action=np.zeros(n,np.float32);trace=[];fall=None;start=time.time();nt=.02
 with torch.inference_mode():
  for i in range(round(seconds/.001)):
   d.ctrl[:]=np.clip(kp*(target-d.qpos[qa])-kd*d.qvel[va],m.actuator_ctrlrange[:,0],m.actuator_ctrlrange[:,1]);mj.mj_step(m,d)
   if d.time>=nt-1e-8:
    if robot=='h1_2':
     obs[:3]=d.qvel[3:6]*.25;obs[3:6]=gravity(d.qpos[3:7]);obs[6:9]=[speed*2,0,0];obs[9:21]=d.qpos[qa[:12]]-default;obs[21:33]=d.qvel[va[:12]]*.05;obs[33:45]=action;phase=d.time% .8/.8;obs[-2:]=[np.sin(2*np.pi*phase),np.cos(2*np.pi*phase)];action=policy(torch.from_numpy(obs)[None]).numpy()[0]
    else:
     phase=d.time% .6/.6;obs[:3]=d.qvel[3:6];obs[3:6]=gravity(d.qpos[3:7]);obs[6:9]=[speed,0,0];obs[9:11]=[np.sin(2*np.pi*phase),np.cos(2*np.pi*phase)] if abs(speed)>.1 else [0,0];obs[11:35]=d.qpos[qa[:24]]-default;obs[35:59]=d.qvel[va[:24]];obs[59:83]=action;new=policy.run(None,{'obs':obs[None]})[0][0];action=new
    target[:n]=default+action*scale;nt+=.02
   if i%50==0:trace.append(dict(t=float(d.time),base=d.qpos[:7].tolist(),q=d.qpos.tolist()))
   if d.qpos[2] < (.45 if robot=='r1' else .5):fall=float(d.time);break
 result=dict(task=task,objectTravel=(d.xpos[obj]-obj0).tolist(),objectPosition=d.xpos[obj].tolist(),robot=robot,speed=speed,time=float(d.time),travel=(d.qpos[:3]-origin).tolist(),fallAtS=fall,massKg=sum(x['inertial']['mass']for x in json.loads((P/'simulators/assets/physical-models'/('unitree_'+robot)/'manifest.json').read_text())['links']if x['inertial']),nu=m.nu,trace=trace,wall=time.time()-start);out=S.parent/'simulators-task-controllers-2026-12-02/unitree';out.mkdir(parents=True,exist_ok=True);(out/f'{robot}-policy-{task}-{speed}.json').write_text(json.dumps(result));print({k:v for k,v in result.items() if k!='trace'})
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('robot',choices=['h1_2','r1']);p.add_argument('--speed',type=float,default=.5);p.add_argument('--seconds',type=float,default=8);p.add_argument('--task',default='walk');a=p.parse_args();run(a.robot,a.speed,a.seconds,a.task)
