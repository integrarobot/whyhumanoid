"""Export measured-seed scratch plans; never use root references as live states.

Run after approach-plan.py. The checked descriptor keeps the explicitly authored
walking/recovery timings and gains; this command replaces only reach references,
planning diagnostics and object placement from the measured seed.
"""
import json,sys
from pathlib import Path
import numpy as np
from ik import build
from source_model import OUT

robot=sys.argv[1]
recover='--recovery' in sys.argv
prefix={'limx_luna':'luna','bxi_elf2':'elf2'}[robot]
kind='recovery' if recover else 'approach'
plan_path=OUT/(robot+'-'+kind+'-plan.json')
plan=json.loads(plan_path.read_text())
seed=json.loads((OUT/(robot+'-'+kind+'-seed.json')).read_text())
path=Path(__file__).resolve().parents[3]/'simulators/assets/physical-luna-elf-control'/(prefix+'-approach-pickup.json')
spec=json.loads(path.read_text())
model,data,manifest,joints,root,feet,hands,offsets,x,handpos,solve,setx=build(robot,seed=seed)
for frame in plan['frames']:
    setx(np.array(frame['configuration']))
    errors=np.linalg.norm(handpos()-np.array(frame['target']),axis=1)
    frame['diagnostic']['rightHandErrorM']=float(errors[1])
    frame['diagnostic']['freeLeftHandDriftM']=float(errors[0])
spec['references']=[frame['configuration'][6:] for frame in plan['frames']]
spec['scratchRootReferences']=[frame['configuration'][:6] for frame in plan['frames']]
spec['maximumPlanningHandErrorM']=max(frame['diagnostic']['rightHandErrorM'] for frame in plan['frames'])
spec['maximumFreeLeftHandPlanningDriftM']=max(frame['diagnostic']['freeLeftHandDriftM'] for frame in plan['frames'])
spec['planningScope']='Right-hand IK residual only. The left arm is free to counterbalance. Stored root references belong to scratch planning data and are never imposed on the live free base.'
spec['comGoal']=plan['comGoal']
spec['object']['initialPosition']=plan['objectPosition']
plan_path.write_text(json.dumps(plan,indent=2)+'\n')
path.write_text(json.dumps(spec,indent=2)+'\n')
print(json.dumps({'robot':robot,'references':len(spec['references']),'maximumRightHandErrorM':spec['maximumPlanningHandErrorM'],'maximumFreeLeftHandDriftM':spec['maximumFreeLeftHandPlanningDriftM'],'object':spec['object']}))
