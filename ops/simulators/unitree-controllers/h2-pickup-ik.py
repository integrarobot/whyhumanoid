"""Scratch whole-body inverse kinematics and torque-only MuJoCo experiment."""
import argparse,json,time,sys,xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np,mujoco as mj
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation
from importlib.machinery import SourceFileLoader
ag=SourceFileLoader('agile',str(Path(__file__).with_name('try-h2-agile.py'))).load_module();P=ag.P

def plan(z=.16,comx=.055):
 m,d,c,cfg,jcfg,names,qa,va,init=ag.load();root=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'pelvis');hand=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'right_hand_link');feet=[mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,s+'_ankle_pitch_link') for s in ['left','right']];fixed=[d.xpos[f].copy() for f in feet];rot=[d.xmat[f].copy() for f in feet];start=d.qpos.copy();h0=d.xpos[hand].copy();xy=np.array([comx,0.]);indices=np.r_[np.arange(3),qa];lower=np.r_[[-.3,-.25,.25],m.jnt_range[[mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT,n) for n in names],0]];upper=np.r_[[.6,.25,1.2],m.jnt_range[[mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT,n) for n in names],1]]
 refs=[];x=np.clip(start[indices],lower+1e-6,upper-1e-6)
 for phase in np.linspace(0,1,71):
  target=h0*(1-phase)+np.array([.35,-.22,z])*phase
  def residual(x):
   d.qpos[indices]=x;mj.mj_forward(m,d);r=[]
   for f,p,R in zip(feet,fixed,rot):r.extend((d.xpos[f]-p)*25);r.extend((d.xmat[f]-R)*3)
   r.extend((d.subtree_com[root,:2]-xy)*15);r.extend((d.xpos[hand]-target)*12);r.extend((x-start[indices])*.012)
   return r
  sol=least_squares(residual,x,bounds=(lower,upper),max_nfev=100,ftol=1e-8,xtol=1e-8);x=sol.x;residual(x);refs.append(d.qpos.copy())
  if len(refs)%10==1:print('plan',round(phase,2),'hand',d.xpos[hand].round(3),'COM',d.subtree_com[root].round(3),'base',d.qpos[:3].round(3),'err',np.linalg.norm(d.xpos[hand]-target))
 out=P.parents[1]/'outputs/simulators-task-controllers-2026-12-02/unitree';out.mkdir(parents=True,exist_ok=True);(out/'h2-pickup-plan.json').write_text(json.dumps({'names':names,'refs':[q.tolist() for q in refs],'handGoal':[.35,-.22,z],'comGoal':xy.tolist()}));return m,d,refs

