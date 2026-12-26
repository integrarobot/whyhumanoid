"""Add the cut of one successful run to status/history.json. Run at the root of a clean branch from current main:
python3 tools/status/ingest.py RUN_ID
Nothing in the log is trusted. The run is checked with GitHub, and every figure is measured again: totals and changes from
the revisions GitHub Pages was serving at the cut and 24 hours before it, API totals from the public API."""
import datetime as dt,json,re,subprocess,sys
from pathlib import Path
from capture import append,at,compare,date,previews,publish,served,validate
from catalogue import measure,require

REPO='repos/integrarobot/whyhumanoid/'
WORKFLOW='.github/workflows/catalogue-status.yml'
MAX_AGE=dt.timedelta(hours=36)

def ingest(doc,row,run,job,builds,api,now,read=at):
    validate(doc,doc['metrics'])
    require(run['path'].split('@')[0]==WORKFLOW and run['head_branch']=='main' and run['event'] in ('schedule','workflow_run','workflow_dispatch')
        and run['repository']['full_name']=='integrarobot/whyhumanoid' and run['head_repository']['full_name']=='integrarobot/whyhumanoid','not a measurement run on main')
    require(run['status']=='completed' and run['conclusion']=='success','run not successful')
    require(job['run_id']==run['id'] and job['name']=='measure' and job['conclusion']=='success','not the measurement job')
    require(set(row)==set('utc sha counts release api delta model'.split()),'unexpected fields')
    cut=date(row['utc'])
    require(date(job['started_at'])<=cut<=date(job['completed_at']) and now-MAX_AGE<=cut<=now,'cut outside its run or too old')
    current=next((b['commit'] for b in builds if date(b['updated_at'])<=cut),None)
    require(row['sha']==current,'revision was not the one published at the cut')
    last=doc['days'][-1]
    require(row['utc']>last['utc'],'not newer than the published cut')
    require(row['delta'] or not last['delta'] or row['utc'][:10]>last['utc'][:10],'would replace a comparison with none')
    meta,sets,counts,release=measure(lambda p:read(row['sha'],p))
    require(meta==doc['metrics'] and counts==row['counts'] and release==row['release'],'totals differ from the published revision')
    require(row['delta']==compare(row,served(row['utc'],builds),read,meta,sets),'changes differ from the published revisions')
    require(all(n is None or n==api[k] for k,n in row['api'].items()),'API totals cannot be confirmed')
    new=dict(doc,days=append(doc['days'],row))
    validate(new,doc['metrics'])
    require(new['days'][-1]==row and all(r in new['days'] for r in doc['days'] if r['utc'][:10]<row['utc'][:10]),'earlier days changed')
    return new

def gh(path):return subprocess.check_output(['gh','api',REPO+path])
def deployments(cut):
    # Successful GitHub Pages deployments, newest first, back to the one served 24 hours before the cut.
    out=[]
    for page in range(1,11):
        for d in json.loads(gh('deployments?environment=github-pages&per_page=50&page=%d'%page)):
            done=[s['created_at'] for s in json.loads(gh('deployments/%d/statuses'%d['id'])) if s['state']=='success']
            if done:out.append(dict(commit=d['sha'],updated_at=min(done)))
            if done and date(min(done))<=cut-dt.timedelta(days=1):return sorted(out,key=lambda b:b['updated_at'],reverse=True)
    raise ValueError('no deployment record 24 hours earlier')

def main(run_id):
    require(re.fullmatch('[0-9]+',run_id),'invalid run')
    run=json.loads(gh('actions/runs/'+run_id))
    jobs=[j for j in json.loads(gh('actions/runs/'+run_id+'/jobs'))['jobs'] if j['name']=='measure']
    require(len(jobs)==1,'expected one measurement job')
    rows=[l.split('STATUS_ROW ',1)[1] for l in gh('actions/jobs/%d/logs'%jobs[0]['id']).decode().splitlines() if 'STATUS_ROW {' in l]
    require(len(rows)==1,'expected one cut in the log')
    row=json.loads(rows[0]);dest=Path('status/history.json')
    publish(dest,ingest(json.loads(dest.read_text()),row,run,jobs[0],deployments(date(row['utc'])),previews(),dt.datetime.now(dt.timezone.utc)))
    print('added',row['utc'],row['sha'],len(row['delta']),'comparable')

if __name__=='__main__':main(sys.argv[1])
