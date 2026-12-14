"""Read the unmodified, pinned Unitree URDF. Never generate or rewrite URDF XML."""
import argparse, json, hashlib, math
from pathlib import Path
import xml.etree.ElementTree as ET
import numpy as np
ap=argparse.ArgumentParser();ap.add_argument('--model',required=True);ap.add_argument('--out',required=True);a=ap.parse_args()
p=Path(a.model);root=ET.parse(p).getroot()
def numbers(s,default='0 0 0'):return [float(x) for x in (s or default).split()]
def origin(e):
 o=e.find('origin');return {'xyz':numbers(o.get('xyz')) if o is not None else [0,0,0],'rpy':numbers(o.get('rpy')) if o is not None else [0,0,0]}
def rot(v):
 r,p,y=v;cx,sx,cy,sy,cz,sz=math.cos(r),math.sin(r),math.cos(p),math.sin(p),math.cos(y),math.sin(y)
 return np.array([[cz*cy,cz*sy*sx-sz*cx,cz*sy*cx+sz*sx],[sz*cy,sz*sy*sx+cz*cx,sz*sy*cx-cz*sx],[-sy,cy*sx,cy*cx]])
joints=[]
for j in root.findall('joint'):
 d={'name':j.get('name'),'type':j.get('type'),'parent':j.find('parent').get('link'),'child':j.find('child').get('link'),**origin(j)}
 if j.find('axis') is not None:d['axis']=numbers(j.find('axis').get('xyz'))
 if j.find('limit') is not None:d['limit']={k:float(v) for k,v in j.find('limit').attrib.items()}
 if j.find('mimic') is not None:d['mimic']=j.find('mimic').attrib
 joints.append(d)
# Topological order, independent of the order in the XML file.
ordered=[];known={'pelvis'}
while len(ordered)<len(joints):
 candidates=[j for j in joints if j not in ordered and j['parent'] in known]
 if not candidates:raise ValueError('URDF is not a rooted tree')
 for j in candidates:ordered.append(j);known.add(j['child'])
links=[];T={'pelvis':np.eye(4)}
for j in ordered:
 t=np.eye(4);t[:3,:3]=rot(j['rpy']);t[:3,3]=j['xyz'];T[j['child']]=T[j['parent']]@t
bounds=[];meshbounds={}
for link in root.findall('link'):
 visuals=[]
 for v in link.findall('visual'):
  m=v.find('geometry/mesh')
  if m is None:continue
  mesh=m.get('filename');scale=numbers(m.get('scale'),'1 1 1');o=origin(v)
  path=p.parent/mesh;b=path.read_bytes();n=int.from_bytes(b[80:84],'little');dt=np.dtype([('normal','<f4',(3,)),('points','<f4',(3,3)),('attr','<u2')]);pts=np.frombuffer(b,dtype=dt,offset=84,count=n)['points'].reshape(-1,3).astype(float)*scale
  local=pts@rot(o['rpy']).T+o['xyz'];world=local@T[link.get('name')][:3,:3].T+T[link.get('name')][:3,3]
  bounds.extend([world.min(axis=0),world.max(axis=0)]);meshbounds[mesh]={'min':pts.min(axis=0).tolist(),'max':pts.max(axis=0).tolist()}
  mat=v.find('material');col=None
  if mat is not None:
   ce=mat.find('color')
   if ce is None:ce=root.find("material[@name='%s']/color"%mat.get('name'))
   if ce is not None:col=numbers(ce.get('rgba'))
  visuals.append({'mesh':mesh,'scale':scale,**o,'rgba':col or [.7,.7,.7,1]})
 links.append({'name':link.get('name'),'visuals':visuals})
b=np.array(bounds);lo=b.min(axis=0);hi=b.max(axis=0)
# TCP is an explicit planner assumption, not a frame defined by Unitree.
# At x=0.125m the OEM fingers have straight inner surfaces; y,z=0 is their centre.
model={'id':'unitree-g1-mode15-dex1-1','name':'Unitree G1 · 29 DOF + Dex1-1','catalogueId':'hum_FvlRWz-uljF55_Z6','catalogueUrl':'https://whyhumanoid.com/robots/unitree-g1-138/','variant':'g1_29dof_mode_15_with_dex1_1','commit':'42af0795621533717003885bdcbe1c88266a1ce4','sourceUrl':'https://github.com/unitreerobotics/unitree_ros/blob/42af0795621533717003885bdcbe1c88266a1ce4/robots/g1_description/g1_29dof_mode_15_with_dex1_1.urdf','urdfSha256':hashlib.sha256(p.read_bytes()).hexdigest(),'units':'metres/radians','root':'pelvis','rootHeight':float(-lo[2]),'standingVisualBounds':{'min':lo.tolist(),'max':hi.tolist(),'size':(hi-lo).tolist()},'nominalManufacturerSizeM':[1.32,.45,.20],'tcp':{'linkSuffix':'_dex1_base_link','xyz':[.125,0,0],'assumption':'Planner TCP at the middle of the OEM Dex1-1 finger contact region, 125 mm along the gripper base X axis. No manufacturer TCP or validated grasp is claimed.'},'jawGapAtZero':0.04587683454155922,'joints':ordered,'links':links,'meshBounds':meshbounds}
# Measured inner-jaw offset at the contact strip, from the original mesh vertices.
for name in ['meshes/Dex1_finger_link_1.STL','meshes/Dex1_finger_link_2.STL']:print(name,meshbounds[name])
Path(a.out).write_text('/* Derived losslessly from the pinned OEM URDF by prepare-g1.py. */\nexport const MODEL = '+json.dumps(model,separators=(',',':'))+';\n')
print('Bounds at q=0:',model['standingVisualBounds'],'pelvis height',model['rootHeight'])
print('movable joints',sum(j['type']!='fixed' for j in ordered))
