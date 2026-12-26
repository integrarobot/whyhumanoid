import unittest,json,tempfile
from pathlib import Path
from unittest.mock import patch
from catalogue import index,measure,SOURCES
from capture import capture,previous,diff,append,validate
class Status(unittest.TestCase):
    def setUp(self):
        self.doc=json.loads(Path('status/history.json').read_text())
    def test_duplicate(self):
        with self.assertRaises(ValueError): index([dict(id=1),dict(id='1')],'id')
    def test_zero_net(self):
        self.assertEqual(diff({'a':1,'b':0},{'a':2,'c':0},True),[1,1,1])
        self.assertEqual(diff({'a':1},{'a':2},False),[0,None,0])
    def test_window(self):
        first={'utc':'2026-01-01T06:00:00Z','sha':'a','api':{}}
        builds=[dict(updated_at=first['utc'],commit='a')]
        cut='2026-01-02T06:00:00Z'
        self.assertIsNone(previous([],cut,builds))
        self.assertIsNone(previous([first],'2026-01-03T06:00:00Z',builds))
        self.assertIsNone(previous([first],'2026-01-02T05:59:59Z',builds))
        self.assertEqual(previous([first],cut,builds),first)
        self.assertIsNone(previous([first],cut,[dict(updated_at=first['utc'],commit='b')]))
        self.assertEqual(append([first],dict(first,utc='2026-01-01T07:00:00Z')),[first])
    def test_failure(self):
        with tempfile.TemporaryDirectory() as d,patch('capture.pages',return_value=[{'commit':'a'*40}]),patch('capture.fetch',return_value=b'wrong'):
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
            self.assertEqual(days[0]['delta'],{})
            self.assertEqual(days[1]['delta']['cases'],[0,0,0])
            self.assertIsNone(days[1]['api']['records'])
            self.assertEqual(days[2]['delta'],{})
