"""Replan R1 actuator references from an actual compiled-profile WASM state.
No Torch/native walking seed is used. Root poses are scratch planning variables,
never a trajectory prescribed to the live robot.
"""
import argparse,hashlib,json,time
from pathlib import Path
import mujoco as mj,numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation
P=Path(__file__).resolve().parents[3];OUT=P.parents[1]/'outputs/simulators-task-controllers-2026-12-02/unitree/r1-wasm-seed';REF=P/'simulators/assets/physical-unitree-control/r1-approach-pickup-reference.json'
def plan(goal_x=.26,goal_y=-.2,goal_z=.16,object_y=-.3,orientation_weight=.15):
 seed=json.loads((OUT/'seed.json').read_text());xml=(OUT/'world.xml').read_bytes();assert hashlib.sha256(xml).hexdigest()==seed['xmlSha256'];assets={a['path']:(OUT/a['path']).read_bytes()for a in seed['assets']}
 m=mj.MjModel.from_xml_string(xml.decode(),assets);d=mj.MjData(m);d.qpos[:]=seed['seed']['qpos'];d.qvel[:]=0;mj.mj_forward(m,d);root=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'pelvis_link');hand=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'right_wrist_roll_link');feet=[mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,s+'_ankle_roll_link')for s in ['left','right']];fixed=[d.xpos[f].copy()for f in feet];rot=[d.xmat[f].copy()for f in feet];start=d.qpos.copy();h0=d.xpos[hand].copy();xy=d.subtree_com[root,:2].copy();angles=Rotation.from_quat(d.qpos[[4,5,6,3]]).as_euler('xyz');jids=m.actuator_trnid[:,0];qa=m.jnt_qposadr[jids];names=[mj.mj_id2name(m,mj.mjtObj.mjOBJ_JOINT,int(j))for j in jids];lo=np.r_[[start[0]-.5,start[1]-.3,.15],[-.2,-.3,angles[2]-.15],m.jnt_range[jids,0]];hi=np.r_[[start[0]+.6,start[1]+.3,1.3],[.2,1.25,angles[2]+.15],m.jnt_range[jids,1]];x=np.clip(np.r_[start[:3],angles,start[qa]],lo+1e-6,hi-1e-6);refs=[];goal=np.array([xy[0]+goal_x,xy[1]+goal_y,goal_z]);t=time.time();print('ACTUAL_WASM_SEED',d.qpos[:7],xy,h0,flush=True)
 for phase in np.linspace(0,1,71):
  target=h0*(1-phase)+goal*phase
  def residual(x):
   d.qpos[:3]=x[:3];r=Rotation.from_euler('xyz',x[3:6]).as_quat();d.qpos[3:7]=r[[3,0,1,2]];d.qpos[qa]=x[6:];mj.mj_forward(m,d);res=[]
   for f,p,R in zip(feet,fixed,rot):res.extend((d.xpos[f]-p)*25);res.extend((d.xmat[f]-R)*3)
   res.extend((d.subtree_com[root,:2]-xy)*15);res.extend((d.xpos[hand]-target)*12);res.extend(x[3:6]*orientation_weight);res.extend((x[6:]-start[qa])*.012);return res
  sol=least_squares(residual,x,bounds=(lo,hi),max_nfev=100,ftol=1e-8,xtol=1e-8);x=sol.x;residual(x);refs.append(d.qpos.copy())
  if len(refs)%10==1:print('plan',phase,d.xpos[hand],d.qpos[:3],np.linalg.norm(d.xpos[hand]-target),x[3:6],flush=True)
 spec=json.loads(REF.read_text());(OUT/'previous-reference.json').write_text(json.dumps(spec,indent=2))if not(OUT/'previous-reference.json').exists()else None
 spec.update(jointNames=names,targets=[[q[i]for i in qa]for q in refs],initialJointPosition=[seed['initial']['qpos'][int(i)]for i in qa],initialRootPosition=seed['initial']['qpos'][:3],initialRootQuaternionWxyz=seed['initial']['qpos'][3:7],handoffJointPosition=[seed['seed']['qpos'][int(i)]for i in qa],handoffRootPosition=seed['seed']['qpos'][:3],comGoal=xy.tolist(),handGoal=goal.tolist(),objectPosition=[xy[0]+goal_x,xy[1]+object_y,.095],plannerSeed={'kind':'measured MuJoCo WASM state after 3s actual neural walking/braking','engineVersion':seed['engineVersion'],'compiledXmlSha256':seed['xmlSha256'],'seedTimeS':seed['seed']['time'],'compiledArmatureKgM2':.01,'scope':'Initial and handoff poses are initializer/planner metadata only; no live root or joint pose is prescribed.'})
 spec['grasp']['closeWindowS']=[8.7,10.2];spec['plannerControls']={'rootOrientationWeight':orientation_weight,'jointPriorWeight':.012,'rootRollBoundsRad':[-.2,.2],'rootPitchBoundsRad':[-.3,1.25],'frames':71,'closeWindowS':[8.7,10.2]}
 REF.write_text(json.dumps(spec,indent=2));(OUT/'plan.json').write_text(json.dumps({'spec':spec,'refs':[q.tolist()for q in refs],'elapsedPlanningS':time.time()-t}));print('EXPORTED',spec['objectPosition'],'seconds',time.time()-t,flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--x',type=float,default=.26);p.add_argument('--y',type=float,default=-.2);p.add_argument('--z',type=float,default=.16);p.add_argument('--object-y',type=float,default=-.3);p.add_argument('--orientation-weight',type=float,default=.15);a=p.parse_args();plan(a.x,a.y,a.z,a.object_y,a.orientation_weight)
