"""Native source-model controller experiments. Only actuator controls are written after reset."""
import argparse,json,time,os
from pathlib import Path
import numpy as np
import mujoco as mj

REPO=Path(__file__).resolve().parents[3]
OUT=Path(os.environ.get('WH_CONTROL_OUTPUT',REPO.parents[1]/'outputs/simulators-task-controllers-2026-12-02/luna-elf'))

def load(robot,xml_transform=None,task='pickup'):
    folder=REPO/'simulators/assets/physical-models'/robot
    manifest=json.loads((folder/'manifest.json').read_text())
    xml=(OUT/(robot+('-transport' if task=='transport' else '')+'.xml')).read_text()
    if xml_transform:xml=xml_transform(xml)
    assets={a['path']:(folder/a['path']).read_bytes() for a in manifest['assets'] if Path(a['path']).suffix.lower() in ['.stl','.obj','.png','.jpg','.msh']}
    model=mj.MjModel.from_xml_string(xml,assets);data=mj.MjData(model)
    mj.mj_forward(model,data)
    robot_names={l['name'] for l in manifest['links']}
    minimum=np.inf
    for g in range(model.ngeom):
        b=model.geom_bodyid[g]
        if mj.mj_id2name(model,mj.mjtObj.mjOBJ_BODY,b) not in robot_names or not model.geom_contype[g]:continue
        R=data.geom_xmat[g].reshape(3,3);z=data.geom_xpos[g,2]
        if model.geom_type[g]==mj.mjtGeom.mjGEOM_MESH:
            mid=model.geom_dataid[g];v=model.mesh_vert[model.mesh_vertadr[mid]:model.mesh_vertadr[mid]+model.mesh_vertnum[mid]]
            minimum=min(minimum,np.min(z+v@R[2]))
        elif model.geom_type[g]==mj.mjtGeom.mjGEOM_BOX:minimum=min(minimum,z-np.sum(np.abs(R[2])*model.geom_size[g]))
        else:minimum=min(minimum,z-model.geom_rbound[g])
    data.qpos[2]-=minimum-.003
    mj.mj_forward(model,data)
    joints=[]
    for a in range(model.nu):
        j=model.actuator_trnid[a,0];name=mj.mj_id2name(model,mj.mjtObj.mjOBJ_JOINT,j)
        joints.append(dict(name=name,q=int(model.jnt_qposadr[j]),v=int(model.jnt_dofadr[j]),a=a,cap=float(model.actuator_ctrlrange[a,1])))
    return model,data,manifest,joints

def run(robot,kp=500,kd=30,seconds=8,gravity=True,stable=True):
    model,data,manifest,joints=load(robot);root=mj.mj_name2id(model,mj.mjtObj.mjOBJ_BODY,manifest['rootLink'])
    ref=data.qpos.copy(); trace=[];max_torque=0;start=time.time();fall=None
    print(robot,'base',data.xpos[root], 'com',data.subtree_com[root])
    for b in range(model.nbody):
        name=mj.mj_id2name(model,mj.mjtObj.mjOBJ_BODY,b)
        if any(s in (name or '') for s in ['ankle','wrist','elb','hand']):print(name,data.xpos[b].round(4))
    P=np.zeros(model.nv);D=np.zeros(model.nv);M=np.zeros((model.nv,model.nv));dt=model.opt.timestep
    for j in joints:
        leg=any(s in j['name'] for s in ['hip','knee','ankle','waist']);P[j['v']]=kp if leg else kp*.2;D[j['v']]=kd if leg else kd*.2
    for step in range(round(seconds/model.opt.timestep)):
        if stable:
            mj.mj_fullM(model,data,M)
            delta=np.zeros(model.nv)
            for j in joints:delta[j['v']]=ref[j['q']]-data.qpos[j['q']]
            G=np.zeros(model.nv)
            if gravity:
                for j in joints:G[j['v']]=data.qfrc_bias[j['v']]
            p=P*(delta-dt*data.qvel);v=-D*data.qvel
            accel=np.linalg.solve(M+np.diag(D*dt),-data.qfrc_bias+p+v+G+data.qfrc_constraint)
            tau=p+v-D*accel*dt+G
        for j in joints:
            leg=any(s in j['name'] for s in ['hip','knee','ankle','waist'])
            gain=kp if leg else kp*.2;damp=kd if leg else kd*.2
            force=tau[j['v']] if stable else gain*(ref[j['q']]-data.qpos[j['q']])-damp*data.qvel[j['v']]+(data.qfrc_bias[j['v']] if gravity else 0)
            data.ctrl[j['a']]=np.clip(force,-j['cap'],j['cap'])
        max_torque=max(max_torque,float(np.max(np.abs(data.ctrl))))
        mj.mj_step(model,data)
        if step%50==0:trace.append(dict(time=data.time,base=data.xpos[root].tolist(),com=data.subtree_com[root].tolist(),qpos=data.qpos.tolist()))
        if data.xpos[root,2]<.3:fall=float(data.time);break
    result=dict(robot=robot,controller='source-bounded mass-matrix stable PD plus joint gravity bias' if stable else 'source-bounded explicit PD',kp=kp,kd=kd,seconds=float(data.time),fallAtS=fall,base=data.xpos[root].tolist(),maxTorqueNm=max_torque,elapsedWallS=time.time()-start,trace=trace)
    (OUT/(robot+'-stand.json')).write_text(json.dumps(result,indent=2));print(json.dumps({k:v for k,v in result.items() if k!='trace'}))
    return result

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('robot',choices=['limx_luna','bxi_elf2']);p.add_argument('--kp',type=float,default=500);p.add_argument('--kd',type=float,default=30);p.add_argument('--seconds',type=float,default=8);p.add_argument('--no-gravity',action='store_true');p.add_argument('--explicit',action='store_true');a=p.parse_args();run(a.robot,a.kp,a.kd,a.seconds,not a.no_gravity,not a.explicit)
