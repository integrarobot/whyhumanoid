"""Scratch-data constrained posture search; does not step or prescribe the real robot."""
import json
import numpy as np
import mujoco as mj
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation
from source_model import load,OUT

def build(robot,seed=None):
    model,data,manifest,joints=load(robot)
    flat_heights={}
    if seed is not None:
        for b in range(model.nbody):
            name=mj.mj_id2name(model,mj.mjtObj.mjOBJ_BODY,b)
            if not ('ankle_roll' in (name or '') or 'ankle_x_link' in (name or '')):continue
            low=np.inf
            for g in range(model.ngeom):
                if model.geom_bodyid[g]!=b or not model.geom_contype[g]:continue
                R=data.geom_xmat[g].reshape(3,3);z=data.geom_xpos[g,2]
                if model.geom_type[g]==7:
                    mid=model.geom_dataid[g];v=model.mesh_vert[model.mesh_vertadr[mid]:model.mesh_vertadr[mid]+model.mesh_vertnum[mid]];low=min(low,np.min(z+v@R[2])-data.xpos[b,2])
                elif model.geom_type[g]==6:low=min(low,z-np.sum(np.abs(R[2])*model.geom_size[g])-data.xpos[b,2])
            flat_heights[b]=-low
    if seed is not None:data.qpos[:]=seed['qpos'];data.qvel[:]=0;mj.mj_forward(model,data)
    root=mj.mj_name2id(model,mj.mjtObj.mjOBJ_BODY,manifest['rootLink'])
    names=['left_ankle_roll_link','right_ankle_roll_link'] if robot=='limx_luna' else ['l_ankle_x_link','r_ankle_x_link']
    feet=[mj.mj_name2id(model,mj.mjtObj.mjOBJ_BODY,n) for n in names]
    hand_names=['left_hand_contact','right_hand_contact'] if robot=='limx_luna' else ['l_elb_z_link','r_elb_z_link']
    hands=[mj.mj_name2id(model,mj.mjtObj.mjOBJ_BODY,n) for n in hand_names]
    offsets=[np.zeros(3),np.zeros(3)] if robot=='limx_luna' else [np.array([0,0,-.24]),np.array([0,0,-.24])]
    initial=data.qpos.copy();foot_pos=data.xpos[feet].copy();foot_rot=data.xmat[feet].reshape(2,3,3).copy();com=data.subtree_com[root].copy()
    observed_foot_pos=foot_pos.copy();observed_foot_rot=foot_rot.copy();initial_rotation=Rotation.from_quat(initial[[4,5,6,3]]).as_rotvec()
    if seed is not None:
        for i,b in enumerate(feet):
            yaw=Rotation.from_matrix(foot_rot[i]).as_euler('xyz')[2];foot_rot[i]=Rotation.from_euler('z',yaw).as_matrix();foot_pos[i,2]=flat_heights[b]-.0001
    qidx=np.array([j['q'] for j in joints]);lo=[-1,-1,.12,-.3,-1.2,-.3]+[max(0,model.jnt_range[model.actuator_trnid[j['a'],0],0])+1e-6 if 'knee' in j['name'] else model.jnt_range[model.actuator_trnid[j['a'],0],0]+1e-6 for j in joints];hi=[1,1,1.3,.3,1.2,.3]+[model.jnt_range[model.actuator_trnid[j['a'],0],1]-1e-6 for j in joints]
    lo[4]=-.05
    if seed is not None:
        rot=Rotation.from_quat(data.qpos[[4,5,6,3]]).as_rotvec();lo[:3]=[data.qpos[0]-.8,data.qpos[1]-.8,.12];hi[:3]=[data.qpos[0]+.8,data.qpos[1]+.8,1.3];lo[3:6]=[-.4,-.3,rot[2]-.5];hi[3:6]=[.4,1.3,rot[2]+.5]
    for i,j in enumerate(joints):
        if 'hip_pitch' in j['name'] or '_hip_y_joint' in j['name']:hi[6+i]=.1
        if robot=='bxi_elf2' and j['name']=='waist_z_joint':lo[6+i]=-.35;hi[6+i]=.35
    def setx(x):
        data.qpos[:]=initial;data.qpos[:3]=x[:3];q=Rotation.from_rotvec(x[3:6]).as_quat();data.qpos[3:7]=q[[3,0,1,2]];data.qpos[qidx]=x[6:];mj.mj_forward(model,data)
    def hand_pos():return np.array([data.xpos[b]+data.xmat[b].reshape(3,3)@offsets[i] for i,b in enumerate(hands)])
    def solve(x,targets,height,prior=None,progress=None):
        if prior is None:prior=x.copy()
        target_foot_pos=foot_pos;target_foot_rot=foot_rot
        if seed is not None and progress is not None:
            a=min(1,max(0,progress/.15));a=a*a*(3-2*a);target_foot_pos=observed_foot_pos*(1-a)+foot_pos*a;target_foot_rot=np.array([Rotation.from_rotvec(Rotation.from_matrix(foot_rot[i]@observed_foot_rot[i].T).as_rotvec()*a).as_matrix()@observed_foot_rot[i]for i in range(2)])
        def residual(value):
            setx(value)
            r=[100*(data.xpos[feet]-target_foot_pos).ravel()]
            for i,b in enumerate(feet):r.append(20*Rotation.from_matrix(data.xmat[b].reshape(3,3)@target_foot_rot[i].T).as_rotvec())
            handerror=(hand_pos()-targets)*np.array([[.5,.5,.5],[30,30,30]]) if robot=='bxi_elf2' or seed is not None else 30*(hand_pos()-targets)
            r.extend([40*(data.subtree_com[root,:2]-com[:2]),handerror.ravel(),np.array([3*(value[2]-height)]),.02*(value-prior),np.array([10*(value[3]-initial_rotation[0] if seed is not None else value[3]),2*(value[5]-initial_rotation[2] if seed is not None else value[5])])])
            return np.concatenate(r)
        result=least_squares(residual,np.clip(x,np.array(lo)+1e-7,np.array(hi)-1e-7),bounds=(lo,hi),max_nfev=150,ftol=1e-7,xtol=1e-7,gtol=1e-7)
        setx(result.x)
        return result.x,dict(cost=result.cost,handError=np.max(np.linalg.norm(hand_pos()-targets,axis=1)),rightHandErrorM=float(np.linalg.norm(hand_pos()[1]-targets[1])),freeLeftHandDriftM=float(np.linalg.norm(hand_pos()[0]-targets[0])),footError=np.max(np.linalg.norm(data.xpos[feet]-foot_pos,axis=1)),comError=float(np.linalg.norm(data.subtree_com[root,:2]-com[:2])))
    x=np.r_[initial[:3],Rotation.from_quat(initial[[4,5,6,3]]).as_rotvec(),initial[qidx]]
    if seed is None:
        for i,j in enumerate(joints):
            if 'knee' in j['name']:x[6+i]=.25
            if 'hip_pitch' in j['name'] or '_hip_y_joint' in j['name']:x[6+i]=-.12
            if 'ankle_pitch' in j['name'] or '_ankle_y_joint' in j['name']:x[6+i]=-.12
    return model,data,manifest,joints,root,feet,hands,offsets,x,hand_pos,solve,setx

if __name__=='__main__':
    import sys
    robot=sys.argv[1];m,d,s,js,r,feet,hands,offset,x,handpos,solve,setx=build(robot)
    start=handpos();frames=[];initial_height=x[2]
    goal=start.copy();goal[1]=[.35,-.32,.20]
    for alpha in np.linspace(0,1,21):
        targets=start*(1-alpha)+goal*alpha
        x,diagnostic=solve(x,targets,(1-alpha)*initial_height+alpha*.35)
        frames.append(dict(alpha=float(alpha),configuration=x.tolist(),target=targets.tolist(),diagnostic=diagnostic))
        print(robot,round(alpha,2),diagnostic)
    (OUT/(robot+'-onehand-ik.json')).write_text(json.dumps(dict(robot=robot,controllerScope='Scratch IK references only, not a physical success result.',joints=[j['name'] for j in js],frames=frames),indent=2))
