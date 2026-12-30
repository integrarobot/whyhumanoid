/* Exercised by test-companies as well as node --test tools/company-studies/test.mjs.
 * Read the actual committed pages, including the fallback when scripting is off. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {decisionPaths} from '../decision-research/index.mjs';
import {hospitalStudy} from '../decision-research/field-evidence.mjs';
import {validate} from '../decision-research/model.mjs';
import {universalPaths,downloads} from '../universal-robots/index.mjs';
import {profilePaths,optimusPath} from './profile.mjs';
import {teslaPaths} from './tesla.mjs';
import {ref,checkSources,csv,sources,url} from './optimus.mjs';
import {tasks,taskCsv} from './tasks.mjs';
import {photos,screenings,sourcesCsv} from './media.mjs';
import {accounts,operatingResidual,accountsCsv,facts,cells,revenueNote,factCsv,blankTrial} from './economics.mjs';
import hospitalText from '../../assets/decision-research/field.js';
import trial from '../../assets/company-studies/trial.js';

const root=new URL('../../',import.meta.url),host='https://whyhumanoid.com';
const file=k=>new URL(k.slice(1)+(k.endsWith('/')?'index.html':''),root);
const read=k=>readFileSync(file(k),'utf8');
const readJSON=k=>JSON.parse(read(k));
const sections=[decisionPaths,universalPaths,teslaPaths];
const all=sections.flat();
const redirect=path=>path.replace('/companies/','/research/');
const ids=s=>new Set(Array.from(s.matchAll(/\sid="([^"]+)"/g),m=>m[1].replaceAll('&amp;','&')));
const anchors=new Map([...all,optimusPath].map(k=>[k,ids(read(k))]));
const escape=s=>s.replaceAll('&','&amp;');
const sitemap=Array.from(read('/sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g),r=>r[1]);

test('one company identity across the directory, study navigation, search and sitemap',()=>{
 const directory=read('/companies/'),index=read('/research/');
 const search=readJSON('/data/companies/search.json').documents;
 for(const doc of search)assert.doesNotMatch(doc.link,/^\/research\/(?:intuitive-surgical|universal-robots)\//);
 assert.deepEqual(sections.map(paths=>paths[0]),profilePaths);
 assert.equal(new Set(all).size,all.length);
 for(const paths of sections){
   const home=paths[0];
   assert.ok(directory.includes('href="'+home+'"'));
   assert.ok(index.includes('href="'+home+'"'));
   assert.equal(search.filter(r=>r.link===home).length,1);
   assert.ok(read('/investment/').includes('href="'+home+'investment/"'));
   for(const path of paths){
     const html=read(path);
     assert.equal(sitemap.filter(u=>u===host+path).length,1,path);
     assert.ok(html.includes('rel="canonical" href="'+host+path+'"'));
     assert.doesNotMatch(html,/<meta name="robots" content="[^"]*noindex/);
     assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1,path);
     const doc=JSDOM.fragment(html),nav=doc.querySelector('#ir-top');
     assert.equal(nav.querySelector('summary,details,button'),null,path);
     assert.equal(nav.querySelector('.cs-skip')?.getAttribute('href'),'#company-content',path);
     assert.equal(doc.querySelectorAll('#company-content').length,1,path);
     const target=doc.querySelector('#company-content');
     assert.equal(target.getAttribute('tabindex'),'-1',path);
     assert.ok(!nav.contains(target)&&target.querySelector('h1'),path);
     assert.ok(nav.compareDocumentPosition(target)&nav.DOCUMENT_POSITION_FOLLOWING,path);
     assert.equal(doc.querySelector('details.cs-fold[open]'),null,path);
     assert.ok(nav.querySelector('.cs-direct a'),path);
     const links=nav.querySelectorAll('.cs-directory-pages a,.cs-direct a');
     for(const link of links)assert.equal(link.closest('[hidden],[inert],[aria-hidden="true"]'),null,path);
     const menu=html.match(/<div class="cs-directory-pages".*?<\/div>/s)[0];
     assert.deepEqual([...menu.matchAll(/href="([^"]+)"/g)].map(r=>r[1]),paths);
     assert.equal((menu.match(/aria-current="page"/g)||[]).length,1);
     assert.ok(menu.match(/<a href="([^"]+)" data-route-key="[^"]*" aria-current/)[1]===path);
     assert.doesNotMatch(html,/href="\/research\/(?:universal-robots|intuitive-surgical)\/(?!data\/)/);
     for(const [,raw] of html.matchAll(/(?:href|src)="(\/[^"]*|#[^"]+)"/g)){
       const u=new URL(raw.replaceAll('&amp;','&'),host+path);
       if(anchors.has(u.pathname)&&u.hash&&!/^#(?:lookup|find)=/.test(u.hash))
         assert.ok(anchors.get(u.pathname).has(decodeURIComponent(u.hash.slice(1))),path+' '+raw);
       if(u.pathname.startsWith('/assets/')||u.pathname.startsWith('/research/')&&u.pathname.includes('/data/'))
         assert.ok(existsSync(file(u.pathname)),u.pathname);
     }
   }
 }
});

test('the legacy document is unindexed and its plain link targets its exact chapter',()=>{
 for(const path of [...decisionPaths,...universalPaths]){
   const old=redirect(path),stub=read(old);
   assert.ok(stub.includes('rel="canonical" href="'+host+path+'"'));
   assert.ok(stub.includes('<meta name="robots" content="noindex">'));
   assert.equal(sitemap.includes(host+old),false);
   assert.match(stub,/data-company-target/);
   assert.ok(stub.includes('data-company-target href="'+path+'"'));
   assert.doesNotMatch(stub,/data-chapter=|location\.replace|<iframe|cs-skip|company-content/);
   for(const [,id,target] of stub.matchAll(/class="cs-fragment" id="([^"]+)" href="([^"]+)"/g)){
     const u=new URL(target.replaceAll('&amp;','&'),host);
     assert.equal(u.pathname,path);
     const fragment=decodeURIComponent(u.hash.slice(1));
     assert.equal(fragment,id.replaceAll('&amp;','&'));
     assert.ok(anchors.get(path).has(fragment),target);
   }
 }
});

test('base release fragments remain available on every legacy and company route',()=>{
 // Static manifest of the IDs in the last live version before the move.
 // Keep it independent of the current chapters so removing an ID fails CI.
 const baseline=readJSON('/tools/company-studies/legacy-anchors.json');
 assert.equal(baseline.commit,'ae53399051a755e8a44beb20ce62498271af9003');
 const prior=[...decisionPaths,...universalPaths].map(redirect);
 assert.deepEqual(Object.keys(baseline.paths).sort(),prior.slice().sort());
 assert.equal(Object.values(baseline.paths).flat().length,573);
 for(const path of [...all,...prior,optimusPath]){
   const html=read(path);
   assert.equal([...html.matchAll(/\sid="([^"]+)"/g)].length,ids(html).size,path);
 }
 for(const old of prior){
   const current=old.replace('/research/','/companies/'),stub=read(old),saved=ids(stub);
   for(const id of [...baseline.shell,...baseline.paths[old]]){
     assert.ok(saved.has(id)&&anchors.get(current).has(id),old+'#'+id);
   }
   for(const id of baseline.paths[old]){
     assert.ok(stub.includes('href="'+current+'#'+escape(id)+'"'),old+'#'+id);
   }
 }
});

test('without script, every named hospital, history and observation has a text link',()=>{
 const path=decisionPaths[0]+'hospitals/',targets=ids(read(redirect(path)));
 const {window}=new JSDOM(read(path)),doc=window.document;
 try{
   assert.equal(doc.querySelectorAll('[id]').length,new Set([...doc.querySelectorAll('[id]')].map(e=>e.id)).size);
   assert.equal(doc.querySelectorAll('#text-registers details[open]').length,3);
   for(const r of hospitalStudy.db.claims){
     const id='record-'+r.id,entry=doc.getElementById(id);
     assert.ok(targets.has(id)&&entry,id);
     const limit=hospitalText.readerLimit(r);
     if(r.id==='devon-wonford')assert.equal(limit,'The source does not identify every earlier unit as a da Vinci system. Later expansion is a plan at this date.');
     else assert.equal(limit,r.limitations);
     assert.ok(entry.textContent.includes(r.assertion)&&entry.textContent.includes(limit),id);
     assert.equal(entry.querySelectorAll('li a').length,r.sourceIds.length);
   }
   for(const h of hospitalStudy.stories){
     const id='history-'+h.id;
     assert.ok(targets.has(id)&&doc.getElementById(id).nextElementSibling.textContent.includes(h.title),id);
   }
   for(const site of hospitalStudy.facilities){
     const id='lookup=facilities&q=#'+site.id;
     assert.ok(targets.has(id)&&doc.getElementById(id).textContent.includes(site.facility),id);
   }
 }finally{window.close()}
});

test('the workbench still reads the unchanged evidence format from both studies',()=>{
 for(const [key,body] of downloads())assert.equal(read('/'+key),body,key);
 const study=readJSON(redirect(universalPaths[0])+'data/study.json');
 const clinical=readJSON(redirect(decisionPaths[0])+'data/hospital-evidence.json');
 assert.deepEqual(validate(study),[]);assert.deepEqual(validate(clinical),[]);
 assert.deepEqual(clinical,hospitalStudy.db);
 const tasks=readJSON('/tools/universal-robots/cases.json').filter(row=>row.evidence==='Operator identifies project');
 assert.equal(tasks.length,6);
 assert.equal(new Set(tasks.map(row=>row.id)).size,6);
 assert.ok(read(universalPaths[0]).includes('href="'+universalPaths[0]+'method/#sample"><b>'+tasks.length+'</b><span>Projects named by operators</span>'));
 assert.ok(read(universalPaths[0]+'method/').includes('href="'+decisionPaths[0]+'method/#workbench"'));
 assert.ok(anchors.get(decisionPaths[0]+'method/').has('study-file'));
});

test('Tesla keeps its corporate map, model record and timeline separate',()=>{
 const history=readJSON(optimusPath+'history.json'),map=readJSON('/data/companies/tesla-robotics.json');
 const model=read(optimusPath),company=read(url());
 assert.doesNotMatch(model,/cs-skip|company-content/);
 assert.ok(model.includes('id="version-guide"')&&model.includes('href="'+url('technology')+'#versions"'));
 assert.ok(company.includes('href="'+optimusPath+'"'));
 assert.ok(anchors.get(url()).has('robotics-research'));
 for(const path of profilePaths){
   for(const id of ['company-facts','company-sources','deployment-records','find'])assert.ok(anchors.get(path).has(id));
   if(path!==universalPaths[0])assert.equal((read(path).match(/data-tv-widget="advanced-chart"/g)||[]).length,1);
 }
 for(const src of map.sources)assert.ok(company.includes(escape(src.url)),src.id);
 for(const src of history.sources)assert.ok(model.includes(escape(src.url)),src.id);
 const lookup=JSON.parse(read(url()+'research-index.js').split('window.OptimusIndex=')[1].trim().slice(0,-1));
 assert.ok(lookup.some(r=>r[3]===url('sources')+'#find'&&r[1]==='Find the original'));
 for(const item of history.events)assert.ok(lookup.some(r=>r[3]===optimusPath+'#history-'+item.id),item.id);
 for(const [,,,target] of lookup){
   const [key,id]=target.split('#');
   assert.ok(anchors.has(key)&&(!id||anchors.get(key).has(id)),target);
 }
});

test('every Optimus reference is used, every action is qualified and every CSV is regenerated',()=>{
 const text=teslaPaths.filter(path=>path!==url('sources')).map(read).join('');
 const library=read(url('sources'));
 checkSources(sources);
 for(const s of sources){
   assert.ok(text.includes('#ref-'+s.id+'"'),s.id);
   assert.ok(library.includes('id="ref-'+s.id+'"')&&library.includes(escape(s.url)),s.id);
 }
 for(const [key,title,place,control,refs,what,limit] of tasks){
   assert.ok(anchors.get(url('tasks')).has('task-'+key),key);
   assert.ok([title,place,control,what,limit].every(item=>item.trim()));
   for(const id of refs.split(' '))assert.ok(ref(id).date,id);
 }
 assert.equal(new Set(tasks.map(r=>r[0])).size,tasks.length);
 assert.equal(read(url('tasks')+'observations.csv'),taskCsv());
 assert.equal(read(url('sources')+'references.csv'),sourcesCsv());
 assert.equal(read(url('buying')+'trial.csv'),blankTrial());
 assert.equal(ref('baronhost').type,'Outside event');
 assert.equal(ref('q224').date,'2024-07-23');
 assert.equal(ref('agm24').date,'2024-06-13');
 assert.equal(ref('agm24tx').type,'Transcript aid');
 assert.ok(text.includes('That version cannot be established from the update alone.'));
 assert.ok(anchors.get(url()).has('tesla-optimus-internal-battery'));
 const fremont=read(url('media')).split('id="fremont"')[1].split('</section>')[0];
 for(const page of [18,19])assert.ok(fremont.includes('href="'+ref('q226').url+'#page='+page+'"'));
 assert.ok(fremont.includes('href="'+url('sources')+'#ref-q226"'));
 assert.ok(fremont.includes('href="'+url('manufacturing')+'#lines"'));
 assert.match(ref('q226').scope,/intended for training/);
 assert.equal(ref('hand').accessed,'2026-12-07');
 assert.equal(ref('sec-q3').accessed,'2026-12-29');
 assert.equal(sources.filter(s=>s.type==='Recruitment'&&s.access==='Indexed vacancy details').length,8);
 for(const source of sources)assert.ok(library.includes(source.accessed)&&library.includes(escape(source.access)),source.id);
 assert.throws(()=>checkSources([{...ref('handval'),accessed:null}]));
 assert.throws(()=>checkSources([{...ref('handval'),accessed:'2026-12-31'}]));
 assert.throws(()=>ref('nonexistent'));
 assert.equal(csv([[-6]]),'"-6"\n');
 assert.match(taskCsv(),/Hardware revision.*Control mode attributed to/);
 assert.throws(()=>checkSources(sources.concat(sources[0])));
 for(const value of ['=SUM(A1)', '+42', ' @X','-1'])assert.throws(()=>csv([[value]]));
});

test('licensed thumbnails keep authors, licences and hashes. Original recordings are links only',()=>{
 const media=read(url('media'));
 const hashes={
  pic1:'7eed3e324be2104bca435ecf8e30d6c8c04976aa7beb206a2843b9541eef9b39',
  pic4:'4ad0ced9675a4461d7949c33d6f7cc3703150d580d4d1d0ea6d29dbcde9fb7ac',
  pic9:'94b3c9873c31a4b215253bf608c863ea7ea9db1082f4b4c99e8c8a0393c1f0b8'
 };
 for(const [id,,alt,,terms,link] of photos){
   const src=ref(id);
   assert.equal(createHash('sha256').update(readFileSync(file('/assets/company-studies/optimus-'+id.slice(3)+'.jpg'))).digest('hex'),hashes[id]);
   for(const term of [terms,link,src.url,src.publisher,alt])assert.ok(media.includes(escape(term)),id+' '+term);
 }
 assert.equal(screenings.length,new Set(screenings.map(r=>r[0])).size);
 for(const [id,place,scope,chapter,section] of screenings){
   assert.ok(place&&scope&&ref(id).date);
   assert.ok(anchors.get(url(chapter)).has(section),id);
   assert.ok(media.includes('id="film-'+id+'"')&&media.includes(escape(ref(id).url)),id);
 }
 for(const path of all)assert.doesNotMatch(read(path),/<(?:audio|video|iframe)\b|<img[^>]+src="https?:/i,path);
});

test('reported quarter and segment amounts reconcile with the consolidated series',()=>{
 const body=read(url('investment'));
 assert.equal(read(url('investment')+'accounts.csv'),accountsCsv());
 assert.equal(read(url('investment')+'source-cells.csv'),factCsv());
 assert.equal(facts.length,20);
 for(const f of facts){
   assert.ok(f.from<=f.to&&f.to<=ref(f.doc).date);
   assert.ok(body.includes('href="'+f.url+'"')&&f.url.startsWith('https://www.sec.gov/Archives/'));
 }
 assert.equal(facts.filter(f=>f.member).length,2);
 assert.equal(cells.length,24);
 assert.ok(body.includes('Optimus is probably 80% of Tesla’s revenue'));
 assert.ok(body.includes('The estimate stays outside the financial table.'));
 assert.deepEqual(cells.slice(0,18).map(f=>f.context),[1,1,1,1,35,35,35,35,1,1,1,1,1,1,1,1,33,33].map(n=>'c-'+n));
 const figures=[...body.matchAll(/<a class="ot-amount" [^>]+aria-label="([^"]+)"[^>]*>([^<]+)<\/a>/g)];
 assert.equal(figures.length,24);
 for(const [,label,number] of figures)assert.ok(label.startsWith(number+(number.startsWith('$')?' million · ':' million US dollars · ')),label);
 assert.equal(new Set(cells.map(f=>f.url)).size,cells.length);
 for(const f of cells){
   assert.match(f.context,/^c-\d+$/);
   assert.equal(f.unit,'usd');assert.equal(f.scale,6);assert.equal(f.decimals,-6);
   assert.ok(body.includes('href="'+f.url+'"'),f.id);
 }
 assert.deepEqual(revenueNote.map(f=>f.value),[77191,1098,380,78669]);
 assert.deepEqual(cells.slice(18).map(f=>f.context),['c-357','c-361','c-106','c-19','c-110','c-1']);
 assert.equal(revenueNote.slice(0,3).reduce((sum,f)=>sum+f.value,0),facts[12].value);
 assert.equal(revenueNote[3].value,facts[12].value);
 assert.ok(revenueNote.every(f=>f.concept===facts[12].concept));
 assert.equal(facts[12].concept,'us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax');
 assert.ok(facts.slice(18).every(f=>f.concept==='us-gaap:Revenues'&&f.from===facts[12].from&&f.to===facts[12].to));
 assert.equal(facts[18].value+facts[19].value,accounts[3][1]);
 assert.deepEqual(accounts[3].slice(1,5).map((v,i)=>v-accounts[2][i+1]),[facts[16].value,facts[17].value,6263,4732]);
 assert.deepEqual(accounts.map(operatingResidual),[6220,4800,352,1883]);
});

test('trial calculator handles intervention, zero acceptances, impossible counts and invalid input',()=>{
 const s={hours:8,attempts:120,accepted:100,assisted:10,staff:3,rate:20,equipment:30,other:10,baseline:1.2};
 assert.doesNotThrow(()=>trial.attach(undefined));
 const result=trial.run(s);
 assert.equal(result.cost,1);assert.equal(result.output,12.5);assert.equal(result.unassisted,90);assert.equal(result.room,50);
 const zero=trial.run({...s,accepted:0,assisted:0});
 assert.equal(zero.cost,null);assert.equal(zero.room,null);assert.equal(zero.delta,null);
 assert.ok(trial.run({...s,other:500}).room<0);
 for(const patch of [{hours:0},{attempts:0},{staff:0},{accepted:121},{assisted:101},{assisted:.1},{rate:Infinity},{other:NaN},{equipment:-.1},{baseline:undefined},{hours:1e-300}]){
   assert.ok(trial.run({...s,...patch}).error,JSON.stringify(patch));
 }
});
