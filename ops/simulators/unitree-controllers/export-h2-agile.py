"""Deterministic extraction of NVIDIA's published H2 ONNX MLP; no retraining."""
import json,struct,hashlib
from pathlib import Path
import onnx,numpy as np,yaml,onnxruntime as ort
from onnx import numpy_helper
P=Path(__file__).resolve().parents[3];S=P.parents[1]/'outputs/simulators-real-physics-2026-12-02/nvidia-agile-h2';O=P/'simulators/assets/physical-unitree-control';O.mkdir(exist_ok=True)
g=onnx.load(S/'agile_velocity.onnx').graph;init={t.name:numpy_helper.to_array(t) for t in g.initializer};cfg=yaml.safe_load((S/'agile_velocity.yaml').read_text());mcfg=cfg['models']['Velocity-H2-History-v0'];floats=[];tensors={}
for n in g.initializer:
 a=init[n.name]
 if a.dtype==np.float32:
  tensors[n.name]={'offset':sum(x.size for x in floats),'shape':list(a.shape),'length':a.size};floats.append(a.ravel())
buf=np.concatenate(floats).astype('<f4').tobytes();(O/'h2-agile.f32').write_bytes(buf)
b=(S/'agile_velocity_initial_values.safetensors').read_bytes();n=struct.unpack('<Q',b[:8])[0];hdr=json.loads(b[8:8+n]);initial={k.split('/')[-1]:np.frombuffer(b[8+n+a['data_offsets'][0]:8+n+a['data_offsets'][1]],dtype=np.float32).reshape(a['shape']).tolist() for k,a in hdr.items() if k!='__metadata__'}
spec={'schema':'physical-policy-v1','id':'nvidia-agile-h2-transfer','source':'https://huggingface.co/nvidia/agile_wbc_unitree_h2','commit':'222da1dfecdb708fb77a64096451ce162feec2da','sourceSha256':hashlib.sha256((S/'agile_velocity.onnx').read_bytes()).hexdigest(),'sha256':hashlib.sha256(buf).hexdigest(),'tensors':tensors,'initial':initial,'nodes':[{'op':x.op_type,'inputs':list(x.input),'outputs':list(x.output),'attributes':{a.name:onnx.helper.get_attribute_value(a).decode() if isinstance(onnx.helper.get_attribute_value(a),bytes) else onnx.helper.get_attribute_value(a) for a in x.attribute}} for x in g.node],'config':cfg}
# int constants retained in JSON, including graph shape/index constants.
spec['constants']={k:a.tolist() for k,a in init.items() if a.dtype!=np.float32}
(O/'h2-agile.json').write_text(json.dumps(spec,indent=2));(O/'NVIDIA-LICENSE').write_bytes((S/'LICENSE').read_bytes());(O/'NVIDIA-NOTICE').write_bytes((S/'NOTICE').read_bytes())
net=ort.InferenceSession(str(S/'agile_velocity.onnx'));rng=np.random.default_rng(42);feed={k:np.array(v,np.float32) for k,v in initial.items()};fixtures=[]
for i in range(3):
 for x in net.get_inputs():
  if x.name in initial:continue
  feed[x.name]=rng.normal(0,.1,x.shape).astype(np.float32)
 feed['robot_root_quat_w']=np.array([[.02,-.03,.01,.999]],np.float32);feed['robot_root_quat_w']/=np.linalg.norm(feed['robot_root_quat_w']);feed['robot_joint_pos']=np.array([cfg['agile']['articulations']['robot']['default_joint_pos']],np.float32)+rng.normal(0,.05,(1,31)).astype(np.float32)
 out=dict(zip([x.name for x in net.get_outputs()],net.run(None,feed)));fixtures.append({'input':{k:v.tolist() for k,v in feed.items()},'output':{k:v.tolist() for k,v in out.items()}})
 for k in initial:feed[k]=out[k.replace('_in','_out')]
(P/'ops/simulators/unitree-controllers/h2-network-fixtures.json').write_text(json.dumps(fixtures));print('written',len(buf),tensors.keys())
