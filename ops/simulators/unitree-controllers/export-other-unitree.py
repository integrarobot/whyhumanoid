"""Deterministic policy weight export with independent native inference fixtures."""
import json,hashlib,urllib.request
from pathlib import Path
import torch,onnx,numpy as np,yaml,onnxruntime as ort
from onnx import numpy_helper
P=Path(__file__).resolve().parents[3];S=P.parents[1]/'outputs/simulators-real-physics-2026-12-02';O=P/'simulators/assets/physical-unitree-control';rng=np.random.default_rng(42);torch.set_num_threads(1)
for robot in ['h1_2','r1']:
 if robot=='h1_2':
  policy=S/'unitree-rl-gym/deploy/pre_train/h1_2/motion.pt';net=torch.jit.load(str(policy));tensors={k:v.detach().numpy().copy()for k,v in net.state_dict().items()};cfg=yaml.safe_load((S/'unitree-rl-gym/deploy/deploy_mujoco/configs/h1_2.yaml').read_text());src={'url':'https://github.com/unitreerobotics/unitree_rl_gym','commit':'276801e46c5d433564f24658bac64f254b7d2d4b','path':'deploy/pre_train/h1_2/motion.pt','license':'BSD-3-Clause'};fixtures=[]
  with torch.inference_mode():
   for _ in range(3):
    obs=rng.normal(0,.1,47).astype(np.float32);act=net(torch.from_numpy(obs)[None]).numpy()[0];fixtures.append({'observation':obs.tolist(),'action':act.tolist(),'hidden':net.hidden_state.numpy().ravel().tolist(),'cell':net.cell_state.numpy().ravel().tolist()})
  cfg['jointNames']=['left_hip_yaw_joint','left_hip_pitch_joint','left_hip_roll_joint','left_knee_joint','left_ankle_pitch_joint','left_ankle_roll_joint','right_hip_yaw_joint','right_hip_pitch_joint','right_hip_roll_joint','right_knee_joint','right_ankle_pitch_joint','right_ankle_roll_joint'];kind='lstm';(O/'UNITREE-RL-LICENSE').write_bytes((S/'unitree-rl-gym/LICENSE').read_bytes())
 else:
  policy=S/'r1-spacemit.onnx';g=onnx.load(policy);tensors={t.name:numpy_helper.to_array(t)for t in g.graph.initializer};cfg=yaml.safe_load((S/'r1-spacemit.yaml').read_text())['rl_policy']['onnx_infer']['policies']['motion'];cfg['jointNames']=next(x.value for x in g.metadata_props if x.key=='joint_names').split(',');src={'url':'https://github.com/spacemit-robotics/humanoid_unitree_r1','policyUrl':'https://archive.spacemit.com/spacemit-ai/model_zoo/rl/humanoid_unitree_r1/motion/policy.onnx','license':'Apache-2.0','licenseScope':'Repository LICENSE/NOTICE; repository declares bundled policy resources and download script. External policy archive has no separate per-file licence.','source':'unitree_rl_mjlab exported 2026-03-20_14-29-13','repositoryCommit':'4c03fd3f8588699ca065aa0ae9f640667b190ec4','licenceBasis':'Apache-2.0 component describes bundled policy resources and publishes this exact archive URL; NOTICE credits unitree_rl_mjlab. No separate per-policy licence or restriction was found.'};net=ort.InferenceSession(str(policy),providers=['CPUExecutionProvider']);fixtures=[]
  for _ in range(3):
   obs=rng.normal(0,.1,83).astype(np.float32);act=net.run(None,{'obs':obs[None]})[0][0];fixtures.append({'observation':obs.tolist(),'action':act.tolist()})
  kind='mlp-normalized'
 values=[];desc={}
 for k,a in tensors.items():
  a=np.asarray(a,dtype='<f4');desc[k]={'offset':sum(x.size for x in values),'shape':list(a.shape),'length':a.size};values.append(a.ravel())
 data=np.concatenate(values).astype('<f4').tobytes();(O/(robot+'-walk.f32')).write_bytes(data);(O/(robot+'-walk.json')).write_text(json.dumps({'id':robot+'-walk','kind':kind,'source':src,'sourceSha256':hashlib.sha256(policy.read_bytes()).hexdigest(),'sha256':hashlib.sha256(data).hexdigest(),'tensors':desc,'config':cfg},indent=2));(P/'ops/simulators/unitree-controllers'/(robot+'-network-fixtures.json')).write_text(json.dumps(fixtures));print(robot,len(data))
