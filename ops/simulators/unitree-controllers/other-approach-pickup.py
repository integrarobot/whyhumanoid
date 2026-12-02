"""Whole-body scratch IK and actual bounded-actuator dynamics for full source robots."""
import argparse,json,time,xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np,mujoco as mj
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation
from importlib.machinery import SourceFileLoader
Walker=SourceFileLoader('uwalk',str(Path(__file__).with_name('unitree-walker.py'))).load_module().Walker
P=Path(__file__).resolve().parents[3];OUT=P.parents[1]/'outputs/simulators-task-controllers-2026-12-02/unitree'
def load(robot,grasp=False,objectp=None,mass=.6):
 tree=ET.fromstring(Path(__file__).with_name('unitree_'+robot+'.xml').read_text());hand='R_hand_base_link' if robot=='h1_2' else 'right_wrist_roll_link'
 tree.find(".//geom[@name='task_object_geom']").set('mass',str(mass))
 if objectp is not None:tree.find(".//body[@name='task_object']").set('pos',' '.join(map(str,objectp)))
 if grasp:ET.SubElement(tree.find('equality'),'weld',name='contact_grasp',body1=hand,body2='task_object',active='false',solref='.015 1')
 m=mj.MjModel.from_xml_string(ET.tostring(tree,encoding='unicode').replace('../../../simulators/assets/physical-models/unitree_'+robot,str(P/'simulators/assets/physical-models'/('unitree_'+robot))));d=mj.MjData(m);qa=m.jnt_qposadr[m.actuator_trnid[:,0]];va=m.jnt_dofadr[m.actuator_trnid[:,0]]
 if robot=='r1':m.dof_armature[va[:24]]=.01
 for j in m.actuator_trnid[:,0]:
  n=mj.mj_id2name(m,mj.mjtObj.mjOBJ_JOINT,j);q=m.jnt_qposadr[j]
  if 'hip_pitch' in n:d.qpos[q]=-.15
  if 'knee' in n:d.qpos[q]=.3
  if 'ankle_pitch' in n:d.qpos[q]=-.15
 mj.mj_forward(m,d);minimum=1e5
 for g in range(m.ngeom):
  if m.geom_bodyid[g]==0 or not m.geom_contype[g] or mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY,m.geom_bodyid[g])=='task_object':continue
  if m.geom_type[g]==7:
   i=m.geom_dataid[g];v=m.mesh_vert[m.mesh_vertadr[i]:m.mesh_vertadr[i]+m.mesh_vertnum[i]]@d.geom_xmat[g].reshape(3,3).T+d.geom_xpos[g];minimum=min(minimum,v[:,2].min())
 d.qpos[2]-=minimum-.003;mj.mj_forward(m,d);return m,d,qa,va,hand

def start_walker(m,d,robot):
 w=Walker(m,d,robot);d.qpos[w.qa]=w.target;d.qvel[:]=0;mj.mj_forward(m,d);minimum=1e5
 for g in range(m.ngeom):
  if m.geom_bodyid[g]==0 or not m.geom_contype[g] or mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY,m.geom_bodyid[g])=='task_object':continue
  if m.geom_type[g]==7:
   i=m.geom_dataid[g];v=m.mesh_vert[m.mesh_vertadr[i]:m.mesh_vertadr[i]+m.mesh_vertnum[i]]@d.geom_xmat[g].reshape(3,3).T+d.geom_xpos[g];minimum=min(minimum,v[:,2].min())
 d.qpos[2]-=minimum-.003;mj.mj_forward(m,d);return w

