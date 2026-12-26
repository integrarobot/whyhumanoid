import unittest,json,tempfile
from pathlib import Path
from unittest.mock import patch
from catalogue import index,measure,SOURCES
from capture import capture,served,diff,append,complete,validate
from ingest import ingest
class Status(unittest.TestCase):
    def setUp(self):
        self.doc=json.loads(Path('status/history.json').read_text())
    def test_duplicate(self):
        with self.assertRaises(ValueError): index([dict(id=1),dict(id='1')],'id')
    def test_zero_net(self):
        self.assertEqual(diff({'a':1,'b':0},{'a':2,'c':0},True),[1,1,1])
        self.assertEqual(diff({'a':1},{'a':2},False),[0,None,0])
    def test_window(self):
        first={'utc':'2026-01-01T06:00:00Z','sha':'a','api':{},'delta':{}}
        builds=[dict(updated_at='2026-01-01T09:00:00Z',commit='b'),dict(updated_at=first['utc'],commit='a')]
        self.assertIsNone(served('2026-01-02T05:59:59Z',builds))
        self.assertEqual(served('2026-01-02T06:00:00Z',builds),'a')
        self.assertEqual(served('2026-01-02T09:00:00Z',builds),'b')
        self.assertEqual(append([first],dict(first,utc='2026-01-01T07:00:00Z')),[first])
        # A publication earlier in the day must not discard the comparison made at the end of that day.
        late=dict(first,utc='2026-01-01T23:47:00Z',delta={'cases':[1,0,0]})
        self.assertEqual(append([first],late),[late])
    def test_failure(self):
        with tempfile.TemporaryDirectory() as d,patch('capture.pages',return_value=[{'commit':'a'*40}]),patch('capture.fetch',return_value=b'wrong'),patch('capture.time.sleep'):
            dest=Path(d)/'history.json'
            dest.write_bytes(b'{"days":[]}')
            with self.assertRaises(ValueError):capture(dest,read=lambda *_:b'right')
            self.assertEqual(dest.read_bytes(),b'{"days":[]}')
    def test_private(self):
        validate(self.doc,self.doc['metrics'])
        for key in ('counts','release','api','delta'):
            with self.assertRaises(ValueError):
                row=self.doc['days'][0][key]
                with patch.dict(row,hum='private'):validate(self.doc,self.doc['metrics'])
    def test_inventory(self):
        self.assertEqual(len(SOURCES),len(set(SOURCES)))
        def read(p):
            raw=Path(p).read_bytes()
            if p=='data/humanoids-catalogue.json':
                body=json.loads(raw)
                body['records'][0]['unrelated']='private-sentinel'
                return json.dumps(body)
            return raw
        meta,sets,counts,release=measure(read)
        self.assertEqual(meta,self.doc['metrics'])
        self.assertNotIn('private-sentinel',json.dumps([meta,counts,release]))
        self.assertEqual(counts['cases'],sum(v for k,v in counts.items() if k.startswith('status-')))
    def test_end_to_end(self):
        import datetime as dt
        base=self.doc['days'][0]
        build={'commit':base['sha'],'updated_at':base['utc']}
        def get(url):
            if '/v1/datasets/' in url: return b'{}'
            return Path(url.split('.com/',1)[1]).read_bytes()
        with tempfile.TemporaryDirectory() as d,patch('capture.pages',return_value=[build]),patch('capture.fetch',side_effect=get):
            dest=Path(d)/'history.json'
            for offset in [0,1,1,3]:
                clock=lambda:dt.datetime.fromisoformat(base['utc'].replace('Z','+00:00'))+dt.timedelta(days=offset)
                capture(dest,read=lambda sha,p:Path(p).read_bytes(),clock=clock)
            days=validate(json.loads(dest.read_text()),self.doc['metrics'])['days']
            self.assertEqual(len(days),3)
            self.assertEqual(days[2]['utc'][:10],(dt.date.fromisoformat(base['utc'][:10])+dt.timedelta(days=3)).isoformat())
            self.assertEqual(days[0]['delta'],{}) # no build recorded 24 hours earlier
            self.assertEqual(days[1]['delta']['cases'],[0,0,0])
            self.assertIsNone(days[1]['api']['records'])
            self.assertEqual(days[2]['delta']['cases'],[0,0,0])
    def test_changes(self):
        # Yesterday's revision lacks one robot, holds one that is gone today and one with another value.
        import datetime as dt
        base=self.doc['days'][0];cut=dt.datetime(2026,12,26,23,47,tzinfo=dt.timezone.utc)
        builds=[dict(commit='b'*40,updated_at='2026-12-26T10:00:00Z'),dict(commit='a'*40,updated_at='2026-12-25T10:00:00Z')]
        def read(sha,p,broken=False):
            raw=Path(p).read_bytes()
            if sha[0]=='a' and p=='data/humanoids-catalogue.json':
                if broken:raise ValueError('missing')
                d=json.loads(raw);r=d['records'];gone=dict(r[0],id='gone-test');r[1]=dict(r[1],Robot='Earlier name');r[0]=gone
                return json.dumps(d)
            return raw
        def get(url):return b'{}' if '/v1/' in url else Path(url.split('.com/',1)[1]).read_bytes()
        for broken,want in ((False,[1,1,1]),(True,None)):
            with tempfile.TemporaryDirectory() as d,patch('capture.pages',return_value=builds),patch('capture.fetch',side_effect=get):
                dest=Path(d)/'history.json';capture(dest,read=lambda s,p:read(s,p,broken),clock=lambda:cut)
                self.assertEqual(json.loads(dest.read_text())['days'][0]['delta'].get('hum'),want)
    def test_first_cut(self):
        # 26 December 2026: Pages had been serving another revision for over 24 hours, so its comparison is known.
        self.assertTrue(all(r['delta'] for r in self.doc['days'][:1]))
        first=self.doc['days'][0]
        self.assertEqual(len(first['delta']),72)
        self.assertTrue(all(v in ([0,0,0],[0,None,0]) for v in first['delta'].values()))
    def test_complete(self):
        meta,_,counts,release=measure(lambda p:Path(p).read_bytes())
        row=dict(self.doc['days'][0],utc='2026-12-26T06:22:01Z',counts=counts,release=release,delta={})
        here=lambda sha,p:Path(p).read_bytes()
        builds=[dict(commit='b'*40,updated_at='2026-12-24T16:18:58Z')]
        full=complete([row],builds,here)
        self.assertEqual(len(full),1)
        self.assertEqual(dict(full[0],delta={}),row)
        self.assertEqual(full[0]['delta']['cases'],[0,0,0])
        self.assertEqual(append([row],full[0]),full)            # same instant: completed, not duplicated
        self.assertEqual(append(full,row),full)                 # never emptied again
        self.assertEqual(append(full,dict(full[0],delta={'cases':[9,0,0]})),full)
        self.assertEqual(append([row],dict(full[0],counts={})),[row])
        self.assertEqual(complete([row],[dict(commit='b'*40,updated_at='2026-12-25T07:00:00Z')],here),[row])
        self.assertEqual(complete([dict(row,counts=dict(counts,hum=1))],builds,here)[0]['delta'],{})
    def test_ingest(self):
        import datetime as dt
        A,B='a'*40,'b'*40
        def read(sha,p):
            raw=Path(p).read_bytes()
            if sha==A and p=='data/humanoids-catalogue.json':
                d=json.loads(raw);d['records'].pop();return json.dumps(d)
            return raw
        meta,_,counts,release=measure(lambda p:Path(p).read_bytes())
        last=self.doc['days'][-1];doc=dict(self.doc,days=[dict(last,utc='2026-12-26T06:22:01Z')])
        builds=[dict(commit=B,updated_at='2026-12-27T10:00:00Z'),dict(commit=A,updated_at='2026-12-26T10:00:00Z')]
        delta={k:[0,0 if meta[k][-1] else None,0] for k in last['delta']};delta['hum']=[1,0,0]
        row=dict(last,utc='2026-12-27T23:48:00Z',sha=B,counts=counts,release=release,api={'records':5,'hum':6},delta=delta)
        repo={'full_name':'integrarobot/whyhumanoid'}
        run=dict(id=7,path='.github/workflows/catalogue-status.yml',head_branch='main',event='schedule',status='completed',conclusion='success',repository=repo,head_repository=repo)
        job=dict(run_id=7,name='measure',conclusion='success',started_at='2026-12-27T23:47:10Z',completed_at='2026-12-27T23:48:20Z')
        now=dt.datetime(2026,12,28,0,30,tzinfo=dt.timezone.utc);api={'records':5,'hum':6}
        go=lambda doc=doc,row=row,run=run,job=job,builds=builds,api=api,now=now:ingest(doc,row,run,job,builds,api,now,read)
        self.assertEqual(go()['days'],doc['days']+[row])
        self.assertEqual(go(row=dict(row,api={'records':None,'hum':6}))['days'][-1]['api']['records'],None)
        same=dict(row,utc='2026-12-27T01:00:00Z')
        self.assertEqual(go(doc=dict(doc,days=doc['days']+[same]))['days'],doc['days']+[row])
        window=dict(job,started_at='2026-12-01T00:00:00Z',completed_at='2100-01-01T00:00:00Z')
        bad={
            'future':dict(row=dict(row,utc='2099-01-01T23:47:00Z'),job=window),
            'outside its run':dict(row=dict(row,utc='2026-12-27T22:00:00Z')),
            'too old':dict(now=now+dt.timedelta(days=2)),
            'invented additions':dict(row=dict(row,delta=dict(delta,hum=[999999,0,0]))),
            'hidden comparison':dict(row=dict(row,delta={})),
            'altered API':dict(row=dict(row,api={'records':999999,'hum':6})),
            'altered total':dict(row=dict(row,counts=dict(counts,hum=counts['hum']+1))),
            'altered manifest':dict(row=dict(row,release={'hum':1})),
            'extra field':dict(row=dict(row,note='x')),
            'other revision':dict(row=dict(row,sha=A)),
            'already published':dict(doc=dict(doc,days=doc['days']+[row])),
            'failed run':dict(run=dict(run,conclusion='failure')),
            'other workflow':dict(run=dict(run,path='.github/workflows/ci.yml')),
            'other branch':dict(run=dict(run,head_branch='x')),
            'pull request':dict(run=dict(run,event='pull_request')),
            'fork':dict(run=dict(run,head_repository={'full_name':'x/whyhumanoid'})),
            'other job':dict(job=dict(job,run_id=8)),
        }
        for name,change in bad.items():
            with self.subTest(name),self.assertRaises(ValueError):go(**change)
