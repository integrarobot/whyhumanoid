"""R1 policy transfer on actual Elf2 dynamics; no root servo or virtual physical joints."""
import argparse,json,time,xml.etree.ElementTree as ET
import numpy as np,mujoco as mj,onnxruntime as ort
from scipy.spatial.transform import Rotation
from source_model import load,OUT,REPO

SOURCE=OUT.parents[1]/'simulators-real-physics-2026-12-02'
def gravity(q):
    w,x,y,z=q;return np.array([2*(-z*x+w*y),-2*(z*y+w*x),1-2*(w*w+z*z)],np.float32)
def mapname(name):
    if 'wrist_roll' in name:return None
    name=name.replace('left_','l_').replace('right_','r_')
    for a,b in [('hip_pitch','hip_y'),('hip_roll','hip_x'),('hip_yaw','hip_z'),('knee','knee_y'),('ankle_pitch','ankle_y'),('ankle_roll','ankle_x'),('waist_yaw','waist_z'),('waist_roll','waist_x'),('shoulder_pitch','shld_y'),('shoulder_roll','shld_x'),('shoulder_yaw','shld_z'),('elbow','elb_y')]:name=name.replace(a,b)
    return name

def run(gain=1,speed=.4,seconds=12,rotor=0,stable=True,blend=1,task='walk'):
    def xmlfilter(xml):
        tree=ET.fromstring(xml);contact=ET.SubElement(tree,'contact')
        for a,b in [('l_hip_z_link','l_hip_y_link'),('r_hip_z_link','r_hip_y_link'),('waist_z_link','waist_y_link')]:ET.SubElement(contact,'exclude',body1=a,body2=b)
        if task=='transport':
            h=tree.find(".//body[@name='r_elb_z_link']");ET.SubElement(h,'site',name='palm_tether',pos='0 0 -.24');o=tree.find(".//body[@name='task_object']");ET.SubElement(o,'site',name='case_tether',pos='0 0 .55');td=ET.SubElement(tree,'tendon');sp=ET.SubElement(td,'spatial',name='ideal_handle_spring',stiffness='20',damping='2',springlength='.5');ET.SubElement(sp,'site',site='palm_tether');ET.SubElement(sp,'site',site='case_tether')
        return ET.tostring(tree,encoding='unicode')
    m,d,manifest,joints=load('bxi_elf2',xmlfilter,task=task);dt=.001;m.opt.timestep=dt
    if rotor:m.dof_armature[:31]=rotor;m.dof_armature[:6]=0
    spec=json.loads((REPO/'simulators/assets/physical-unitree-control/r1-walk.json').read_text());cfg=spec['config'];names=cfg['jointNames'];default=np.array(cfg['rl_default_pos']);kp=np.array(cfg['kp'])*gain;kd=np.array(cfg['kd'])*gain;scale=np.array(cfg['action_scale']);byname={j['name']:j for j in joints};pairs=[byname.get(mapname(n)) for n in names];offset=np.array([-(np.pi/2-np.arctan2(.011702,.11218)) if 'elbow' in n else 0 for n in names]);target=default.copy();actual=np.zeros(m.nu);P=np.zeros(m.nv);D=np.zeros(m.nv);M=np.zeros((m.nv,m.nv))
    for j in joints:P[j['v']]=100;D[j['v']]=2
    def unmap(target):
        value={j['name']:target[i]+offset[i] for i,j in enumerate(pairs) if j}
        for side,s in [('left',-25),('right',25)]:
            a,b,c=[names.index(side+'_hip_'+n+'_joint') for n in ['pitch','roll','yaw']];angle=np.radians(s);axis=np.array([0,np.cos(angle),np.sin(angle)]);rot=Rotation.from_rotvec(axis*target[a])*Rotation.from_euler('X',target[b])*Rotation.from_euler('Z',target[c]);yaw,roll,pitch=rot.as_euler('ZXY');prefix='l'if side=='left'else'r';value[prefix+'_hip_z_joint']=yaw;value[prefix+'_hip_x_joint']=roll;value[prefix+'_hip_y_joint']=pitch
        return value
    def observe(angles):
        q=default.copy()
        for i,j in enumerate(pairs):
            if j:q[i]=angles[j['name']]-offset[i]
        for side,s in [('left',-25),('right',25)]:
            prefix='l'if side=='left'else'r';rot=Rotation.from_euler('ZXY',[angles[prefix+'_hip_z_joint'],angles[prefix+'_hip_x_joint'],angles[prefix+'_hip_y_joint']]);pitch,roll,yaw=(Rotation.from_euler('X',-np.radians(s))*rot).as_euler('YXZ');q[names.index(side+'_hip_pitch_joint')]=pitch;q[names.index(side+'_hip_roll_joint')]=roll+np.radians(s);q[names.index(side+'_hip_yaw_joint')]=yaw
        return q
    init=unmap(default)
    for i,j in enumerate(pairs):
        if j:actual[j['a']]=init[j['name']];P[j['v']]=kp[i];D[j['v']]=kd[i]
    for j in joints:d.qpos[j['q']]=actual[j['a']]
    mj.mj_forward(m,d);minimum=np.inf
    for g in range(m.ngeom):
        if not m.geom_contype[g] or m.geom_bodyid[g]==0 or mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY,m.geom_bodyid[g])=='task_object':continue
        R=d.geom_xmat[g].reshape(3,3);z=d.geom_xpos[g,2]
        if m.geom_type[g]==7:
            mid=m.geom_dataid[g];v=m.mesh_vert[m.mesh_vertadr[mid]:m.mesh_vertadr[mid]+m.mesh_vertnum[mid]];minimum=min(minimum,np.min(z+v@R[2]))
        elif m.geom_type[g]==6:minimum=min(minimum,z-np.sum(np.abs(R[2])*m.geom_size[g]))
        else:minimum=min(minimum,z-m.geom_rbound[g])
    d.qpos[2]-=minimum-.003;mj.mj_forward(m,d);origin=d.qpos[:3].copy();obj=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'task_object');obj0=d.xpos[obj].copy();options=ort.SessionOptions();options.intra_op_num_threads=1;net=ort.InferenceSession(str(SOURCE/'r1-spacemit.onnx'),sess_options=options,providers=['CPUExecutionProvider']);action=np.zeros(24,np.float32);obs=np.zeros(83,np.float32);nt=.02;trace=[];fall=None;start=time.time();maxmotor=0;maxgrip=0;released=False
    for step in range(round(seconds/dt)):
        if d.time>=nt-1e-8:
            angles={j['name']:d.qpos[j['q']] for j in joints};q=observe(angles);future={j['name']:d.qpos[j['q']]+1e-6*d.qvel[j['v']] for j in joints};v=(observe(future)-q)/1e-6
            phase=d.time%.6/.6;obs[:3]=d.qvel[3:6];obs[3:6]=gravity(d.qpos[3:7]);obs[6:9]=[speed,0,0];obs[9:11]=[np.sin(2*np.pi*phase),np.cos(2*np.pi*phase)];obs[11:35]=q-default;obs[35:59]=v;obs[59:83]=action;new=net.run(None,{'obs':obs[None]})[0][0];action=blend*new+(1-blend)*action;target=default+action*scale
            mapped=unmap(target)
            for i,j in enumerate(pairs):
                if j:jid=m.actuator_trnid[j['a'],0];actual[j['a']]=np.clip(mapped[j['name']],*m.jnt_range[jid])
            nt+=.02
        delta=np.zeros(m.nv)
        for j in joints:delta[j['v']]=actual[j['a']]-d.qpos[j['q']]
        if stable:
            mj.mj_fullM(m,d,M);p=P*(delta-dt*d.qvel);v=-D*d.qvel;a=np.linalg.solve(M+np.diag(D*dt),-d.qfrc_bias+p+v+d.qfrc_constraint);tau=p+v-D*a*dt
        else:tau=P*delta-D*d.qvel
        for j in joints:d.ctrl[j['a']]=np.clip(tau[j['v']],-j['cap'],j['cap'])
        maxmotor=max(maxmotor,float(np.max(np.abs(d.ctrl))));mj.mj_step(m,d)
        if task=='transport' and not released:
            force=abs(20*(d.ten_length[0]-.5)+2*d.ten_velocity[0]);maxgrip=max(maxgrip,float(force))
            if force>80:m.tendon_stiffness[0]=0;m.tendon_damping[0]=0;released=True
        if step%100==0:trace.append(dict(time=float(d.time),base=d.qpos[:7].tolist(),qpos=d.qpos.tolist(),object=d.xpos[obj].tolist()))
        if d.qpos[2]<.25 or d.xmat[1,8]<0:fall=float(d.time);break
    result=dict(robot='bxi_elf2',task=task,controller='Experimental R1 policy transfer with source-derived elbow zero offset',gainScale=gain,sourceArmatureKgM2=rotor,stablePD=stable,blend=blend,speed=speed,time=float(d.time),fallAtS=fall,displacement=(d.qpos[:3]-origin).tolist(),objectTravel=(d.xpos[obj]-obj0).tolist(),objectPosition=d.xpos[obj].tolist(),objectTiltDeg=float(np.degrees(np.arccos(np.clip(d.xmat[obj,8],-1,1)))),maximumHandleForceN=maxgrip,handleReleased=released,maximumMotorTorqueNm=maxmotor,wallS=time.time()-start,elbowOffsetRad=offset[names.index('left_elbow_joint')],trace=trace)
    (OUT/f'elf2-r1-exacthip-{task}-{gain}-{rotor}-{stable}-{speed}.json').write_text(json.dumps(result,indent=2));print(json.dumps({k:v for k,v in result.items() if k!='trace'}))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--gain',type=float,default=1);p.add_argument('--speed',type=float,default=.4);p.add_argument('--rotor',type=float,default=0);p.add_argument('--seconds',type=float,default=12);p.add_argument('--explicit',action='store_true');p.add_argument('--blend',type=float,default=1);p.add_argument('--task',default='walk');a=p.parse_args();run(a.gain,a.speed,a.seconds,a.rotor,not a.explicit,a.blend,a.task)
