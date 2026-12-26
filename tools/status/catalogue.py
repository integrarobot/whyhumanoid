"""Only fixed, public inputs. Stable identities and row digests never leave the job."""
import hashlib, json, xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit

SOURCES=Path(__file__).with_name('sources.txt').read_text().splitlines()
def require(ok, msg):
    if not ok: raise ValueError(msg)

def digest(x):
    return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest()

def index(rows, key):
    result={}
    for row in rows:
        ident=key(row) if callable(key) else row[key]
        require(type(ident) in (int,str) and str(ident).strip() and str(ident) not in result,'missing or duplicate identity')
        result[str(ident)]=digest({k:v for k,v in row.items() if k not in ('_row','position','sheet_row')})
    return result

def measure(read):
    meta,sets={},{}
    docs={p[5:-5]:json.loads(read(p)) for p in SOURCES if p.startswith('data/')}
    def add(code,label,section,src,rows,key,unit,changes=True):
        require(code not in sets,'duplicate metric')
        items=index(rows,key)
        sets[code]=items
        meta[code]=[label,section,'/'+('data/'+src+'.json' if src!='sitemap.xml' else src),unit,changes]
    def table(code,label,section,src,field,key,unit=None):
        rows=docs[src][field] if field else docs[src]
        require(isinstance(rows,list) and rows,code+' unavailable')
        add(code,label,section,src,rows,key,unit or 'Distinct '+key.replace('_',' ')+' entries')
    table('hum','Humanoid robots','humanoids','humanoids-catalogue','records','id','Published catalogue IDs, including records outside the release summary')
    table('companies','Companies','companies','companies/search','documents','row_id','Company search profiles by row ID')
    for role,name in [('maker','Makers'),('customer_operator','Customer operators'),('manufacturer_operator','Manufacturer operators'),('customer_investor','Customer investors'),('technology_partner','Technology partners')]:
        add(role,name,'companies','public/projection',[{'id':r['id']} for r in docs['public/projection']['companies'] if r['roles'].get(role)],'id','Companies in the deployment projection with this role. Roles overlap.',False)
    for kind,name in [('other-robots','Other robots'),('software','Software directory')]:
        src='preview/'+kind
        rows=docs[src]['rows']
        require(all(type(r['canonical'])==bool for r in rows),'missing canonical flag')
        identity=lambda r:digest([r['list'],r['name'],r['url']])
        add(kind,name,kind,src,[r for r in rows if r['canonical']],identity,'Canonical listings by list, name and URL. Renames can appear as replacement.')
        if kind=='other-robots':
            for t,label in [('edubot','Education listings'),('other_robot','General robot listings')]:
                add(t,label,kind,src,[r for r in rows if r['list']==t],identity,'Other robots directory subset by source list, name and URL')
    table('records','Deployment evidence','deployments','preview/deployments','rows','record_id','Source claims, including repeated coverage of one case')
    src='deployments/robot-scope'
    cases=[r for r in docs[src]['entries'] if r['deployment_case']]
    require(len(cases)>0,'missing cases')
    add('cases','Deployment cases','deployments',src,cases,'entry_id','One deployment ID across all sources. Case changes track the case summary.')
    by={}
    for r in docs['preview/deployments']['rows']:
        k=r['deployment_id']; by[k]=by.get(k,0)+1
    require(by=={r['entry_id']:r['deployment_case']['records'] for r in cases},'case and evidence mismatch')
    for k,name in [('op','In operation'),('pilot','Pilot or trial'),('ann','Announced'),('unc','Unconfirmed'),('undated','Undated')]:
        add('status-'+k,name,'deployments',src,[r for r in cases if r['status']['key']==k],'entry_id','Latest dated status group. Entries and exits include reclassifications.')
    require(sum(len(sets['status-'+k]) for k in ['op','pilot','ann','unc','undated'])==len(cases),'unknown status')
    for k in ['humanoid','other']:
        add('scope-'+k,'Cases including '+k+' robots','deployments',src,[r for r in cases if k in r['scopes']],'entry_id','Cases by documented scope. Mixed cases occur in both groups.')
    for line in TABLES.strip().splitlines():
        code,label,section,src,field,key=line.split('|')
        table(code,label,section,src,field,key)
    people={i['name'].strip().casefold() for e in docs['investment/funding-events']['events'] for i in e['investors']}
    add('investors','Named investors','investment','investment/funding-events',[{'name':n} for n in people],'name','Distinct reported names ignoring case, without corporate alias inference',False)
    tabs={r['id']:r for r in docs['preview/index']['tabs']}
    for k in ['deployments','software','hardware','stocks','other-robots','entities','task-evaluations']:
        require(len(docs['preview/'+k]['rows'])==tabs[k]['preview_entries'],k+' coverage mismatch')
    require(len(sets['providers'])==tabs['integrators']['preview_entries'],'integrator mismatch')
    # Count-only datasets have no public row identity. Do not synthesize a delta.
    totals={}
    for k,label,section in [('container-handling','Container handling','deployments'),('evidence-links','Evidence links','deployments'),('data-space','Data space','datasets'),('component-software','Component software','components')]:
        n=tabs[k]['entries_total'];require(type(n)==int and n>=0,'missing published count')
        totals[k]=n
        meta[k]=[label,section,'/data/preview/index.json','Published count only. No identity comparison.',False]
    root=ET.fromstring(read('sitemap.xml'))
    urls=[urlsplit(n.text) for n in root.findall('{*}url/{*}loc')]
    require(urls and all(u.netloc=='whyhumanoid.com' for u in urls),'invalid sitemap')
    paths=[{'path':u.path} for u in urls]
    for section,name in [("news","News stories"),("blog","Blog entries"),("wiki","Wiki entries")]:
        def item(path):
            parts=path.strip('/').split('/')
            if section=='news': return len(parts)==3 and parts[0]=='news' and parts[-1].isdigit()
            return len(parts)==2 and parts[0]==section and not parts[1].isdigit()
        entries=[p for p in paths if item(p['path'])]
        add(section,name,section,"sitemap.xml",entries,"path","Sitemap item URLs excluding root and year archives. Renames count as replacements.",False)
    add('daily','Daily editions','news','sitemap.xml',[p for p in paths if p['path'].startswith('/news/daily/')],'path','Dated Daily URLs',False)
    for section,title in [('', 'Site pages'),('wiki','Wiki'),('news','News'),('blog','Blog'),('research','Research'),('investment','Investment'),('reports','Studies'),('simulators','Simulators'),('planner','Planner'),('es','Spanish')]:
        part=[p for p in paths if not section or p['path'].startswith('/'+section+'/')]
        require(part,'missing '+section)
        add('pages-'+section,title+' · URLs',section,'sitemap.xml',part,'path','Canonical sitemap URLs including indexes. Moves count as removal and addition. Page edits unavailable.',False)
    totals.update({k:len(v) for k,v in sets.items()})
    release=docs['public/release']['counts']
    conflicts={k:release[r] for k,r in [('hum','humanoids'),('cases','deployments'),('hardware','components'),('providers','integrators'),('software','software'),('bench','benchmarks'),('resources','datasets'),('other-robots','other-robots'),('studies','reports')] if totals[k]!=release[r]}
    require(all(type(n)==int and n>=0 for n in conflicts.values()),"invalid release count")
    require(all(sets[k] for k in ("software","other-robots","news","wiki","blog","maker","daily")),"empty catalogue")
    return meta,sets,totals,conflicts

