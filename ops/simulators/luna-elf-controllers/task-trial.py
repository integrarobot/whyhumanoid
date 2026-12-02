"""Torque-only source-model pickup trial with an explicitly ideal contact-activated rigid grip."""
import json,sys,time,xml.etree.ElementTree as ET
import numpy as np
import mujoco as mj
from ik import build
from source_model import load,OUT
from scipy.spatial.transform import Rotation

def run(robot):
    scratch,sd,manifest,js,root,feet,hands,offset,x,handpos,solve,setx=build(robot)
    saved=json.loads((OUT/(robot+'-onehand-ik.json')).read_text());frames=[np.array(f['configuration']) for f in saved['frames']];lift=frames[::-1]
    handname='right_wrist_yaw_link' if robot=='limx_luna' else 'r_elb_z_link'
    def grip_xml(xml):
        tree=ET.fromstring(xml);eq=tree.find('equality');ET.SubElement(eq,'weld',name='contact_grasp',body1=handname,body2='task_object',active='false',solref='.015 1')
        if robot=='bxi_elf2':
            contact=ET.SubElement(tree,'contact')
            for a,b in [('l_hip_z_link','l_hip_y_link'),('r_hip_z_link','r_hip_y_link'),('waist_z_link','waist_y_link')]:ET.SubElement(contact,'exclude',body1=a,body2=b)
        return ET.tostring(tree,encoding='unicode')
    model,data,manifest,joints=load(robot,grip_xml);root=mj.mj_name2id(model,mj.mjtObj.mjOBJ_BODY,manifest['rootLink']);objectbody=mj.mj_name2id(model,mj.mjtObj.mjOBJ_BODY,'task_object');objj=mj.mj_name2id(model,mj.mjtObj.mjOBJ_JOINT,'object_free');objqa=model.jnt_qposadr[objj];hand=mj.mj_name2id(model,mj.mjtObj.mjOBJ_BODY,handname);eqid=mj.mj_name2id(model,mj.mjtObj.mjOBJ_EQUALITY,'contact_grasp');engaged=False;ever_grasped=False;grasp_at=None;max_grip=0
    footnames=['left_ankle_roll_link','right_ankle_roll_link'] if robot=='limx_luna' else ['l_ankle_x_link','r_ankle_x_link'];footids=[mj.mj_name2id(model,mj.mjtObj.mjOBJ_BODY,n) for n in footnames]
    J=np.zeros((12,model.nv));jp=np.zeros((3,model.nv));jr=jp.copy()
    data.qpos[objqa:objqa+3]=[.36,-.4,.095];mj.mj_forward(model,data)
    object0=data.xpos[objectbody].copy();initial=data.qpos.copy();dt=model.opt.timestep;comtarget=data.subtree_com[root,:2].copy();lastcom=comtarget.copy()
    P=np.zeros(model.nv);D=np.zeros(model.nv);M=np.zeros((model.nv,model.nv));ref=initial.copy();maxlift=0;handcontact=False;fall=None;trace=[];maxforce=0;startwall=time.time()
    for j in joints:
        leg=any(s in j['name'] for s in ['hip','knee','ankle','waist']);P[j['v']]=500 if leg else 100;D[j['v']]=30 if leg else 6
    def at(frames,fraction):
        z=np.clip(fraction,0,1)*20;i=min(19,int(z));return frames[i]*(1-(z-i))+frames[i+1]*(z-i)
    for step in range(round(13/dt)):
        t=data.time
        if t<1:target=frames[0]
        elif t<6:target=at(frames,(t-1)/5)
        elif t<7:target=lift[0]
        else:target=at(lift,(t-7)/4)
        for i,j in enumerate(joints):ref[j['q']]=target[6+i]
        com=data.subtree_com[root,:2];comvel=(com-lastcom)/dt;lastcom=com.copy();offsets=np.clip(2*(com-comtarget)+.6*comvel,-.25,.25)
        for j in joints:
            if 'ankle_pitch' in j['name'] or '_ankle_y_joint' in j['name']:ref[j['q']]+=offsets[0]
            if 'ankle_roll' in j['name'] or '_ankle_x_joint' in j['name']:ref[j['q']]-=offsets[1]
            if robot=='bxi_elf2' and '_hip_y_joint' in j['name']:ref[j['q']]-=offsets[0]
            if robot=='bxi_elf2' and '_hip_x_joint' in j['name']:ref[j['q']]+=offsets[1]
        delta=np.zeros(model.nv)
        for i,b in enumerate(footids):mj.mj_jacBody(model,data,jp,jr,b);J[6*i:6*i+3]=jp;J[6*i+3:6*i+6]=jr
        # Solve the virtual support wrench needed by unactuated gravity equations.
        # It is an inverse-dynamics calculation, never a force applied to the simulation.
        wrench=np.linalg.lstsq(J[:,:6].T,data.qfrc_bias[:6],rcond=1e-8)[0];G=data.qfrc_bias-J.T@wrench;G[:6]=0;G[objqa-1:]=0
        for j in joints:delta[j['v']]=ref[j['q']]-data.qpos[j['q']]
        mj.mj_fullM(model,data,M);p=P*(delta-dt*data.qvel);v=-D*data.qvel;a=np.linalg.solve(M+np.diag(D*dt),-data.qfrc_bias+p+v+G+data.qfrc_constraint);tau=p+v-D*a*dt+G
        for j in joints:data.ctrl[j['a']]=np.clip(tau[j['v']],-j['cap'],j['cap'])
        if not ever_grasped and t>2:
            for c in data.contact:
                bodies={int(model.geom_bodyid[c.geom[0]]),int(model.geom_bodyid[c.geom[1]])}
                if bodies=={hand,objectbody}:
                    model.eq_data[eqid,3:6]=data.xmat[hand].reshape(3,3).T@(data.xpos[objectbody]-data.xpos[hand]);q=Rotation.from_matrix(data.xmat[hand].reshape(3,3).T@data.xmat[objectbody].reshape(3,3)).as_quat();model.eq_data[eqid,6:10]=q[[3,0,1,2]];data.eq_active[eqid]=1;engaged=True;ever_grasped=True;grasp_at=float(t);break
        maxforce=max(maxforce,float(np.max(np.abs(data.ctrl))));mj.mj_step(model,data)
        if engaged:
            ids=[i for i in range(data.nefc) if data.efc_type[i]==mj.mjtConstraint.mjCNSTR_EQUALITY and data.efc_id[i]==eqid];force=float(np.linalg.norm(data.efc_force[ids][:3]));max_grip=max(max_grip,force)
            if force>80:data.eq_active[eqid]=0;engaged=False
        maxlift=max(maxlift,float(data.xpos[objectbody,2]-object0[2]))
        pairs=[]
        for c in data.contact:
            a,b=model.geom_bodyid[c.geom[0]],model.geom_bodyid[c.geom[1]]
            if objectbody in [a,b]:
                other=b if a==objectbody else a;name=mj.mj_id2name(model,mj.mjtObj.mjOBJ_BODY,other);pairs.append(name)
                if 'wrist' in name or 'elb' in name:handcontact=True
        if step%50==0:trace.append(dict(time=float(data.time),base=data.xpos[root].tolist(),qpos=data.qpos.tolist(),object=data.xpos[objectbody].tolist(),hand=data.xpos[hand].tolist(),contacts=pairs,graspEngaged=engaged))
        # A controlled deep squat is not a fall. Require root contact with floor or a near-horizontal pelvis.
        rootfloor=any((model.geom_bodyid[c.geom[0]]==root and model.geom_bodyid[c.geom[1]]==0) or (model.geom_bodyid[c.geom[1]]==root and model.geom_bodyid[c.geom[0]]==0) for c in data.contact)
        tilt=float(np.arccos(np.clip(data.xmat[root].reshape(3,3)[2,2],-1,1)))
        if rootfloor or data.xpos[root,2]<.15 or tilt>1.5:fall=float(data.time);break
    result=dict(robot=robot,controller='scratch-foot-COM-one-palm-IK with mass-matrix stable PD',method='Only source-capped actuator ctrl is written after initial reset. No object/root edits, mocap or applied forces. Ideal rigid grip activates only after real source collision contact, releases above80N, and is not simulated finger closure.',time=float(data.time),fallAtS=fall,maximumLiftM=maxlift,handOrForearmContact=handcontact,graspAtS=grasp_at,graspEngaged=engaged,maxGripForceN=max_grip,maxTorqueNm=maxforce,objectFinal=data.xpos[objectbody].tolist(),baseFinal=data.xpos[root].tolist(),wallS=time.time()-startwall,trace=trace)
    (OUT/(robot+'-onehand-pickup-trial.json')).write_text(json.dumps(result,indent=2));print(json.dumps({k:v for k,v in result.items() if k!='trace'}))
if __name__=='__main__':run(sys.argv[1])
