"""Pinned native policy adapters; only bounded motor torques, no integration mutation."""
from pathlib import Path
import numpy as np,mujoco as mj,torch,yaml,onnxruntime as ort
P=Path(__file__).resolve().parents[3];S=P.parents[1]/'outputs/simulators-real-physics-2026-12-02';torch.set_num_threads(1)
def gravity(q):
 w,x,y,z=q;return np.array([2*(-z*x+w*y),-2*(z*y+w*x),1-2*(w*w+z*z)],np.float32)
class Walker:
 def __init__(self,m,d,robot):
  self.m=m;self.d=d;self.robot=robot;self.jids=m.actuator_trnid[:,0];self.qa=m.jnt_qposadr[self.jids];self.va=m.jnt_dofadr[self.jids];self.names=[mj.mj_id2name(m,mj.mjtObj.mjOBJ_JOINT,int(i))for i in self.jids];self.n=12 if robot=='h1_2'else 24;self.target=np.zeros(m.nu);self.kp=np.ones(m.nu)*40;self.kd=np.ones(m.nu)*2
  if robot=='h1_2':
   c=yaml.safe_load((S/'unitree-rl-gym/deploy/deploy_mujoco/configs/h1_2.yaml').read_text());self.target[:12]=c['default_angles'];self.kp[:12]=c['kps'];self.kd[:12]=c['kds'];self.net=torch.jit.load(str(S/'unitree-rl-gym/deploy/pre_train/h1_2/motion.pt'));self.scale=np.ones(12)*.25;self.obs=np.zeros(47,np.float32)
  else:
   c=yaml.safe_load((S/'r1-spacemit.yaml').read_text())['rl_policy']['onnx_infer']['policies']['motion'];self.target[:24]=c['rl_default_pos'];self.kp[:24]=c['kp'];self.kd[:24]=c['kd'];self.scale=np.array(c['action_scale']);self.net=ort.InferenceSession(str(S/'r1-spacemit.onnx'),providers=['CPUExecutionProvider']);self.obs=np.zeros(83,np.float32)
  self.default=self.target[:self.n].copy();self.action=np.zeros(self.n,np.float32);self.next=.02
 def update(self,speed):
  d=self.d;obs=self.obs;n=self.n
  if d.time>=self.next-1e-8:
   if self.robot=='h1_2':
    obs[:3]=d.qvel[3:6]*.25;obs[3:6]=gravity(d.qpos[3:7]);obs[6:9]=[speed*2,0,0];obs[9:21]=d.qpos[self.qa[:12]]-self.default;obs[21:33]=d.qvel[self.va[:12]]*.05;obs[33:45]=self.action;phase=d.time%.8/.8;obs[-2:]=[np.sin(2*np.pi*phase),np.cos(2*np.pi*phase)]
    with torch.inference_mode():self.action=self.net(torch.from_numpy(obs)[None]).numpy()[0]
   else:
    phase=d.time%.6/.6;obs[:3]=d.qvel[3:6];obs[3:6]=gravity(d.qpos[3:7]);obs[6:9]=[speed,0,0];obs[9:11]=[np.sin(2*np.pi*phase),np.cos(2*np.pi*phase)]if abs(speed)>.1 else[0,0];obs[11:35]=d.qpos[self.qa[:24]]-self.default;obs[35:59]=d.qvel[self.va[:24]];obs[59:83]=self.action;self.action=self.net.run(None,{'obs':obs[None]})[0][0]
   self.target[:n]=self.default+self.action*self.scale;self.next+=.02
  return np.clip(self.kp*(self.target-d.qpos[self.qa])-self.kd*d.qvel[self.va],self.m.actuator_ctrlrange[:,0],self.m.actuator_ctrlrange[:,1])
