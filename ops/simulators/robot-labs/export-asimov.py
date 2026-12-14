"""Prepare versioned assets and a transparent MLP export from official Asimov artifacts."""
from pathlib import Path
import hashlib,json,re,shutil,sys
import numpy as np
import onnx
from onnx import numpy_helper
import onnxruntime as ort
import yaml

import argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--sources',type=Path,required=True)
parser.add_argument('--stage',type=Path,required=True)
parser.add_argument('--vectors',type=Path,required=True)
args=parser.parse_args()
RAW=args.sources
STAGE=args.stage
DEST=STAGE/'simulators/assets/robot-labs/asimov-1'
DEST.mkdir(parents=True,exist_ok=True)
ROBOT_REF='35ae7b3581ce36762bfddb00b8fc5e7c957ee7fa'
robot=RAW/f'github/asimovinc/asimov-1/{ROBOT_REF}'
viewer=RAW/'github/asimovinc/humanoid-policy-viewer/main'
shutil.copytree(robot/'sim-model',DEST/'model/sim-model',dirs_exist_ok=True)
shutil.copyfile(robot/'HARDWARE-LICENSE.txt',DEST/'HARDWARE-LICENSE.txt')
shutil.copyfile(viewer/'LICENSE',DEST/'POLICY-LICENSE.txt')

class Loader(yaml.SafeLoader):pass
def tagged(l,t,n):
    # Treat Python-specific YAML tags as plain data. Never import or execute a tag.
    return l.construct_sequence(n) if isinstance(n,yaml.SequenceNode) else l.construct_mapping(n) if isinstance(n,yaml.MappingNode) else l.construct_scalar(n)
Loader.add_multi_constructor('tag:yaml.org,2002:python/',tagged)

names=json.loads((viewer/'public/examples/checkpoints/asimov/reference_policy_config.json').read_text())['policy_joint_names']
def match(mapping,name):
    matches=[v for p,v in mapping.items() if re.fullmatch(p,name)]
    if len(matches)!=1:raise ValueError((name,matches))
    return matches[0]