def plan(robot,z=.16):
 if robot=='r1':raise RuntimeError('R1 requires the compiled-profile WASM seed. Use capture-r1-seed.mjs and plan-r1-from-wasm.py.')
 m,d,qa,va,handname=load(robot,objectp=[10,10,.095]);w=start_walker(m,d,robot);initial=d.qpos.copy()
 for step in range(3000):d.ctrl[:]=w.update(.5 if step<2000 else 0);mj.mj_step(m,d)
 np.savez(OUT/(robot+'-approach-seed.npz'),qpos=d.qpos,qvel=d.qvel,initial=initial);print('SEED',robot,d.qpos[:7]);root=1;hand=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,handname);feet=[mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,s+'_ankle_roll_link')for s in ['left','right']];fixed=[d.xpos[f].copy()for f in feet];rot=[d.xmat[f].copy()for f in feet];start=d.qpos.copy();h0=d.xpos[hand].copy();xy=d.subtree_com[root,:2].copy();angles=Rotation.from_quat(d.qpos[[4,5,6,3]]).as_euler('xyz');jids=m.actuator_trnid[:,0];lo=np.r_[[start[0]-.5,start[1]-.3,.15],[-.35,-.3,angles[2]-.15],m.jnt_range[jids,0]];hi=np.r_[[start[0]+.6,start[1]+.3,1.3],[.35,1.4,angles[2]+.15],m.jnt_range[jids,1]];x=np.r_[start[:3],angles,start[qa]];x=np.clip(x,lo+1e-6,hi-1e-6);refs=[];goal=np.array([xy[0]+.26,xy[1]-.2,z])
 for phase in np.linspace(0,1,71):
  target=h0*(1-phase)+goal*phase
  def residual(x):
   d.qpos[:3]=x[:3];r=Rotation.from_euler('xyz',x[3:6]).as_quat();d.qpos[3:7]=r[[3,0,1,2]];d.qpos[qa]=x[6:];mj.mj_forward(m,d);r=[]
   for f,p,R in zip(feet,fixed,rot):r.extend((d.xpos[f]-p)*25);r.extend((d.xmat[f]-R)*3)
   r.extend((d.subtree_com[root,:2]-xy)*15);r.extend((d.xpos[hand]-target)*12);r.extend(x[3:6]*.015);r.extend((x[6:]-start[qa])*.012);return r
  sol=least_squares(residual,x,bounds=(lo,hi),max_nfev=100,ftol=1e-8,xtol=1e-8);x=sol.x;residual(x);refs.append(d.qpos.copy())
  if len(refs)%10==1:print(robot,'plan',phase,d.xpos[hand],d.qpos[:3],np.linalg.norm(d.xpos[hand]-target),x[3:6])
 (OUT/(robot+'-approach-plan.json')).write_text(json.dumps({'refs':[q.tolist()for q in refs],'comGoal':xy.tolist(),'handGoal':goal.tolist(),'objectPosition':[xy[0]+.26,xy[1]-.3,.095]}))

