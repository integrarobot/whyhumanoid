"""Scratch-only source G1 carry IK from a measured Bullet state. No live state writes."""
import sys,json
from pathlib import Path
import numpy as np
import mujoco as mj
from scipy.optimize import least_squares,lsq_linear
from scipy.spatial import ConvexHull
from scipy.spatial.transform import Rotation

upright='--upright' in sys.argv
args=[a for a in sys.argv[1:]if a!='--upright']
repo=Path(args[0] if args else Path.cwd())
out=Path(__file__).resolve().parent
seedpath=Path(args[1]) if len(args)>1 else out/'fixtures/g1-carry-entry.json'
seed=json.loads(seedpath.read_text())
print('seedkeys',list(seed),flush=True)
frame=seed.get('frame',seed.get('snapshot',seed))
model=mj.MjModel.from_xml_path(str(repo/'simulators/assets/physical-models/g1_box/scene_box.xml'))
data=mj.MjData(model)
config=json.loads((repo/'simulators/assets/physical-controllers/g1-lsy-box.json').read_text())
names=[name+'_joint' for name in config['jointNames']]
jids=np.array([mj.mj_name2id(model,mj.mjtObj.mjOBJ_JOINT,name)for name in names]);qids=model.jnt_qposadr[jids];vids=model.jnt_dofadr[jids]
id=lambda name:mj.mj_name2id(model,mj.mjtObj.mjOBJ_BODY,name)
root=id('pelvis');obj=id('object');torso=id('torso_link');feet=[id(s+'_ankle_roll_link') for s in ['left','right']];hands=[id(s+'_wrist_yaw_link')for s in ['left','right']]
qroot=model.jnt_qposadr[mj.mj_name2id(model,mj.mjtObj.mjOBJ_JOINT,'floating_base_joint')];qobj=model.jnt_qposadr[mj.mj_name2id(model,mj.mjtObj.mjOBJ_JOINT,'object_freejoint')]
robot=frame['robot'];object_=frame['object'];states={j['name']:j for j in frame['joints']}
data.qpos[qroot:qroot+3]=robot['basePosition'];q=robot['baseQuaternion'];data.qpos[qroot+3:qroot+7]=[q[3],*q[:3]]
data.qpos[qobj:qobj+3]=object_['position'];q=object_['quaternionXyzw'];data.qpos[qobj+3:qobj+7]=[q[3],*q[:3]]
data.qpos[qids]=[states[name]['position']for name in names];data.qvel[:]=0;mj.mj_forward(model,data)
initial=data.qpos.copy();rootR=Rotation.from_quat(initial[qroot+3:qroot+7][[1,2,3,0]]);initialrot=rootR.as_rotvec();x0=np.r_[initial[qroot:qroot+3],initialrot,initial[qids]]
feet_pos=data.xpos[feet].copy();feet_rot=data.xmat[feet].reshape(2,3,3).copy();observed_feet_pos=feet_pos.copy();observed_feet_rot=feet_rot.copy();hand_pos=data.xpos[hands].copy();hand_rot=data.xmat[hands].reshape(2,3,3).copy()
for i in range(2):
 yaw=Rotation.from_matrix(feet_rot[i]).as_euler('xyz')[2];feet_rot[i]=Rotation.from_euler('z',yaw).as_matrix();feet_pos[i,2]=.035
points=np.array([feet_pos[i]+feet_rot[i]@np.array([x,y,-.035])for i in range(2)for x,y in[[-.05,.025],[-.05,-.025],[.12,.03],[.12,-.03]]])
comGoal=points[:,:2].mean(axis=0)
robotmass=float(model.body_subtreemass[root]);objectmass=float(model.body_mass[obj]);totalmass=robotmass+objectmass
lo=np.r_[x0[:3]-[.35,.35,.3],[-.6,-.6,initialrot[2]-.3],model.jnt_range[jids,0]+1e-6]
hi=np.r_[x0[:3]+[.35,.35,.15],[.6,.6,initialrot[2]+.3],model.jnt_range[jids,1]-1e-6]
lo[2]=max(lo[2],.55);hi[2]=min(hi[2],.95)
for i,n in enumerate(names):
 if 'knee' in n:lo[6+i]=max(lo[6+i],.05)

def setx(x):
 data.qpos[:]=initial;data.qpos[qroot:qroot+3]=x[:3];quat=Rotation.from_rotvec(x[3:6]).as_quat();data.qpos[qroot+3:qroot+7]=quat[[3,0,1,2]];data.qpos[qids]=x[6:];mj.mj_forward(model,data)
def combined():return(robotmass*data.subtree_com[root]+objectmass*data.xpos[obj])/totalmass
initialcom=combined().copy();initialtorso=Rotation.from_matrix(data.xmat[torso].reshape(3,3));torsoyaw=initialtorso.as_euler('xyz')[2];uprighttorso=Rotation.from_euler('z',torsoyaw).as_matrix()

