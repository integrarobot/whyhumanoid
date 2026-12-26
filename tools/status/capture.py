"""Run at the repository root. Network reads use a constant allowlist. No D1 access."""
import concurrent.futures as cf
import datetime as dt
import os,re,subprocess,time
import xml.etree.ElementTree as ET
from pathlib import Path
import json
from catalogue import measure,require,SOURCES,digest
UTC=dt.timezone.utc
def date(v):return dt.datetime.fromisoformat(v.replace('Z','+00:00'))
def fetch(url):
    return subprocess.check_output(['curl','--fail','--silent','--retry','2','--max-time','45',url])
BUILDS='https://api.github.com/repos/integrarobot/whyhumanoid/pages/builds?per_page=100'
def builds_json():
    # Public data. Shared runners can exhaust the anonymous quota: then use the job's own read-only token, on stdin.
    try:return fetch(BUILDS)
    except subprocess.CalledProcessError:
        token=os.getenv('GITHUB_TOKEN')
        if not token:raise
        return subprocess.run(['curl','--fail','--silent','--max-time','45','-H','@-',BUILDS],input=('Authorization: Bearer '+token).encode(),stdout=subprocess.PIPE,check=True).stdout
def pages():
    rows=json.loads(builds_json())
    good=sorted((r for r in rows if r['status']=='built'),key=lambda x:x['updated_at'],reverse=True)
    require(good and all(re.fullmatch('[0-9a-f]{40}',r['commit']) for r in good),'no public deployment')
    return good
def at(sha,p):
    require(re.fullmatch('[0-9a-f]{40}',sha) and p in SOURCES,'invalid reference')
    return subprocess.check_output(['git','show',sha+':'+p])
def diff(before,after,changes):
    a,b=before.keys(),after.keys()
    return [len(b-a),sum(before[k]!=after[k] for k in a&b) if changes else None,len(a-b)]
def served(cut,builds):
    # The revision GitHub Pages was serving exactly 24 hours before the cut, from its own build record (newest first).
    boundary=date(cut)-dt.timedelta(days=1)
    return next((b['commit'] for b in builds if date(b['updated_at'])<=boundary),None)
def earlier(sha,read,meta):
    # Same metric contract or no comparison: an older revision may lack a source or define a metric differently.
    try:old,sets=measure(lambda p:read(sha,p))[:2]
    except (ValueError,KeyError,TypeError,ET.ParseError,subprocess.SubprocessError):return None
    return sets if old==meta else None
def compare(row,old,read,meta,sets):
    # Changes of one cut against the revision served 24 hours before it. {} when that is unknown or not comparable.
    before=sets if old==row['sha'] else earlier(old,read,meta) if old else None
    return {} if before is None else {k:diff(before[k],v,meta[k][-1]) for k,v in sets.items()}
def complete(history,builds,read):
    # Fill a comparison that is missing from an existing cut. Its instant, revision and totals stay as measured.
    out=[]
    for r in history:
        if not r['delta'] and served(r['utc'],builds):
            meta,sets,counts,_=measure(lambda p:read(r['sha'],p))
            if digest(meta)==r['model'] and counts==r['counts']:r=dict(r,delta=compare(r,served(r['utc'],builds),read,meta,sets))
        out.append(r)
    return out
def append(history,snap):
    # Latest measurement per UTC day. A retry without a comparison never replaces the same content already measured.
    if history and history[-1]['utc']==snap['utc'] and not history[-1]['delta'] and dict(snap,delta={})==history[-1]:return history[:-1]+[snap]
    if history and history[-1]['utc']>=snap['utc']:return history
    if history and history[-1]['sha']==snap['sha'] and history[-1]['utc'][:10]==snap['utc'][:10] and not snap['delta']:return history
    return [r for r in history if r['utc'][:10]!=snap['utc'][:10]]+[snap]
def publish(dest,data):
    tmp=dest.with_suffix('.tmp')
    tmp.write_text(json.dumps(data,separators=(',',':'))+'\n')
    os.replace(tmp,dest)
