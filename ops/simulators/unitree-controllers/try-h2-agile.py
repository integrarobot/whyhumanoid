"""CPU MuJoCo experiment: NVIDIA H2 controller on exact local H2 URDF-derived model.
No external forces, mocap, or real-state edits after initialization.
"""
import argparse,json,struct,time,xml.etree.ElementTree as ET
from pathlib import Path
import mujoco as mj,numpy as np,yaml,onnxruntime as ort
P=Path(__file__).resolve().parents[3];S=P.parents[1]/'outputs/simulators-real-physics-2026-12-02/nvidia-agile-h2'

def load(task='walk'):
 if task=='transport':
  path=Path(__file__).with_name('unitree_h2-transport.xml');tree=ET.fromstring(path.read_text());hand=tree.find(".//body[@name='right_hand_link']");ET.SubElement(hand,'site',name='palm_tether',pos='0 0 0',size='.01');obj=tree.find(".//body[@name='task_object']");ET.SubElement(obj,'site',name='case_tether',pos='0 0 .55',size='.01');td=ET.SubElement(tree,'tendon');sp=ET.SubElement(td,'spatial',name='physical_strap',stiffness='80',damping='6',springlength='.5',width='.005');ET.SubElement(sp,'site',site='palm_tether');ET.SubElement(sp,'site',site='case_tether');xml=ET.tostring(tree,encoding='unicode').replace('../../../simulators/assets/physical-models/unitree_h2',str(P/'simulators/assets/physical-models/unitree_h2'));m=mj.MjModel.from_xml_string(xml)
 else:m=mj.MjModel.from_xml_path(str(Path(__file__).with_name('unitree_h2.xml')))
 d=mj.MjData(m)
 c=yaml.safe_load((S/'agile_velocity.yaml').read_text());cfg=c['models']['Velocity-H2-History-v0'];jcfg=c['agile']['articulations']['robot'];names=jcfg['joint_names']
 ids=np.array([mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT,n) for n in names]);qa=m.jnt_qposadr[ids];va=m.jnt_dofadr[ids];d.qpos[qa]=jcfg['default_joint_pos'];mj.mj_forward(m,d)
 minz=1e5
 for g in range(m.ngeom):
  if m.geom_bodyid[g]==0 or m.geom_contype[g]==0 or mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY,m.geom_bodyid[g])=='task_object':continue
  R=d.geom_xmat[g].reshape(3,3);z=d.geom_xpos[g,2]
  if m.geom_type[g]==7:
   i=m.geom_dataid[g];v=m.mesh_vert[m.mesh_vertadr[i]:m.mesh_vertadr[i]+m.mesh_vertnum[i]];minz=min(minz,np.min(z+v@R[2]))
 d.qpos[2]-=minz-.003;mj.mj_forward(m,d)
 b=(S/'agile_velocity_initial_values.safetensors').read_bytes();n=struct.unpack('<Q',b[:8])[0];hdr=json.loads(b[8:8+n]);init={k:np.frombuffer(b[8+n+a['data_offsets'][0]:8+n+a['data_offsets'][1]],dtype=np.float32).reshape(a['shape']).copy() for k,a in hdr.items() if k!='__metadata__'}
 print('initial buffers',list(init));return m,d,c,cfg,jcfg,names,qa,va,init

def run(speed=.25,seconds=8,dt=.001,task='walk'):
 m,d,c,cfg,jcfg,names,qa,va,init=load(task);m.opt.timestep=dt
 net=ort.InferenceSession(str(S/'agile_velocity.onnx'),providers=['CPUExecutionProvider']);feeds={}
 for inp in net.get_inputs():
  if inp.name in init:feeds[inp.name]=init[inp.name].copy()
  else:
   # keys use qualified pipeline prefix
   match=next((v for k,v in init.items() if k.endswith('/'+inp.name)),None);feeds[inp.name]=match.copy() if match is not None else np.zeros(inp.shape,np.float32)
 outnames=[o.name for o in net.get_outputs()];cn=cfg['outputs'][0]['element_names'][0];ci=[names.index(n) for n in cn];targets=np.array(jcfg['default_joint_pos']);kp=np.array(jcfg['default_joint_stiffness']);kd=np.array(jcfg['default_joint_damping']);aid=np.array([list(m.actuator_trnid[:,0]).index(i) for i in m.jnt_bodyid*0]) if False else np.array([list(m.actuator_trnid[:,0]).index(mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT,n)) for n in names]);caps=m.actuator_ctrlrange[aid,1]
 if task=='transport':d.qpos[qa]=targets;mj.mj_forward(m,d)
 obj=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'task_object');object_origin=d.xpos[obj].copy();t=time.time();trace=[];fall=None;origin=d.qpos[:3].copy();nt=0
 for step in range(round(seconds/dt)):
  if step*dt>=nt-1e-8:
   feeds.update(robot_root_ang_vel_b=d.qvel[3:6].astype(np.float32)[None],robot_root_quat_w=d.qpos[[4,5,6,3]].astype(np.float32)[None],base_velocity=np.array([[speed,0,0]],np.float32),robot_joint_pos=d.qpos[qa].astype(np.float32)[None],robot_joint_vel=d.qvel[va].astype(np.float32)[None]);out=dict(zip(outnames,net.run(None,feeds)));targets[ci]=out['joint_pos'][0];kp[ci]=out['joint_pos_kp_gains'][0];kd[ci]=out['joint_pos_kd_gains'][0]
   for k,v in out.items():
    n=k.replace('_out','_in')
    if n in feeds:feeds[n]=v
   nt+=.02
  d.ctrl[aid]=np.clip(kp*(targets-d.qpos[qa])-kd*d.qvel[va],-caps,caps)
  mj.mj_step(m,d)
  if step%100==0:trace.append({'t':float(d.time),'p':d.qpos[:7].tolist(),'q':d.qpos[qa].tolist(),'object':d.xpos[obj].tolist()})
  if d.qpos[2]<.4:fall=float(d.time);break
 result=dict(task=task,objectTravel=(d.xpos[obj]-object_origin).tolist(),objectPosition=d.xpos[obj].tolist(),objectQuaternionWxyz=d.xquat[obj].tolist(),objectTiltDeg=float(np.arccos(np.clip(1-2*(d.xquat[obj,1]**2+d.xquat[obj,2]**2),-1,1))*180/np.pi),controller='NVIDIA H2 Plus Agile transferred to local H2',speed=speed,dt=dt,time=float(d.time),fallAtS=fall,displacement=(d.qpos[:3]-origin).tolist(),trace=trace,wall=time.time()-t)
 out=P.parents[1]/'outputs/simulators-task-controllers-2026-12-02/unitree';out.mkdir(parents=True,exist_ok=True);(out/f'h2-agile-{task}-{speed}-{dt}.json').write_text(json.dumps(result,indent=2));print({k:v for k,v in result.items() if k!='trace'})
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--speed',type=float,default=.25);p.add_argument('--seconds',type=float,default=8);p.add_argument('--dt',type=float,default=.001);p.add_argument('--task',default='walk');a=p.parse_args();run(a.speed,a.seconds,a.dt,a.task)