TABLES="""
providers|Integrator directory|integrators|integrators/atlas|providers|id
projects|Integrator projects|integrators|integrators/atlas|projects|id
dossiers|Project dossiers|integrators|integrators/evidence|projects|id
capabilities|Service capabilities|integrators|integrators/evidence|capabilities|id
programs|Deployment programmes|deployments|deployments/programs|programs|program_id
updates|Case milestones|deployments|deployments/updates|updates|update_id
commercial|Buyer relationships|deployments|deployments/commercial|relationships|relationship_id
models|Other robot atlas models|other-robots|other-robots/atlas|models|model_id
othercases|Other robot atlas cases|other-robots|other-robots/atlas|cases|case_id
otherproviders|Other robot providers|other-robots|other-robots/atlas|providers|provider_id
hardware|Components|components|preview/hardware|rows|component_id
suppliers|Component suppliers|components|components/suppliers|suppliers|supplier_id
links|Robot component links|components|components/robot-relations|relations|relation_id
profiles|Software profiles|software|software/atlas|profiles|id
resources|Dataset resources|datasets|datasets/atlas|resources|id
bench|Benchmarks|benchmarks|benchmarks/atlas|benchmarks|benchmark_id
results|Benchmark results|benchmarks|benchmarks/atlas|results|result_id
checkpoints|Model checkpoints|benchmarks|benchmarks/identity|checkpoints|id
configs|Evaluation configurations|benchmarks|benchmarks/configurations|configurations|id
sim|Simulators|simulators|simulators/atlas|simulators|id
studies|Studies|research|reports/atlas|reports|id
findings|Study findings|research|reports/atlas|findings|id
stocks|Listed securities|investment|preview/stocks|rows|gf_symbol
funding|Funding events|investment|investment/funding-events|events|event_id
theses|Investment theses|investment|investment/desk|theses|id
offers|Commercial offer versions|offers|commercial-offers/atlas|offers|offer_version_id
standards|Safety standards|regulations|safety/atlas|standards|standard_id
frameworks|Regulatory frameworks|regulations|regulations/frameworks||no
ce|CE register profiles|regulations|regulations/ce-register||id
education|Education projects|other-robots|education/projects||slug
answers|Research answers|answers|answers/answers|answers|id
claims|Verification events|evidence|verification/claims|events|event_id
tasks|Task capabilities|agents|capabilities/relations|capabilities|id
facts|Hardware facts|humanoids|robots/hardware-facts|facts|fact_id
commercial-links|Robot commercial links|humanoids|robots/commercial-links|links|link_id
evaluations|Task evaluation models|deployments|preview/task-evaluations|rows|model_id
entities|Reviewed entities|deployments|preview/entities|rows|entity_id
"""
