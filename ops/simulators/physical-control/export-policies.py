"""Export pinned, licensed TorchScript tensors as float32 data for browser inference.
No network code is converted or copied from TorchScript: JS evaluates the documented
layers; fixtures compare it with the original Torch model.
"""
from pathlib import Path
import sys,json,hashlib,shutil
import numpy as np,torch
import argparse
ap=argparse.ArgumentParser();ap.add_argument('--source',required=True);ap.add_argument('--destination',required=True);ap.add_argument('--fixtures',required=True);args=ap.parse_args()
r=Path(args.source).resolve();sys.path.insert(0,str(r/'deploy'))
from g1_box_deploy import layout,locomotion
from g1_box_deploy.policy_io import Motion
out=Path(args.destination).resolve();out.mkdir(parents=True,exist_ok=True)
def write_model(kind,file):
 p=torch.jit.load(str(file));params={**dict(p.named_parameters()),**dict(p.named_buffers())};floats=[];desc={};offset=0
 for name,tensor in params.items():
  a=tensor.detach().numpy().astype('<f4').reshape(-1);desc[name]={'offset':offset,'length':int(a.size),'shape':list(tensor.shape)};offset+=a.size;floats.append(a)
 binary=np.concatenate(floats).astype('<f4').tobytes();filename=f'g1-lsy-{kind}.f32';(out/filename).write_bytes(binary)
 cfg={'schemaVersion':1,'kind':kind,'weights':filename,'weightsSha256':hashlib.sha256(binary).hexdigest(),'tensors':desc,'source':{'repo':'https://github.com/learnsyslab/g1-mocap-free-box-locomanipulation','commit':'9c0213de26f92fa924fbf69497fc701f750b394c','policySha256':hashlib.sha256(file.read_bytes()).hexdigest(),'licence':'Apache-2.0','licenceFile':'LSY-LICENSE.txt','noticeFile':'LSY-NOTICE.txt','thirdPartyNotices':'THIRD-PARTY-NOTICES.md'},'jointNames':layout.BODY_JOINTS,'isaacJointNames':layout.ISAAC_JOINT_ORDER,'ddsToIsaac':layout.DDS_TO_ISAAC.tolist(),'isaacToDds':layout.ISAAC_TO_DDS.tolist(),'defaultPositionDds':layout.DEFAULT_POS_DDS.tolist(),'period':.02}
 if kind=='box':
  cfg.update({'kp':layout.KP_DDS.tolist(),'kd':layout.KD_DDS.tolist(),'actionScale':layout.ACTION_SCALE_DDS.tolist(),'normalizerEps':p.obs_normalizer.eps,'spatialTemperature':p.cnns._modules['0'].spatial_softmax.temperature,'convLayers':[{'name':f'cnns.0.cnn.{i}','stride':list(p.cnns._modules['0'].cnn._modules[str(i)].stride),'padding':list(p.cnns._modules['0'].cnn._modules[str(i)].padding)}for i in [0,2,4]],'denseLayers':['mlp.0','mlp.2','mlp.4','mlp.6'],'camera':{'width':64,'height':48,'fovyDeg':58,'farM':2.5,'nearM':.168,'name':'d435_depth'}})
 else:cfg.update({'kp':locomotion.LOCO_KP_DDS.tolist(),'kd':locomotion.LOCO_KD_DDS.tolist(),'actionScale':[.25]*29,'denseLayers':['mlp.0','mlp.2','mlp.4','mlp.6'],'history':5})
 (out/f'g1-lsy-{kind}.json').write_text(json.dumps(cfg,separators=(',',':')))
 rng=np.random.default_rng(42);obs=rng.normal(size=154 if kind=='box' else 480).astype(np.float32);img=rng.uniform(.1,1,size=(48,64)).astype(np.float32)
 with torch.inference_mode():expected=p(torch.from_numpy(obs)[None],[torch.from_numpy(img)[None,None]])[0].numpy() if kind=='box' else p(torch.from_numpy(obs)[None])[0].numpy()
 return{'kind':kind,'observation':obs.tolist(),'depthNormalized':img.reshape(-1).tolist()if kind=='box' else None,'expected':expected.tolist()}
fixtures=[write_model('box',r/'deploy/policy/policy.pt'),write_model('walk',r/'deploy/policy/locomotion.pt')]
Path(args.fixtures).write_text(json.dumps(fixtures,separators=(',',':')))
motion=Motion(r/'deploy/policy/motion.npz');raw=np.load(r/'deploy/policy/motion.npz');data={'schemaVersion':1,'fps':motion.fps,'frames':motion.n_frames,'command':motion.command.tolist(),'pdTarget':motion.pd_target.tolist(),'anchorQuaternionWxyz':motion.anchor_quat_w.tolist(),'initial':{'rootPosition':motion.root_pos0.tolist(),'rootQuaternionWxyz':motion.root_quat0.tolist(),'jointNames':layout.BODY_JOINTS,'jointPositions':motion.joint_pos0_isaac[layout.ISAAC_TO_DDS].tolist(),'objectPosition':motion.object_pos0.tolist(),'objectQuaternionWxyz':motion.object_quat0.tolist()},'object':{'halfExtents':np.asarray(raw['object_geom_size']).tolist(),'massKg':float(np.asarray(raw['object_mass']).reshape(-1)[0]),'friction':float(np.asarray(raw['object_friction']).reshape(-1)[0])},'scope':'Reference joint positions/velocities, actuator PD targets and torso orientation for residual motor policy. Root/body/object world trajectories are never imposed during stepping.'}
(out/'g1-lsy-motion.json').write_text(json.dumps(data,separators=(',',':')))
for a,b in [('LICENSE','LSY-LICENSE.txt'),('NOTICE','LSY-NOTICE.txt'),('THIRD_PARTY_NOTICES.md','THIRD-PARTY-NOTICES.md')]:shutil.copyfile(r/a,out/b)
print('Exported',[(p.name,p.stat().st_size)for p in out.iterdir()])
