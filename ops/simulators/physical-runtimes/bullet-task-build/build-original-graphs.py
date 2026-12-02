import argparse
import json
import math
import hashlib
from pathlib import Path
import numpy as np
import scipy
from scipy.spatial import ConvexHull

parser = argparse.ArgumentParser(description='Regenerate and certify original-vertex G1 collision graphs; compare the asset by default.')
parser.add_argument('input_directory',type=Path,help='Temporary inputs from export-hull-inputs.mjs')
parser.add_argument('repository_root',type=Path,help='Repository containing the reviewed public asset')
parser.add_argument('--write',action='store_true',help='Explicitly replace the public asset after all hulls certify')
args = parser.parse_args()
base,root = args.input_directory,args.repository_root
data = json.loads((base/'active-mesh-graphs.json').read_text())
directions = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
for i in range(4096):
    z = 1-2*(i+.5)/4096
    radius = math.sqrt(1-z*z)
    angle = i*2.399963229728653
    directions.append([radius*math.cos(angle),radius*math.sin(angle),z])
directions = np.asarray(directions,dtype=np.float64)
records = []
for row in data:
    raw = np.asarray(row['rawPoints'],dtype=np.float64).reshape(-1,3)
    record = dict(compiledMeshId=row['id'],name=row['name'],rawVertexCount=len(raw),
        rawFloat32Sha256=hashlib.sha256(raw.astype('<f4').tobytes()).hexdigest())
    try:
        hull = ConvexHull(raw)  # No QJ, no joggle, no quantization.
        ids = hull.vertices
        points = raw[ids]
        local = {int(global_id):i for i,global_id in enumerate(ids)}
        adjacency = [set() for _ in ids]
        for triangle in hull.simplices:
            a,b,c = [local[int(i)] for i in triangle]
            adjacency[a].update((b,c));adjacency[b].update((a,c));adjacency[c].update((a,b))
        seen,pending = {0},[0]
        while pending:
            for nxt in adjacency[pending.pop()]:
                if nxt not in seen:
                    seen.add(nxt);pending.append(nxt)
        assert len(seen)==len(ids)
        maximum_outside = -float('inf')
        for start in range(0,len(raw),128):
            distance = raw[start:start+128]@hull.equations[:,:3].T+hull.equations[:,3]
            maximum_outside = max(maximum_outside,float(np.max(distance)))
        support_error = 0.
        for start in range(0,len(directions),128):
            axis = directions[start:start+128].T
            support_error = max(support_error,float(np.max(np.abs(np.max(raw@axis,axis=0)-np.max(points@axis,axis=0)))))
        assert maximum_outside<=1e-12 and support_error<=1e-12
        offsets,neighbors = [0],[]
        for adjacent in adjacency:
            neighbors.extend(sorted(adjacent));offsets.append(len(neighbors))
        record.update(status='certified',vertexIndices=[int(i) for i in ids],offsets=offsets,neighbors=neighbors,
            certificate=dict(connected=True,reciprocal=True,maximumOutsidePlaneM=maximum_outside,
                toleranceM=1e-12,supportMaximumErrorM=support_error,supportDirections=4102))
    except Exception as error:
        record.update(status='raw-fallback',reason=str(error))
    records.append(record)
    print(json.dumps({key:value for key,value in record.items() if key not in ['vertexIndices','offsets','neighbors']}),flush=True)
metadata = json.loads((base/'source-metadata.json').read_text())
asset = dict(schema='bullet-source-hulls-v1',**metadata,
    generator=dict(name='scipy.spatial.ConvexHull',version=scipy.__version__,options='SciPy default Qt; no QJ, no joggle, no coordinate quantization'),
    graphFormat='vertexIndices index unchanged raw vertices. offsets has vertexCount+1 entries; neighbors contains local vertex IDs in CSR order.',
    scope='An acceleration structure for the existing raw-vertex convex shape. Original coordinates, collision margins and physics parameters are unchanged. Certification uses double-precision facet tests at 1e-12 m and 4102 sampled support directions. A missing, mismatched or uncertified graph must fall back to all raw vertices.',
    meshes=records)
candidate = (json.dumps(asset,separators=(',',':'))+'\n').encode('utf-8')
(base/'original-graphs-candidate.json').write_bytes(candidate)
public = root/'simulators/assets/physical-controllers/g1-bullet-hulls.json'
if not all(r['status']=='certified' for r in records):
    raise SystemExit('Some hulls failed certification. Inspect the temporary candidate; the public asset was not changed.')
if args.write:
    public.write_bytes(candidate)
elif public.read_bytes()!=candidate:
    raise SystemExit('Generated hull asset differs from the reviewed asset. Inspect the temporary candidate; use --write only for an intentional update.')
print(json.dumps(dict(mode='write' if args.write else 'compare',passed=True,meshes=len(records),bytes=len(candidate),sha256=hashlib.sha256(candidate).hexdigest())))
