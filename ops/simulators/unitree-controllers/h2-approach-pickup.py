"""Whole trial: actual neural walking, then torque-only crouch/grasp/lift.
Scratch IK never writes the integration state. Source H2 has no actuated fingers:
contact-gated native weld is the explicitly idealized gripper.
"""
import argparse,json,time,xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np,mujoco as mj,onnxruntime as ort
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation
from importlib.machinery import SourceFileLoader
ag=SourceFileLoader('agile',str(Path(__file__).with_name('try-h2-agile.py'))).load_module();P=ag.P;OUT=P.parents[1]/'outputs/simulators-task-controllers-2026-12-02/unitree'
def nnload():
 m,d,c,cfg,jcfg,names,qa,va,init=ag.load();net=ort.InferenceSession(str(ag.S/'agile_velocity.onnx'),providers=['CPUExecutionProvider']);feeds={k.split('/')[-1]:v.copy() for k,v in init.items()};return net,feeds,cfg,jcfg,names,qa,va

def policy_step(m,d,net,feeds,cfg,jcfg,names,qa,va,command):
 feeds.update(robot_root_ang_vel_b=d.qvel[3:6].astype(np.float32)[None],robot_root_quat_w=d.qpos[[4,5,6,3]].astype(np.float32)[None],base_velocity=np.array([[command,0,0]],np.float32),robot_joint_pos=d.qpos[qa].astype(np.float32)[None],robot_joint_vel=d.qvel[va].astype(np.float32)[None]);out=dict(zip([o.name for o in net.get_outputs()],net.run(None,feeds)));target=np.array(jcfg['default_joint_pos']);kp=np.array(jcfg['default_joint_stiffness']);kd=np.array(jcfg['default_joint_damping']);ci=[names.index(n) for n in cfg['outputs'][0]['element_names'][0]];target[ci]=out['joint_pos'][0];kp[ci]=out['joint_pos_kp_gains'][0];kd[ci]=out['joint_pos_kd_gains'][0]
 for k in list(feeds):
  if k.endswith('_in'):feeds[k]=out[k.replace('_in','_out')]
 return target,kp,kd

def walking_seed():
 m,d,c,cfg,jcfg,names,qa,va,_=ag.load();net,feeds,*_=nnload();aid=np.array([list(m.actuator_trnid[:,0]).index(mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT,n)) for n in names]);caps=m.actuator_ctrlrange[aid,1]
 for step in range(3000):
  if step%20==0:target,kp,kd=policy_step(m,d,net,feeds,cfg,jcfg,names,qa,va,.5 if step<2000 else 0)
  d.ctrl[aid]=np.clip(kp*(target-d.qpos[qa])-kd*d.qvel[va],-caps,caps);mj.mj_step(m,d)
 np.savez(OUT/'h2-approach-seed.npz',qpos=d.qpos,qvel=d.qvel);print('seedbase',d.qpos[:7],'feetcom',d.subtree_com[1]);return m,d,names,qa

def plan():
 m,d,names,qa=walking_seed();root=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'pelvis');hand=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'right_hand_link');feet=[mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,s+'_ankle_pitch_link') for s in ['left','right']];fixed=[d.xpos[f].copy() for f in feet];rot=[d.xmat[f].copy() for f in feet];start=d.qpos.copy();h0=d.xpos[hand].copy();xy=d.subtree_com[root,:2].copy();goal=np.array([xy[0]+.295,xy[1]-.22,.16]);indices=np.r_[np.arange(3),qa];ids=[mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT,n) for n in names];lower=np.r_[[start[0]-.5,start[1]-.3,.25],m.jnt_range[ids,0]];upper=np.r_[[start[0]+.5,start[1]+.3,1.2],m.jnt_range[ids,1]];refs=[];x=np.clip(start[indices],lower+1e-6,upper-1e-6)
 for phase in np.linspace(0,1,71):
  target=h0*(1-phase)+goal*phase
  def residual(x):
   d.qpos[indices]=x;mj.mj_forward(m,d);r=[]
   for f,p,R in zip(feet,fixed,rot):r.extend((d.xpos[f]-p)*25);r.extend((d.xmat[f]-R)*3)
   r.extend((d.subtree_com[root,:2]-xy)*15);r.extend((d.xpos[hand]-target)*12);r.extend((x-start[indices])*.012);return r
  sol=least_squares(residual,x,bounds=(lower,upper),max_nfev=100,ftol=1e-8,xtol=1e-8);x=sol.x;residual(x);refs.append(d.qpos.copy())
  if len(refs)%10==1:print('plan',phase,d.xpos[hand],d.qpos[:3],np.linalg.norm(d.xpos[hand]-target))
 (OUT/'h2-approach-plan.json').write_text(json.dumps({'refs':[q.tolist()for q in refs],'comGoal':xy.tolist(),'objectPosition':[xy[0]+.305,xy[1]-.4,.095],'handGoal':goal.tolist()}))

