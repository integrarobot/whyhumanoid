import json,hashlib,concurrent.futures,subprocess,pathlib,sys
P=pathlib.Path
rev="c87614185fef57102b9c9dc1d44b5fa7a2a5d844"
packs=["box_cube_a06","storage_crate_plasticBlack_a01"]
meta=P(__file__).resolve().parent
items=[x for n in packs for x in json.loads((meta/(n+'.json')).read_text()) if x['type']=='file']
assert sum(x['size'] for x in items)==90363003
def fetch(x):
 name=x['path'];p=P('originals')/name
 assert name.split('/')[0] in packs and '..' not in name
 p.parent.mkdir(exist_ok=True,parents=True)
 if not p.exists() or p.stat().st_size!=x['size']:
  subprocess.run(['curl','--retry','2','--max-time','90','-fsSL','https://huggingface.co/datasets/nvidia/simready-assets/resolve/'+rev+'/'+name,'-o',str(p)],check=True)
 b=p.read_bytes();sha=hashlib.sha256(b).hexdigest()
 assert len(b)==x['size'] and (sha==x['lfs']['oid'] if 'lfs' in x else hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()==x['oid']),name
 return sha+'  '+name
with concurrent.futures.ThreadPoolExecutor(6) as pool:
 lines=list(pool.map(fetch,items))
assert lines==(meta/'USD.sha256').read_text().splitlines()
print(len(lines))