def residual(x,alpha):
 setx(x)
 a=alpha*alpha*(3-2*alpha)
 fp=observed_feet_pos*(1-a)+feet_pos*a
 fr=[Rotation.from_rotvec(Rotation.from_matrix(feet_rot[i]@observed_feet_rot[i].T).as_rotvec()*a).as_matrix()@observed_feet_rot[i]for i in range(2)]
 cg=initialcom[:2]*(1-a)+comGoal*a
 residuals=[150*(data.xpos[feet]-fp).ravel(),150*(data.xpos[hands]-hand_pos).ravel(),60*(combined()[:2]-cg)]
 for i,b in enumerate(feet):residuals.append(25*Rotation.from_matrix(data.xmat[b].reshape(3,3)@fr[i].T).as_rotvec())
 for i,b in enumerate(hands):residuals.append(12*Rotation.from_matrix(data.xmat[b].reshape(3,3)@hand_rot[i].T).as_rotvec())
 if upright:
  tr=Rotation.from_rotvec(Rotation.from_matrix(uprighttorso@initialtorso.as_matrix().T).as_rotvec()*a).as_matrix()@initialtorso.as_matrix()
  residuals.append(15*Rotation.from_matrix(data.xmat[torso].reshape(3,3)@tr.T).as_rotvec())
 residuals.extend([np.array([1.5*(x[2]-x0[2])]),.02*(x-x0),np.array([2*(x[3]-initialrot[0]),2*(x[5]-initialrot[2])])])
 return np.concatenate(residuals)
frames=[];x=x0.copy()
for alpha in np.linspace(0,1,11):
 if alpha>0:
  result=least_squares(lambda v:residual(v,float(alpha)),np.clip(x,lo+1e-7,hi-1e-7),bounds=(lo,hi),max_nfev=150,ftol=1e-9,xtol=1e-9,gtol=1e-9);x=result.x
 setx(x)
 diagnostics={'alpha':float(alpha),'footPositionErrorM':float(np.max(np.linalg.norm(data.xpos[feet]-feet_pos,axis=1))),'handPositionErrorM':float(np.max(np.linalg.norm(data.xpos[hands]-hand_pos,axis=1))),'handOrientationErrorRad':max(float(np.linalg.norm(Rotation.from_matrix(data.xmat[b].reshape(3,3)@hand_rot[i].T).as_rotvec()))for i,b in enumerate(hands)),'COM':combined().tolist(),'comGoalXY':comGoal.tolist(),'comErrorM':float(np.linalg.norm(combined()[:2]-comGoal)),'maximumJointChangeRad':float(np.max(np.abs(x[6:]-x0[6:])))}
 frames.append({'alpha':float(alpha),'rootPlanningPosition':x[:3].tolist(),'rootPlanningRotationVector':x[3:6].tolist(),'jointPositionsDds':x[6:].tolist(),'torsoQuaternionWxyz':data.xquat[torso].tolist(),'diagnostics':diagnostics});print(diagnostics,flush=True)
# Static force feasibility diagnostic: eight nonnegative normal forces, no actual application.
setx(x);jp=np.zeros((3,model.nv));jr=np.zeros_like(jp);J=[];worldpoints=[]
for i,b in enumerate(feet):
 for xx,yy in[[-.05,.025],[-.05,-.025],[.12,.03],[.12,-.03]]:
  p=data.xpos[b]+data.xmat[b].reshape(3,3)@np.array([xx,yy,-.035]);worldpoints.append(p);mj.mj_jac(model,data,jp,jr,p,b);J.append(jp[2].copy())
J=np.array(J);rhs=data.qfrc_bias[:6].copy();# robot support also bears .6kg through hands; add corresponding generalized gravity demand.
for b in hands:
 mj.mj_jac(model,data,jp,jr,data.xpos[b],b);rhs+=jp.T[:6]@np.array([0,0,objectmass*9.81/2])
normal=lsq_linear(J[:,:6].T,rhs,bounds=(0,np.inf),tol=1e-12,max_iter=1000)
G=data.qfrc_bias-J.T@normal.x
for b in hands:
 mj.mj_jac(model,data,jp,jr,data.xpos[b],b);G+=jp.T@np.array([0,0,objectmass*9.81/2])
caps=model.jnt_actfrcrange[jids,1];margin=float(np.min(-ConvexHull(np.array(worldpoints)[:,:2]).equations[:,:2]@combined()[:2]-ConvexHull(np.array(worldpoints)[:,:2]).equations[:,2]))
result={'schema':'g1-carry-ik-v1','sourceSeed':str(seedpath),'scope':'Scratch-source IK only. No live robot/object positions, velocities, gains, mass or forces were changed. Feasibility is kinematic and static; a dynamic Bullet rollout is required.','jointNames':names,'entryJointPositionsDds':x0[6:].tolist(),'jointPositionsDds':x[6:].tolist(),'deltaJointPositionsDds':(x[6:]-x0[6:]).tolist(),'jointTargets':dict(zip(names,x[6:].tolist())),'anchorTorsoQuaternionWxyz':data.xquat[torso].tolist(),'entryTorsoQuaternionWxyz':initialtorso.as_quat()[[3,0,1,2]].tolist(),'rootPlanningOnly':x[:6].tolist(),'footSourcePoints':points.tolist(),'supportMarginM':margin,'combinedCOM':combined().tolist(),'objectPositionFixed':data.xpos[obj].tolist(),'staticNormalForcesN':normal.x.tolist(),'staticRootEquilibriumResidual':float(np.linalg.norm(J[:,:6].T@normal.x-rhs)),'staticLoadAssumption':'Conditional static effort diagnostic: payload weight is shared equally at wrist origins. This is not a proof of the native two-point spring gripper wrench feasibility or dynamic stability.','maximumStaticMotorEffortFraction':float(np.max(np.abs(G[vids])/caps)),'frames':frames,'transitionSeconds':2}
(out/('carry-target-upright.json' if upright else 'carry-target.json')).write_text(json.dumps(result,indent=2)+'\n');print({k:v for k,v in result.items()if k not in['frames','jointTargets','jointPositionsDds','deltaJointPositionsDds','entryJointPositionsDds','footSourcePoints']},flush=True)