def run():
 cfgplan=json.loads((OUT/'h2-approach-plan.json').read_text());seed=np.load(OUT/'h2-approach-seed.npz');refs=np.array(cfgplan['refs']);comgoal=np.array(cfgplan['comGoal']);objp=cfgplan['objectPosition'];m,d,c,cfg,jcfg,names,qa,va,_=ag.load();tree=ET.fromstring(Path(__file__).with_name('unitree_h2.xml').read_text());tree.find(".//body[@name='task_object']").set('pos',' '.join(map(str,objp)));ET.SubElement(tree.find('equality'),'weld',name='contact_grasp',body1='right_hand_link',body2='task_object',active='false',solref='.015 1');m=mj.MjModel.from_xml_string(ET.tostring(tree,encoding='unicode').replace('../../../simulators/assets/physical-models/unitree_h2',str(P/'simulators/assets/physical-models/unitree_h2')));d0=d.qpos.copy();m.opt.timestep=.001;d=mj.MjData(m);d.qpos[:]=d0;oj=mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT,'object_free');d.qpos[m.jnt_qposadr[oj]:m.jnt_qposadr[oj]+3]=objp;mj.mj_forward(m,d)
 net,feeds,*_=nnload();aid=np.array([list(m.actuator_trnid[:,0]).index(mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT,n)) for n in names]);caps=m.actuator_ctrlrange[aid,1];root=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'pelvis');hand=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'right_hand_link');obj=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'task_object');eqid=mj.mj_name2id(m,mj.mjtObj.mjOBJ_EQUALITY,'contact_grasp');engaged=False;maxlift=0.;initialz=d.xpos[obj,2];grasp_at=None;maxforce=0.;maxmoment=0.;joints=[]
 for a in range(m.nu):
  j=m.actuator_trnid[a,0];n=mj.mj_id2name(m,mj.mjtObj.mjOBJ_JOINT,j);joints.append((a,int(m.jnt_qposadr[j]),int(m.jnt_dofadr[j]),n))
 Kp=np.zeros(m.nv);Kd=np.zeros(m.nv)
 for a,q,v,n in joints:Kp[v]=500 if any(s in n for s in ['hip','knee','ankle','waist']) else 150;Kd[v]=30 if Kp[v]==500 else 10
 feet=[mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,s+'_ankle_pitch_link')for s in ['left','right']];J=np.zeros((24,m.nv));jp=np.zeros((3,m.nv));jr=jp.copy();M=np.zeros((m.nv,m.nv));trace=[];fall=None;start=time.time();dt=.001;prevcom=None;floorbodies=set();maxvel=np.zeros(m.nu);maxtorque=np.zeros(m.nu)
 for step in range(20000):
  t=d.time
  if step<3000:
   if step%20==0:target,kp,kd=policy_step(m,d,net,feeds,cfg,jcfg,names,qa,va,.5 if step<2000 else 0)
   d.ctrl[aid]=np.clip(kp*(target-d.qpos[qa])-kd*d.qvel[va],-caps,caps)
  else:
   if step==3000:print('actualseederr',np.max(np.abs(d.qpos-seed['qpos'])),'approach',d.qpos[:3]);prevcom=d.subtree_com[root].copy()
   elapsed=t-3;u=np.clip((elapsed-1)/4,0,1) if elapsed<6 else 1-np.clip((elapsed-6)/5,0,1);u=u*u*(3-2*u);f=u*(len(refs)-1);i=min(int(f),len(refs)-2);ref=refs[i]*(1-(f-i))+refs[i+1]*(f-i)
   if elapsed<1:alpha=elapsed**2*(3-2*elapsed);ref=seed['qpos']*(1-alpha)+refs[0]*alpha
   delta=np.zeros(m.nv);com=d.subtree_com[root].copy();cv=(com-prevcom)/dt;prevcom=com;balance=np.clip(2*(com[:2]-comgoal)+.6*cv[:2],-.3,.3)
   for a,q,v,n in joints:delta[v]=ref[q]-d.qpos[q]+(balance[0] if 'ankle_pitch' in n else -balance[1] if 'ankle_roll' in n else 0)
   for fi,b in enumerate(feet):
    for pi,(xx,yy) in enumerate([(-.07,.008),(-.07,.065),(.15,.008),(.15,.065)]):
     point=d.xpos[b]+d.xmat[b].reshape(3,3)@np.array([xx,yy if fi==0 else -yy,-.0543]);mj.mj_jac(m,d,jp,jr,point,b);J[fi*12+pi*3:fi*12+pi*3+3]=jp
   forces=np.linalg.lstsq(J.T[:6],d.qfrc_bias[:6],rcond=1e-6)[0];support=J.T@forces;G=np.zeros(m.nv)
   for a,q,v,n in joints:G[v]=d.qfrc_bias[v]-support[v]
   mj.mj_fullM(m,d,M);p=Kp*(delta-dt*d.qvel);v=-Kd*d.qvel;accel=np.linalg.solve(M+np.diag(Kd*dt),-d.qfrc_bias+p+v+G+d.qfrc_constraint);tau=p+v-Kd*accel*dt+G
   for a,q,v,n in joints:d.ctrl[a]=np.clip(tau[v],*m.actuator_ctrlrange[a])
   if not engaged and 8.15<t<9.2:
    for contact in d.contact:
     if {int(m.geom_bodyid[contact.geom1]),int(m.geom_bodyid[contact.geom2])}=={hand,obj}:
      m.eq_data[eqid,3:6]=d.xmat[hand].reshape(3,3).T@(d.xpos[obj]-d.xpos[hand]);rr=Rotation.from_matrix(d.xmat[hand].reshape(3,3).T@d.xmat[obj].reshape(3,3)).as_quat();m.eq_data[eqid,6:10]=rr[[3,0,1,2]];d.eq_active[eqid]=1;engaged=True;grasp_at=float(t);print('CONTACTGRASP',t);break
  mj.mj_step(m,d)
  for contact in d.contact:
   b1=int(m.geom_bodyid[contact.geom1]);b2=int(m.geom_bodyid[contact.geom2])
   if b1==0 or b2==0:floorbodies.add(mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY,b1 or b2))
  for a,q,v,n in joints:maxvel[a]=max(maxvel[a],abs(d.qvel[v]));maxtorque[a]=max(maxtorque[a],abs(d.ctrl[a]))
  maxlift=max(maxlift,float(d.xpos[obj,2]-initialz))
  if engaged:
   ef=[i for i in range(d.nefc)if d.efc_type[i]==mj.mjtConstraint.mjCNSTR_EQUALITY and d.efc_id[i]==eqid];force=float(np.linalg.norm(d.efc_force[ef[:3]]));moment=float(np.linalg.norm(d.efc_force[ef[3:]]));masked=np.zeros(d.nefc);masked[ef]=d.efc_force[ef];generalized=np.zeros(m.nv);mj.mj_mulJacTVec(m,d,generalized,masked);vv=m.jnt_dofadr[oj];force=float(np.linalg.norm(generalized[vv:vv+3]));moment=float(np.linalg.norm(generalized[vv+3:vv+6]));maxforce=max(maxforce,force);maxmoment=max(maxmoment,moment)
   if force>80:engaged=False;d.eq_active[eqid]=0;print('GRIPRELEASE',t,force)
  if step%50==0:trace.append(dict(t=float(d.time),base=d.qpos[:3].tolist(),q=d.qpos.tolist(),hand=d.xpos[hand].tolist(),object=d.xpos[obj].tolist(),engaged=engaged))
  if d.qpos[2]<.25:fall=float(d.time);break
 result=dict(floorContactBodies=sorted(floorbodies),maxVelocity=maxvel.tolist(),maxTorque=maxtorque.tolist(),maximumLiftM=maxlift,graspAtS=grasp_at,graspEngaged=engaged,maxGraspForceN=maxforce,maxGraspMomentNm=maxmoment,objectPosition=d.xpos[obj].tolist(),seconds=float(d.time),fallAtS=fall,hand=d.xpos[hand].tolist(),base=d.qpos[:3].tolist(),trace=trace,wall=time.time()-start);(OUT/'h2-approach-run.json').write_text(json.dumps(result));print({k:v for k,v in result.items() if k not in ['trace','maxVelocity','maxTorque']})
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--run',action='store_true');a=p.parse_args();run() if a.run else plan()
