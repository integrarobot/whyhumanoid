"""Replan scratch IK from the measured WASM walking state, never reset the real robot."""
import sys,json
import numpy as np
from ik import build
from source_model import OUT
robot=sys.argv[1];recover='--recovery' in sys.argv;seed=json.loads((OUT/(robot+('-recovery-seed' if recover else '-approach-seed')+'.json')).read_text());m,d,s,js,r,feet,hands,offset,x,handpos,solve,setx=build(robot,seed=seed);start=handpos();height=x[2];goal=start.copy();goal[1]=seed['handGoal'];frames=[]
for alpha in np.linspace(0,1,51):
    target=start*(1-alpha)+goal*alpha
    if alpha==0:diagnostic=dict(cost=0,handError=0,footError=0,comError=0)
    else:x,diagnostic=solve(x,target,(1-alpha)*height+alpha*.35,progress=float(alpha))
    frames.append(dict(alpha=float(alpha),configuration=x.tolist(),target=target.tolist(),diagnostic=diagnostic))
    if len(frames)%10==1:print(robot,round(float(alpha),2),diagnostic)
result=dict(robot=robot,controllerScope='Scratch IK replanned from actual WASM walking seed. Joint targets only; stored root poses are not played back.',joints=[j['name']for j in js],frames=frames,comGoal=seed['com'][:2],objectPosition=seed['objectPosition'],approach={k:seed.get(k)for k in['walkSeconds','settleSeconds','recoverySeconds','displacement','distanceReduction','yaw']});(OUT/(robot+('-recovery-plan.json' if recover else '-approach-plan.json'))).write_text(json.dumps(result,indent=2))
