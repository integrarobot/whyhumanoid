"""Run from a temporary directory containing originals/. Only the two pinned roots."""
from pathlib import Path
from pxr import Usd, UsdGeom, UsdPhysics, UsdUtils
import hashlib,json,struct,numpy as np
root=Path(__file__).resolve().parents[2]
out=root/'simulators/assets/task-replay/cargo'
rev='c87614185fef57102b9c9dc1d44b5fa7a2a5d844'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def run(key,name):
    pack=Path('originals')/name
    usd,=(pack/'simready_usd').glob('sm_*.usd*')
    license=pack/'.metadata/LICENSE.txt'
    assert sha(license)==sha(out/'LICENSE.txt')=='9ba9550ad48438d0836ddab3da480b3b69ffa0aac7b7878b5a0039e7ab429411'
    info=json.loads(next(pack.rglob('com.nvidia.simready.packaging.json')).read_text())
    assert info['license']=='CC-BY-4.0'
    bom=json.loads(next(pack.rglob('*bom.json')).read_text())['items']
    for row in bom:
        assert sha(pack/row['relative_path'])==row['hash']['sha256']
    layers,assets,missing=UsdUtils.ComputeAllDependencies(str(usd))
    assert not missing and all(Path(f).resolve().is_relative_to(pack.resolve()) for f in [x.realPath for x in layers]+assets)
    s=Usd.Stage.Open(str(usd))
    assert UsdGeom.GetStageMetersPerUnit(s)==UsdPhysics.GetStageKilogramsPerUnit(s)==1 and UsdGeom.GetStageUpAxis(s)=='Z'
    prims=list(Usd.PrimRange.Stage(s,Usd.TraverseInstanceProxies()))
    p,=[v for v in prims if v.IsA(UsdGeom.Mesh)]
    m=UsdGeom.Mesh(p)
    M=np.asarray(UsdGeom.XformCache().GetLocalToWorldTransform(p))
    assert m.GetOrientationAttr().Get()=='rightHanded' and np.linalg.det(M[:3,:3])>0 and m.GetNormalsInterpolation()=='faceVarying'
    R=np.array([[1,0,0],[0,0,-1],[0,1,0]])
    pts=(np.asarray(m.GetPointsAttr().Get())@M[:3,:3]+M[3,:3])@R
    size=np.ptp(pts,axis=0)
    pts-=(pts.min(axis=0)+pts.max(axis=0))/2
    normals=np.asarray(m.GetNormalsAttr().Get())@np.linalg.inv(M[:3,:3]).T@R
    normals/=np.linalg.norm(normals,axis=1)[:,None]
    assert np.isfinite(normals).all()
    counts=list(m.GetFaceVertexCountsAttr().Get())
    ids=np.array(m.GetFaceVertexIndicesAttr().Get())
    assert set(counts)<={3,4} and len(ids)==len(normals)==sum(counts)
    groups=list(UsdGeom.Subset.GetAllGeomSubsets(m))
    palette=[[.51,.29,.12],[.33,.16,.055],[.87,.63,.29]] if key=='box' else [[.045,.067,.086]]
    labels=np.zeros(len(counts),dtype=int)
    for g in groups:
        labels[list(g.GetIndicesAttr().Get())]=2 if 'tape' in g.GetPrim().GetName() else 1 if 'border' in g.GetPrim().GetName() else 0
    triangles=[[] for _ in palette]
    start=0
    for n,group in zip(counts,labels):
        for j in range(1,n-1):triangles[group].extend([start,start+j,start+j+1])
        start+=n
    # Merge only identical position indices and quantized corner normals. Keep sharp seams.
    unique,index=np.unique(np.column_stack([ids,np.rint(normals*32767).astype(int)]),axis=0,return_inverse=True)
    index=index.reshape(-1)
    xyz=pts[unique[:,0]].astype('<f4')
    assert np.allclose(np.ptp(xyz,axis=0),size,atol=1e-6)
    buf=bytearray()
    doc=dict(asset=dict(version='2.0',copyright='NVIDIA SimReady Assets · CC BY 4.0 · visual conversion for Why Humanoid?'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],bufferViews=[],accessors=[],materials=[],meshes=[dict(primitives=[])])
    def add(a,kind,component,**opts):
        i=len(doc['accessors'])
        doc['bufferViews'].append(dict(buffer=0,target=34963 if kind=="SCALAR" else 34962,byteOffset=len(buf),byteLength=a.nbytes))
        doc['accessors'].append(dict(bufferView=i,count=len(a),type=kind,componentType=component,**opts))
        buf.extend(a.tobytes());buf.extend(bytes(-len(buf)%4))
        return i
    pos=add(xyz,'VEC3',5126,min=xyz.min(0).tolist(),max=xyz.max(0).tolist())
    norm=add(unique[:,1:].astype('<i2'),'VEC3',5122,normalized=True)
    doc['bufferViews'][norm]['byteStride']=8
    buf[:]=buf[:xyz.nbytes]+np.column_stack([unique[:,1:],np.zeros(len(unique))]).astype('<i2').tobytes()
    doc['bufferViews'][norm]['byteLength']=len(unique)*8
    doc['extensionsRequired']=doc['extensionsUsed']=['KHR_mesh_quantization']
    for i,(color,t) in enumerate(zip(palette,triangles)):
        assert t
        idx=add(index[t].astype('<u2' if len(unique)<65536 else '<u4'),'SCALAR',5123 if len(unique)<65536 else 5125)
        doc['materials'].append(dict(pbrMetallicRoughness=dict(baseColorFactor=color+[1],metallicFactor=0,roughnessFactor=.74)))
        doc['meshes'][0]['primitives'].append(dict(attributes=dict(POSITION=pos,NORMAL=norm),indices=idx,material=i))
    doc['buffers']=[dict(byteLength=len(buf))]
    raw=json.dumps(doc,separators=(',',':')).encode();raw+=b' '*(-len(raw)%4)
    target=out/(key+'.glb')
    target.write_bytes(struct.pack('<4s4I',b'glTF',2,28+len(raw)+len(buf),len(raw),0x4e4f534a)+raw+struct.pack('<II',len(buf),0x004e4942)+buf)
    attrs={str(q.GetPath()):{a.GetName():str(a.Get()) for a in q.GetAttributes() if a.GetName().startswith('physics:') and a.HasAuthoredValue()} for q in prims if q.HasAPI(UsdPhysics.MassAPI) or q.HasAPI(UsdPhysics.MaterialAPI) or q.HasAPI(UsdPhysics.CollisionAPI)}
    files=[x for x in pack.rglob('*') if x.is_file()]
    return dict(package=info['package_id'],source='https://huggingface.co/datasets/nvidia/simready-assets/tree/'+rev+'/'+name,usd=usd.relative_to('originals').as_posix(),sha256USD=sha(usd),license=info['license'],licenseHash=sha(license),files=len(files),bytes=sum(x.stat().st_size for x in files),bom=len(bom),layers=len(layers),assets=len(assets),unresolved=missing,rigidBody=any(v.HasAPI(UsdPhysics.RigidBodyAPI) for v in prims),usdAuthoredOnly=attrs,xyzGLBmetres=size.tolist(),triangles=sum(map(len,triangles))//3,vertices=len(unique),glb=target.name,glbBytes=target.stat().st_size,sha256GLB=sha(target))
report={k:run(k,n) for k,n in [('box','box_cube_a06'),('crate','storage_crate_plasticBlack_a01')]}
Path(__file__).with_name('audit.json').write_text(json.dumps(report,indent=2)+'\n')
