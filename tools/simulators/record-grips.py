"""Generate a local Rerun 0.47 recording from two unmodified Rapier JSON exports."""
import json,sys,pathlib
import rerun as rr
root=pathlib.Path(__file__).parent
trials=json.loads((root/'grips.json').read_text())
assert len(trials)==2 and trials[0]['held'] and not trials[1]['held']
rr.init("whyhumanoid_grip",spawn=False)
rr.save(str(root/'rr-lab/grips.rrd'))
rr.log("scene",rr.ViewCoordinates.RIGHT_HAND_Y_UP,static=True)
rr.log("scene/bench",rr.Boxes3D(centers=[[0,-.013,0]],half_sizes=[[.34,.013,.11]],colors=[[70,80,95]]),static=True)
for j in range(0,721,8):
 rr.set_time("trial",duration=j/240)
 for i,t in enumerate(trials):
  label=['Firm','Slippery'][i]
  f=t['frames'][j]
  dx=(i-.5)*.32
  def xyz(pos):
   return [pos['x']+dx,pos['y'],pos['z']]
  rr.log('scene/'+label+'/cube',rr.Boxes3D(centers=[xyz(f['p'])],half_sizes=[[.04]*3],quaternions=[rr.Quaternion(xyzw=[f['q'][k] for k in 'xyzw'])],colors=[[255,166,43] if not i else [103,200,215]]))
  rr.log('scene/'+label+'/pads',rr.Boxes3D(centers=[xyz(f['left']),xyz(f['right'])],half_sizes=[[.009,.035,.04]]*2,colors=[[199,205,215]]))
  rr.log('lift_mm/'+label,rr.Scalars(f['lift']))
rr.disconnect()