def run(seconds=16):
 m,d,_,_,_,names,qa,va,_=ag.load();tree=ET.fromstring(Path(__file__).with_name('unitree_h2.xml').read_text());objnode=tree.find(".//body[@name='task_object']");objnode.set('pos','.36 -.4 .095');eq=tree.find('equality');ET.SubElement(eq,'weld',name='contact_grasp',body1='right_hand_link',body2='task_object',anchor='0 0 0',active='false',solref='.015 1');m=mj.MjModel.from_xml_string(ET.tostring(tree,encoding='unicode').replace('../../../simulators/assets/physical-models/unitree_h2',str(P/'simulators/assets/physical-models/unitree_h2')));d=mj.MjData(m);d.qpos[:]=np.array(json.loads((P.parents[1]/'outputs/simulators-task-controllers-2026-12-02/unitree/h2-pickup-plan.json').read_text())['refs'][0]);oj=mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT,'object_free');d.qpos[m.jnt_qposadr[oj]:m.jnt_qposadr[oj]+3]=[.36,-.4,.095];mj.mj_forward(m,d)
 refs=np.array(json.loads((P.parents[1]/'outputs/simulators-task-controllers-2026-12-02/unitree/h2-pickup-plan.json').read_text())['refs']);r0=refs[0].copy();root=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'pelvis');hand=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'right_hand_link');obj=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'task_object');eqid=mj.mj_name2id(m,mj.mjtObj.mjOBJ_EQUALITY,'contact_grasp');engaged=False;maxlift=0.;initialz=d.xpos[obj,2];grasp_at=None;maxforce=0.;joints=[]
 for a in range(m.nu):
  j=m.actuator_trnid[a,0];n=mj.mj_id2name(m,mj.mjtObj.mjOBJ_JOINT,j);joints.append((a,int(m.jnt_qposadr[j]),int(m.jnt_dofadr[j]),n))
 Kp=np.zeros(m.nv);Kd=np.zeros(m.nv)
 for a,q,v,n in joints:Kp[v]=500 if any(s in n for s in ['hip','knee','ankle','waist']) else 150;Kd[v]=30 if Kp[v]==500 else 10
 foot_ids=[mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,s+'_ankle_pitch_link') for s in ['left','right']];J=np.zeros((24,m.nv));jp=np.zeros((3,m.nv));jr=jp.copy();prev_com=d.subtree_com[root].copy();M=np.zeros((m.nv,m.nv));trace=[];fall=None;start=time.time();dt=m.opt.timestep
 for step in range(round(seconds/dt)):
  t=d.time;u=np.clip((t-2)/4,0,1) if t<7 else 1-np.clip((t-7)/5,0,1);u=u*u*(3-2*u);f=u*(len(refs)-1);i=min(int(f),len(refs)-2);ref=refs[i]*(1-(f-i))+refs[i+1]*(f-i);delta=np.zeros(m.nv);com=d.subtree_com[root].copy();cv=(com-prev_com)/dt;prev_com=com;balance=np.clip(2*(com[:2]-np.array([.055,0]))+.6*cv[:2],-.3,.3)
  for a,q,v,n in joints:delta[v]=ref[q]-d.qpos[q]+(balance[0] if 'ankle_pitch' in n else -balance[1] if 'ankle_roll' in n else 0)
  mj.mj_fullM(m,d,M);G=np.zeros(m.nv)
  for fi,b in enumerate(foot_ids):
   for pi,(xx,yy) in enumerate([(-.07,.008),(-.07,.065),(.15,.008),(.15,.065)]):
    local=np.array([xx,yy if fi==0 else -yy,-.0543]);point=d.xpos[b]+d.xmat[b].reshape(3,3)@local;mj.mj_jac(m,d,jp,jr,point,b);J[fi*12+pi*3:fi*12+pi*3+3]=jp
  forces=np.linalg.lstsq(J.T[:6],d.qfrc_bias[:6],rcond=1e-6)[0];support=J.T@forces
  for a,q,v,n in joints:G[v]=d.qfrc_bias[v]-support[v]
  p=Kp*(delta-dt*d.qvel);v=-Kd*d.qvel;accel=np.linalg.solve(M+np.diag(Kd*dt),-d.qfrc_bias+p+v+G+d.qfrc_constraint);tau=p+v-Kd*accel*dt+G
  for a,q,v,n in joints:d.ctrl[a]=np.clip(tau[v],*m.actuator_ctrlrange[a])
  if not engaged and 6.15<t<7.2:
   for contact in d.contact:
    bodies={int(m.geom_bodyid[contact.geom1]),int(m.geom_bodyid[contact.geom2])}
    if bodies=={hand,obj}:
     point=contact.pos.copy();m.eq_data[eqid,3:6]=d.xmat[hand].reshape(3,3).T@(d.xpos[obj]-d.xpos[hand]);rr=Rotation.from_matrix(d.xmat[hand].reshape(3,3).T@d.xmat[obj].reshape(3,3)).as_quat();m.eq_data[eqid,6:10]=rr[[3,0,1,2]];d.eq_active[eqid]=1;engaged=True;grasp_at=float(t);print('REAL CONTACT GRASP',t,point);break
  mj.mj_step(m,d);maxlift=max(maxlift,float(d.xpos[obj,2]-initialz))
  if engaged:
   ef=[i for i in range(d.nefc) if d.efc_type[i]==mj.mjtConstraint.mjCNSTR_EQUALITY and d.efc_id[i]==eqid];force=float(np.linalg.norm(d.efc_force[ef]));maxforce=max(maxforce,force)
   if force>80:engaged=False;d.eq_active[eqid]=0;print('GRIP RELEASE',t,force)
  if step%50==0:trace.append(dict(t=float(d.time),base=d.qpos[:3].tolist(),hand=d.xpos[hand].tolist(),com=d.subtree_com[root].tolist(),q=d.qpos.tolist(),object=d.xpos[obj].tolist(),engaged=engaged))
  if d.qpos[2]<.25:fall=float(d.time);break
 result=dict(maximumLiftM=maxlift,graspAtS=grasp_at,graspEngaged=engaged,maxGraspForceN=maxforce,objectPosition=d.xpos[obj].tolist(),seconds=float(d.time),fallAtS=fall,hand=d.xpos[hand].tolist(),com=d.subtree_com[root].tolist(),base=d.qpos[:3].tolist(),trace=trace,wall=time.time()-start);(P.parents[1]/'outputs/simulators-task-controllers-2026-12-02/unitree/h2-pickup-ik-run.json').write_text(json.dumps(result));print({k:v for k,v in result.items() if k!='trace'})
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--run',action='store_true');p.add_argument('--z',type=float,default=.16);p.add_argument('--comx',type=float,default=.055);a=p.parse_args();run() if a.run else plan(a.z,a.comx)