reports=[]
for short,repo in [('whole-body','asimov1-locomotion-26-09-24'),('legs-only','asimov1-locomotion-26-10-17-upper-body-blind')]:
    src=RAW/'huggingface'/repo
    env=yaml.load((src/'env.yaml').read_text(),Loader=Loader)
    meta=json.loads((src/'api.json').read_text())
    graph=onnx.load(src/'policy.onnx')
    onnx.checker.check_model(graph)
    dm={x.key:x.value for x in graph.metadata_props}
    action=env['actions']['joint_pos'];init=env['scene']['robot']['init_state']
    defaults=[match(init['joint_pos'],name)for name in names]
    groups={p:v for v in env['scene']['robot']['actuators'].values() for p in v['joint_names_expr']}
    actuators=[match(groups,name)for name in names]
    recipe=[]
    for key,term in env['observations']['policy'].items():
        if not isinstance(term,dict):continue
        params=term['params'];kind='angularVelocity' if key=='base_ang_vel' else 'gravity' if key=='projected_gravity' else 'command' if key=='command' else 'positions' if key.startswith('joint_pos_') else 'velocities' if key.startswith('joint_vel_') else 'actions' if key=='actions' else None
        if kind is None or term.get('history_length',0):raise ValueError(f'Unsupported observation: {key}')
        joints=params.get('asset_cfg',{}).get('joint_names',[])
        recipe.append({'name':key,'kind':kind,'scale':term.get('scale')or 1,'indices':[names.index(n)for n in joints],'trainingDelay':{k:v for k,v in params.items() if k.endswith('lag')}})
    tensors={t.name:numpy_helper.to_array(t).astype('<f4')for t in graph.graph.initializer}
    values=[];layers=[];offset=0
    for i,node in enumerate(graph.graph.node):
        if node.op_type=='Elu':continue
        if node.op_type!='Gemm':raise ValueError(f'Unsupported ONNX op: {node.op_type}')
        attributes={a.name:onnx.helper.get_attribute_value(a)for a in node.attribute}
        if attributes!={'alpha':1.0,'beta':1.0,'transB':1}:raise ValueError(attributes)
        w,b=tensors[node.input[1]],tensors[node.input[2]]
        layer={'inputs':w.shape[1],'outputs':w.shape[0],'weightsOffset':offset,'biasOffset':offset+w.size,'activation':'elu' if i+1<len(graph.graph.node) and graph.graph.node[i+1].op_type=='Elu' else 'linear'}
        values.extend([w.ravel(),b.ravel()]);offset+=w.size+b.size;layers.append(layer)
    flat=np.concatenate(values).astype('<f4');(DEST/f'{short}.f32').write_bytes(flat.tobytes())
    config={'schemaVersion':1,'id':short,'repo':f'Menlo/{repo}','revision':meta['sha'],'licence':'BSD-3-Clause','sourceModelRevision':ROBOT_REF,
        'inputSize':int(dm['obs_dim']),'outputSize':int(dm['action_dim']),'jointNames':names,'actionJointIndices':[names.index(n)for n in action['joint_names']],
        'recipe':recipe,'defaultPositions':defaults,'stiffness':[a['stiffness']for a in actuators],'damping':[a['damping']for a in actuators],
        'effortLimits':[a['effort_limit']for a in actuators],'armatures':[a['armature']for a in actuators],
        'actionScale':[match(action['scale'],n)for n in action['joint_names']], 'targetClip':[next((v for p,v in action['clip'].items()if re.fullmatch(p,n)),None)for n in action['joint_names']],
        'initial':{k:init[k]for k in ['pos','rot','lin_vel','ang_vel']},'timestep':env['sim']['dt'],'decimation':env['decimation'],
        'delayPhysicsSteps':2,'trainingDelayPhysicsSteps':[0,5],'observationDelayPhysicsSteps':0,
        'layers':layers,'weights':f'{short}.f32','onnxMetadata':dm,
        'limits':['The exported model does not record a checked training robot revision. This model revision is the official viewer fixture, not a verified training match.','The experiment uses a fixed 10 ms actuator delay and instantaneous, noiseless observations; training randomisation is not reproduced.','Leg-only mode holds the other 11 body joints at the training default pose; it does not reproduce random upper-body training motion.']}
    if config['inputSize']!=sum(3 if r['kind']in ['angularVelocity','gravity','command']else config['outputSize']if r['kind']=='actions'else len(r['indices'])for r in recipe):raise ValueError('Observation width mismatch')
    for key,source in [('actionScale','action_scale'),('stiffness','joint_stiffness'),('damping','joint_damping')]:
        actual=config[key] if key=='actionScale' else [config[key][i]for i in config['actionJointIndices']]
        if not np.allclose(actual,json.loads(dm[source]),atol=1e-5):raise ValueError(f'{key}: YAML / metadata mismatch')
    (DEST/f'{short}.json').write_text(json.dumps(config,indent=2)+'\n')
    shutil.copyfile(src/'env.yaml',DEST/f'{short}.env.yaml')
    shutil.copyfile(src/'agent.yaml',DEST/f'{short}.agent.yaml')
    # Test vectors computed with the unmodified ONNX, independent of browser code.
    session=ort.InferenceSession(str(src/'policy.onnx'),providers=['CPUExecutionProvider'])
    rng=np.random.default_rng(20261214)
    vectors=[np.zeros(config['inputSize'],dtype=np.float32)]+[rng.uniform(-2,2,config['inputSize']).astype(np.float32)for _ in range(12)]
    reports.append({'id':short,'policyOnnxSha256':hashlib.sha256((src/'policy.onnx').read_bytes()).hexdigest(),'inputName':session.get_inputs()[0].name,'vectors':[{'input':x.tolist(),'output':session.run(None,{session.get_inputs()[0].name:x.reshape(1,-1)})[0].ravel().tolist()}for x in vectors]})

files=[]
for file in sorted(DEST.rglob('*')):
    if file.is_file() and file.name != 'manifest.json':
        b=file.read_bytes();files.append({'path':str(file.relative_to(DEST)),'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()})
manifest={'schemaVersion':1,'id':'asimov-1','robotRevision':ROBOT_REF,'source':'https://github.com/asimovinc/asimov-1/tree/'+ROBOT_REF,'model':'model/sim-model/xmls/asimov_1.xml','rootBody':'pelvis_link','configurationNote':'23 controlled body joints; neck fixed in the source fixture. The current hardware documentation describes 25 powered joints.','files':files,'policies':['whole-body','legs-only'],'licences':{'model':'CERN-OHL-S-2.0','policy':'BSD-3-Clause'},'checkedAt':'2026-12-14'}
(DEST/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
args.vectors.write_text(json.dumps(reports)+'\n')
print(json.dumps({'files':len(files),'bytes':sum(f['bytes']for f in files),'policies':[{'id':p['id'],'onnxSha256':p['policyOnnxSha256']}for p in reports]}))
