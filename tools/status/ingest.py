"""Add the cut of a successful run to status/history.json. Run at the root of a clean branch from main:
gh api repos/integrarobot/whyhumanoid/actions/jobs/JOB_ID/logs | python3 tools/status/ingest.py
The log is only a transport: totals are measured again from the public files of the same revision."""
import json,subprocess,sys
from pathlib import Path
from capture import append,at,publish,validate
from catalogue import measure,require

def ingest(doc,row,read=at):
    validate(doc,doc['metrics'])
    require(row['utc']>doc['days'][-1]['utc'],'not newer than the published cut')
    new=dict(doc,days=append(doc['days'],row))
    validate(new,doc['metrics'])
    require(new['days'][-1]==row,'cut not added')
    meta,_,counts,release=measure(lambda p:read(row['sha'],p))
    require(meta==doc['metrics'] and counts==row['counts'] and release==row['release'],'totals differ from the published revision')
    return new

if __name__=='__main__':
    rows=[l.split('STATUS_ROW ',1)[1] for l in sys.stdin if 'STATUS_ROW {' in l]
    require(len(rows)==1,'expected one cut in the log')
    row=json.loads(rows[0]);dest=Path('status/history.json')
    require(subprocess.run(['git','merge-base','--is-ancestor',row['sha'],'origin/main']).returncode==0,'revision not in main')
    publish(dest,ingest(json.loads(dest.read_text()),row))
    print('added',row['utc'],row['sha'],len(row['delta']),'comparable')