def previews():
    api={}
    for field,key in [('deployments','records'),('humanoids','hum')]:
        try:
            n=json.loads(fetch('https://whyhumanoid-premium.javier-198.workers.dev/v1/datasets/'+field+'/preview'))['total_rows']
            require(type(n)==int and n>=0,'unexpected API response')
            api[key]=n
        except (ValueError,KeyError,TypeError,subprocess.SubprocessError):api[key]=None
    return api
def capture(dest,read=at,clock=lambda:dt.datetime.now(UTC)):
    history=json.loads(dest.read_text())['days'] if dest.exists() else []
    builds=pages()
    sha=builds[0]['commit']
    def validated(p):
        for wait in (20,20,None): # a new deployment can take a moment to reach every edge
            live=fetch('https://whyhumanoid.com/'+p)
            if live==read(sha,p):return p,live
            if wait:time.sleep(wait)
        raise ValueError('web differs from deployed revision: '+p)
    with cf.ThreadPoolExecutor(4) as pool: raw=dict(pool.map(validated,SOURCES))
    meta,sets,counts,conflicts=measure(raw.__getitem__)
    api=previews()
    cut=clock().isoformat(timespec='seconds').replace('+00:00','Z')
    require(pages()[0]['commit']==sha and date(builds[0]['updated_at'])<=date(cut),'deployment changed')
    snap=dict(utc=cut,sha=sha,counts=counts,release=conflicts,api=api,delta={},model=digest(meta))
    snap['delta']=compare(snap,served(cut,builds),read,meta,sets)
    days=append(complete(history,builds,read) if history else history,snap)
    if days!=history:publish(dest,dict(version=1,metrics=meta,days=days))
    print(len(counts),'metrics,',len(days),'days,',len(snap['delta']),'comparable')

def validate(doc,meta):
    require(set(doc)=={'metrics','version','days'} and doc['version']==1 and doc['metrics']==meta,'different metric contract')
    last=''
    def count(n):return type(n)==int and 0<=n<10**10
    for r in doc['days']:
        require(set(r)==set('utc sha counts release api delta model'.split()),'unexpected fields')
        require(re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ',r['utc']) and date(r['utc']) and last<r['utc'][:10],'invalid cut')
        last=r['utc'][:10]
        require(re.fullmatch('[a-f0-9]{40}',r['sha']) and r['model']==digest(meta),'invalid model')
        require(r['counts'].keys()==meta.keys() and all(map(count,r['counts'].values())),'invalid totals')
        require(r['release'].keys()<=meta.keys() and all(map(count,r['release'].values())),'invalid manifest')
        require(set(r['api'])=={'records','hum'} and all(n is None or count(n) for n in r['api'].values()),'invalid preview')
        require(r['delta'].keys()<=meta.keys() and all(type(v)==list and len(v)==3 and count(v[0]) and count(v[2]) and (v[1] is None or count(v[1])) for v in r['delta'].values()),'invalid changes')
    require(last,'empty history')
    return doc

def run():
    dest=Path('status/history.json')
    base=json.loads(dest.read_text())
    validate(base,base['metrics'])
    cache=Path('.status-cache/history.json')
    if cache.exists():
        saved=validate(json.loads(cache.read_text()),base['metrics'])
        if saved['days'][-1]['utc']>base['days'][-1]['utc']:
            require({r['utc'][:10] for r in base['days']}<={r['utc'][:10] for r in saved['days']},'reconcile divergent days')
            base=saved
    cache.parent.mkdir(exist_ok=True)
    publish(cache,base)
    capture(cache)
    new=validate(json.loads(cache.read_text()),base['metrics'])
    publish(dest,new)
    print('STATUS_ROW',json.dumps(new['days'][-1],separators=(',',':'))) # read by ingest.py from the job log
    if os.getenv('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:
            r=new['days'][-1]
            print('## Public cut',r['utc'],'\n\nMetric | Total | New | Edited | Removed\n---|---:|---:|---:|---:',file=f)
            for k,m in new['metrics'].items():
                print(m[0],r['counts'][k],*['—' if n is None else n for n in r['delta'].get(k,[None]*3)],sep=' | ',file=f)

if __name__=='__main__':run()
