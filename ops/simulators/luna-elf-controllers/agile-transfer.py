"""Experimental policy transfer: actual source joints only; missing policy inputs are zero."""
import argparse,json,struct,time,xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np,mujoco as mj,yaml,onnxruntime as ort
from source_model import load,OUT

SOURCE=OUT.parents[1]/'simulators-real-physics-2026-12-02/nvidia-agile-h2'
def mapping(robot,name):
    if robot=='limx_luna':return None if any(s in name for s in ['wrist_roll','wrist_pitch']) else name
    name=name.replace('left_','l_').replace('right_','r_')
    for a,b in [('hip_pitch','hip_y'),('hip_roll','hip_x'),('hip_yaw','hip_z'),('knee','knee_y'),('ankle_pitch','ankle_y'),('ankle_roll','ankle_x'),('waist_yaw','waist_z'),('waist_roll','waist_x'),('waist_pitch','waist_y'),('shoulder_pitch','shld_y'),('shoulder_roll','shld_x'),('shoulder_yaw','shld_z'),('elbow','elb_y'),('wrist_yaw','elb_z')]:name=name.replace(a,b)
    return None if 'head' in name or 'wrist_' in name else name

def run(robot,gain=.4,speed=.5,seconds=8,scale=1,task='walk',spring=20,damping=2):
    def filterxml(xml):
        tree=ET.fromstring(xml)
        if robot=='bxi_elf2':
            contact=ET.SubElement(tree,'contact')
            for a,b in [('l_hip_z_link','l_hip_y_link'),('r_hip_z_link','r_hip_y_link'),('waist_z_link','waist_y_link')]:ET.SubElement(contact,'exclude',body1=a,body2=b)
        if task=='transport':
            handname='right_wrist_yaw_link' if robot=='limx_luna' else 'r_elb_z_link';node=tree.find(".//body[@name='"+handname+"']");ET.SubElement(node,'site',name='palm_tether',pos='0 0 '+('-.121' if robot=='limx_luna' else '-.24'));obj=tree.find(".//body[@name='task_object']");ET.SubElement(obj,'site',name='case_tether',pos='0 0 .55');td=ET.SubElement(tree,'tendon');sp=ET.SubElement(td,'spatial',name='ideal_handle_spring',stiffness=str(spring),damping=str(damping),springlength='.5');ET.SubElement(sp,'site',site='palm_tether');ET.SubElement(sp,'site',site='case_tether')
        return ET.tostring(tree,encoding='unicode')
    m,d,manifest,joints=load(robot,filterxml,task=task);m.opt.timestep=.001;dt=m.opt.timestep
    cfg=yaml.safe_load((SOURCE/'agile_velocity.yaml').read_text());jcfg=cfg['agile']['articulations']['robot'];names=jcfg['joint_names'];controlnames=cfg['models']['Velocity-H2-History-v0']['outputs'][0]['element_names'][0];byname={j['name']:j for j in joints};pairs=[byname.get(mapping(robot,n)) for n in names];default=np.array(jcfg['default_joint_pos']);targets=default.copy();kp=np.array(jcfg['default_joint_stiffness'])*gain;kd=np.array(jcfg['default_joint_damping'])*gain
    def unmap(values):
        out={j['name']:float(values[i]) for i,j in enumerate(pairs) if j}
        if robot=='limx_luna':
            for side,z in [('left',-.5),('right',.5)]:out[side+'_hip_pitch_joint']/=.86602655;out[side+'_hip_yaw_joint']-=z*out[side+'_hip_pitch_joint']
        return out
    for n,v in unmap(default).items():d.qpos[byname[n]['q']]=v
    mj.mj_forward(m,d);minimum=np.inf
    for g in range(m.ngeom):
        if not m.geom_contype[g] or m.geom_bodyid[g]==0 or mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY,m.geom_bodyid[g])=='task_object':continue
        R=d.geom_xmat[g].reshape(3,3);z=d.geom_xpos[g,2]
        if m.geom_type[g]==7:
            mid=m.geom_dataid[g];v=m.mesh_vert[m.mesh_vertadr[mid]:m.mesh_vertadr[mid]+m.mesh_vertnum[mid]];minimum=min(minimum,np.min(z+v@R[2]))
        elif m.geom_type[g]==6:minimum=min(minimum,z-np.sum(np.abs(R[2])*m.geom_size[g]))
        else:minimum=min(minimum,z-m.geom_rbound[g])
    d.qpos[2]-=minimum-.003;mj.mj_forward(m,d);origin=d.qpos[:3].copy()
    opts=ort.SessionOptions();opts.intra_op_num_threads=1;net=ort.InferenceSession(str(SOURCE/'agile_velocity.onnx'),sess_options=opts,providers=['CPUExecutionProvider']);raw=(SOURCE/'agile_velocity_initial_values.safetensors').read_bytes();size=struct.unpack('<Q',raw[:8])[0];hdr=json.loads(raw[8:8+size]);init={k:np.frombuffer(raw[8+size+v['data_offsets'][0]:8+size+v['data_offsets'][1]],np.float32).reshape(v['shape']).copy() for k,v in hdr.items() if k!='__metadata__'};feeds={}
    for inp in net.get_inputs():feeds[inp.name]=next((v.copy() for k,v in init.items() if k==inp.name or k.endswith('/'+inp.name)),np.zeros(inp.shape,np.float32))
    outputs=[o.name for o in net.get_outputs()];ci=[names.index(n) for n in controlnames];nt=0;trace=[];fall=None;start=time.time();maximum=0;obj=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY,'task_object');obj0=d.xpos[obj].copy();gripForce=0;released=False
    for step in range(round(seconds/dt)):
        if d.time>=nt-1e-8:
            q=np.zeros(31);v=np.zeros(31)
            for i,j in enumerate(pairs):
                if j:q[i]=d.qpos[j['q']];v[i]=d.qvel[j['v']]
            if robot=='limx_luna':
                for side,z in [('left',-.5),('right',.5)]:
                    i=names.index(side+'_hip_pitch_joint');k=names.index(side+'_hip_yaw_joint');q[k]+=z*q[i];v[k]+=z*v[i];q[i]*=.86602655;v[i]*=.86602655
            feeds.update(robot_root_ang_vel_b=d.qvel[3:6].astype(np.float32)[None],robot_root_quat_w=d.qpos[[4,5,6,3]].astype(np.float32)[None],base_velocity=np.array([[speed,0,0]],np.float32),robot_joint_pos=q.astype(np.float32)[None],robot_joint_vel=v.astype(np.float32)[None]);out=dict(zip(outputs,net.run(None,feeds)));targets[ci]=default[ci]+scale*(out['joint_pos'][0]-default[ci]);kp[ci]=out['joint_pos_kp_gains'][0]*gain;kd[ci]=out['joint_pos_kd_gains'][0]*gain
            for k,val in out.items():
                key=k.replace('_out','_in')
                if key in feeds:feeds[key]=val
            nt+=.02
        actual=unmap(targets)
        for i,j in enumerate(pairs):
            if not j:continue
            jid=m.actuator_trnid[j['a'],0];target=np.clip(actual[j['name']],*m.jnt_range[jid]);tau=kp[i]*(target-d.qpos[j['q']])-kd[i]*d.qvel[j['v']];d.ctrl[j['a']]=np.clip(tau,-j['cap'],j['cap'])
        maximum=max(maximum,float(np.max(np.abs(d.ctrl))));mj.mj_step(m,d)
        if task=='transport' and not released:
            force=abs(spring*(d.ten_length[0]-.5)+damping*d.ten_velocity[0]);gripForce=max(gripForce,float(force))
            if force>80:m.tendon_stiffness[0]=0;m.tendon_damping[0]=0;released=True
        if step%100==0:trace.append(dict(time=float(d.time),base=d.qpos[:7].tolist(),qpos=d.qpos.tolist()))
        if d.qpos[2]<.25 or d.xmat[1,8]<0:fall=float(d.time);break
    result=dict(robot=robot,task=task,controller='Experimental NVIDIA H2 policy transfer to actual source joint layout',gainScale=gain,actionScale=scale,speed=speed,time=float(d.time),fallAtS=fall,displacement=(d.qpos[:3]-origin).tolist(),objectTravel=(d.xpos[obj]-obj0).tolist(),objectPosition=d.xpos[obj].tolist(),objectTiltDeg=float(np.degrees(np.arccos(np.clip(d.xmat[obj,8],-1,1)))),handleSpringNPerM=spring,handleDampingNsPerM=damping,maximumHandleForceN=gripForce,handleReleased=released,maximumTorqueNm=maximum,wallS=time.time()-start,sourceParametersUnmodified=True,trace=trace)
    (OUT/(robot+f'-agile-{task}-{gain}-{scale}-{speed}-spring{spring}.json')).write_text(json.dumps(result,indent=2));print(json.dumps({k:v for k,v in result.items() if k!='trace'}))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('robot');p.add_argument('--gain',type=float,default=.4);p.add_argument('--scale',type=float,default=1);p.add_argument('--speed',type=float,default=.5);p.add_argument('--seconds',type=float,default=8);p.add_argument('--task',default='walk');p.add_argument('--spring',type=float,default=20);p.add_argument('--damping',type=float,default=2);a=p.parse_args();run(a.robot,a.gain,a.speed,a.seconds,a.scale,a.task,a.spring,a.damping)