def run(robot,objectp=[.3,-.3,.095],seconds=20,mass=.6,reverse=False):
 if robot=='r1':raise RuntimeError('Use the actual R1 WASM task tests after plan-r1-from-wasm.py; this native walking prototype is historical.')
 pp=json.loads((OUT/(robot+'-approach-plan.json')).read_text());refs=np.array(pp['refs']);objectp=pp['objectPosition'];seed=np.load(OUT/(robot+'-approach-seed.npz'));comgoal=np.array(pp['comGoal']);m,d,qa,va,handname=load(robot,True,objectp,mass);d.qpos[:]=seed['initial'];w=Walker(m,d,robot);oj=mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT,'object_free');d.qpos[m.jnt_qposadr[oj]:m.jnt_qposadr[oj]+3]=objectp;mj.mj_forward(m,d);root=1;hand=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,handname);obj=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'task_object');eqid=mj.mj_name2id(m,mj.mjtObj.mjOBJ_EQUALITY,'contact_grasp');hands={hand}
 for b in range(m.nbody):
  ancestor=b
  while ancestor>0:
   if ancestor==hand:hands.add(b);break
   ancestor=m.body_parentid[ancestor]
 source=json.loads((P/'simulators/assets/physical-models'/('unitree_'+robot)/'manifest.json').read_text());speedlimits={j['name']:j['limit']['velocity']for j in source['joints']if j['type']!='fixed'};joints=[];Kp=np.zeros(m.nv);Kd=np.zeros(m.nv)
 for a in range(m.nu):
  j=m.actuator_trnid[a,0];n=mj.mj_id2name(m,mj.mjtObj.mjOBJ_JOINT,j);q=m.jnt_qposadr[j];v=m.jnt_dofadr[j];joints.append((a,q,v,n));leg=any(s in n for s in ['hip','knee','ankle','waist','torso']);finger=any(k in n for k in ['thumb','index','middle','ring','pinky']);Kp[v]=500 if leg else 10 if finger else 150;Kd[v]=30 if leg else 1 if finger else 10
 feet=[mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,s+'_ankle_roll_link')for s in ['left','right']];xlo,xhi,yhalf,zfoot=(-.086,.174,.043,-.045)if robot=='h1_2'else(-.05477,.13463,.03581,-.05324);J=np.zeros((24,m.nv));jp=np.zeros((3,m.nv));jr=jp.copy();M=np.zeros((m.nv,m.nv));trace=[];fall=None;start=time.time();dt=m.opt.timestep;prevcom=d.subtree_com[root].copy();maxlift=0.;initialz=d.xpos[obj,2];grasp_at=None;maxforce=0.;maxmoment=0.;floorbodies=set();engaged=False;maxvel=np.zeros(m.nu);maxtorque=np.zeros(m.nu)
 for step in range(round(seconds/dt)):
  t=d.time;elapsed=t-3
  if step<3000:
   d.ctrl[:]=w.update(.5 if step<2000 else 0);mj.mj_step(m,d)
   if step%50==0:trace.append(dict(t=float(d.time),base=d.qpos[:3].tolist(),q=d.qpos.tolist(),hand=d.xpos[hand].tolist(),object=d.xpos[obj].tolist(),engaged=False))
   continue
  if step==3000:prevcom=d.subtree_com[root].copy();print('HANDOFF',robot,d.qpos[:3],np.max(np.abs(d.qpos[:m.jnt_qposadr[oj]]-seed['qpos'][:m.jnt_qposadr[oj]])))
  u=np.clip((elapsed-2)/4,0,1)if elapsed<7 else 1-np.clip((elapsed-7)/5,0,1);u=u*u*(3-2*u);f=u*(len(refs)-1);i=min(int(f),len(refs)-2);ref=refs[i]*(1-(f-i))+refs[i+1]*(f-i);
  if elapsed<2:
   alpha=np.clip(elapsed/2,0,1);alpha=alpha**2*(3-2*alpha);ref=seed['qpos']*(1-alpha)+refs[0]*alpha
  delta=np.zeros(m.nv);com=d.subtree_com[root].copy();cv=(com-prevcom)/dt;prevcom=com;balance=np.clip(2*(com[:2]-comgoal)+.6*cv[:2],-.3,.3)
  for a,q,v,n in joints:delta[v]=ref[q]-d.qpos[q]+(balance[0]if 'ankle_pitch'in n else -balance[1]if'ankle_roll'in n else 0)
  for fi,b in enumerate(feet):
   for pi,(xx,yy)in enumerate([(xlo,-yhalf),(xlo,yhalf),(xhi,-yhalf),(xhi,yhalf)]):
    point=d.xpos[b]+d.xmat[b].reshape(3,3)@np.array([xx,yy,zfoot]);mj.mj_jac(m,d,jp,jr,point,b);J[fi*12+pi*3:fi*12+pi*3+3]=jp
  forces=np.linalg.lstsq(J.T[:6],d.qfrc_bias[:6],rcond=1e-6)[0];support=J.T@forces;G=np.zeros(m.nv)
  for a,q,v,n in joints:G[v]=d.qfrc_bias[v]-support[v]
  mj.mj_fullM(m,d,M);p=Kp*(delta-dt*d.qvel);v=-Kd*d.qvel;accel=np.linalg.solve(M+np.diag(Kd*dt),-d.qfrc_bias+p+v+G+d.qfrc_constraint);tau=p+v-Kd*accel*dt+G
  for a,q,v,n in joints:
   motor=tau[v]
   if abs(d.qvel[v])>speedlimits[n] and motor*d.qvel[v]>0:motor=0
   d.ctrl[a]=np.clip(motor,*m.actuator_ctrlrange[a]);maxvel[a]=max(maxvel[a],abs(d.qvel[v]));maxtorque[a]=max(maxtorque[a],abs(d.ctrl[a]))
  if not engaged and (8.0 if robot=='r1' else 9.3)<t<10.2:
   for contact in d.contact:
    b1=int(m.geom_bodyid[contact.geom1]);b2=int(m.geom_bodyid[contact.geom2])
    if b1==obj and b2 in hands or b2==obj and b1 in hands:
     m.eq_data[eqid,3:6]=d.xmat[hand].reshape(3,3).T@(d.xpos[obj]-d.xpos[hand]);rr=Rotation.from_matrix(d.xmat[hand].reshape(3,3).T@d.xmat[obj].reshape(3,3)).as_quat();m.eq_data[eqid,6:10]=rr[[3,0,1,2]];d.eq_active[eqid]=1;engaged=True;grasp_at=float(t);print(robot,'CONTACT',t,contact.pos);break
  mj.mj_step(m,d)
  for contact in d.contact:
   b1=int(m.geom_bodyid[contact.geom1]);b2=int(m.geom_bodyid[contact.geom2])
   if b1==0 or b2==0:floorbodies.add(mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY,b1 or b2))
  maxlift=max(maxlift,float(d.xpos[obj,2]-initialz))
  if engaged:
   ef=[i for i in range(d.nefc)if d.efc_type[i]==mj.mjtConstraint.mjCNSTR_EQUALITY and d.efc_id[i]==eqid];force=float(np.linalg.norm(d.efc_force[ef[:3]]));moment=float(np.linalg.norm(d.efc_force[ef[3:]]));masked=np.zeros(d.nefc);masked[ef]=d.efc_force[ef];generalized=np.zeros(m.nv);mj.mj_mulJacTVec(m,d,generalized,masked);vv=m.jnt_dofadr[oj];force=float(np.linalg.norm(generalized[vv:vv+3]));moment=float(np.linalg.norm(generalized[vv+3:vv+6]));maxforce=max(maxforce,force);maxmoment=max(maxmoment,moment)
   if force>80:engaged=False;d.eq_active[eqid]=0;print('RELEASE',t,force,[(mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY,int(m.geom_bodyid[c.geom1])),mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY,int(m.geom_bodyid[c.geom2])))for c in d.contact if obj in [m.geom_bodyid[c.geom1],m.geom_bodyid[c.geom2]]])
  if step%50==0:trace.append(dict(t=float(d.time),base=d.qpos[:3].tolist(),q=d.qpos.tolist(),hand=d.xpos[hand].tolist(),object=d.xpos[obj].tolist(),engaged=engaged))
  if d.qpos[2]<.15:fall=float(d.time);break
 result=dict(objectMassKg=mass,reverseLift=reverse,floorContactBodies=sorted(floorbodies),robot=robot,objectPosition=d.xpos[obj].tolist(),maximumLiftM=maxlift,graspAtS=grasp_at,graspEngaged=engaged,maxGraspForceN=maxforce,maxGraspMomentNm=maxmoment,seconds=float(d.time),fallAtS=fall,hand=d.xpos[hand].tolist(),base=d.qpos[:3].tolist(),maxVelocity=maxvel.tolist(),maxTorque=maxtorque.tolist(),trace=trace,wall=time.time()-start);(OUT/(robot+'-approach-run.json')).write_text(json.dumps(result));print({k:v for k,v in result.items()if k not in ['trace','maxVelocity','maxTorque']})
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('robot',choices=['h1_2','r1']);p.add_argument('--run',action='store_true');p.add_argument('--z',type=float,default=.16);p.add_argument('--mass',type=float,default=.6);p.add_argument('--reverse',action='store_true');p.add_argument('--object',nargs=3,type=float,default=[.3,-.3,.095]);a=p.parse_args();run(a.robot,a.object,mass=a.mass,reverse=a.reverse)if a.run else plan(a.robot,a.z if a.robot=='r1' else max(.24,a.z))
