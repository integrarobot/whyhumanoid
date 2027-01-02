import {h,kicker,dl,intro,section,jumpbar,note,fine,table,tile,cards,rows,search,chapters,date,cases,directory,media,stats,interested,go,jump,project,byId,refs,label,ref,lines,fieldNames,download,picture,results,split,totalSources,sources,contracts,buttons} from './kit.mjs';
import {arms} from './hardware.mjs';
export const records=Object.entries(sources).map(([id,v])=>({id,...v}));
export const siteCases=directory.map(v=>({
 ...v,tasks:v.source?cases.filter(c=>c.facts.some(([,ids])=>ids.includes(v.source))).map(c=>[c.id,c.org,c.task]):[]
}));
const clean=s=>String(s??'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
const by=(k,id)=>'library#lookup='+k+'&q='+encodeURIComponent('#'+id);
export function buildIndex(views){
 const rows=[];
 cases.forEach(r=>rows.push(['Reviewed tasks',r.org+' · '+r.title,[r.model,r.site,r.task,r.stage,r.evidence].join(' · '),'cases#'+r.id,[r.country,r.test,...r.facts.map(([v])=>v)].join(' ')]));
 chapters.forEach(([key,name,title,desc],i)=>{
    rows.push(['Chapters',title,desc,key+'#ir-top',name]);
    for(const result of views[i].matchAll(/<section class="ir-section" id="([^"]+)">(?:<p class="ir-k">[^<]*<\/p>)?<h2>(.*?)<\/h2>(?:<p class="ir-sub">(.*?)<\/p>)?/gs)){
      const [,id,head,lead]=result;
      if(id!=='find')rows.push(['Guide',clean(head),name+' · '+(clean(lead)||desc),key+'#'+id,id]);
    }
 });
 for(const a of arms)rows.push(['Arms',a.model+' · '+a.controller,a.kg+' kg · '+(a.reachMm?a.reachMm+' mm':'Check reach')+' · '+a.note,'models#'+(a.controller==='Earlier'?'earlier':'catalogue'),a.model]);
 for(const v of media.images)rows.push(['Media',v.headline,v.model+' · '+v.place,'media#'+v.ref,v.note]);
 for(const v of media.videos)rows.push(['Media',v.headline,byId(v.case).org+' · Original film','media#'+v.ref,v.note]);
 for(const v of contracts)rows.push(['Purchasing',v.id+' · '+v.model,v.buyer+' · '+v.scope,'contracts#order-'+v.id,v.supplier+' '+v.country]);
 for(const v of records)rows.push(['Sources',v.title,v.publisher+' · '+v.type+' · '+v.locator,by('refs',v.id),v.url+' '+(v.published||'')]);
 for(const v of siteCases)rows.push(['Manufacturer directory',v.label,[v.industry,v.tag,v.models.join(', ')].filter(Boolean).join(' · '),by('pages',v.key),v.clues.join(' ')+' '+v.url]);
 return rows;
}
export function library(){
 return intro('Source library','Find the original record',`${totalSources} unique URLs in two overlapping lists, checked ${date}. The selected references support the guide. The manufacturer directory is a wider index of leads to investigate.`)+
 jumpbar([['selected','Cited sources'],['directory','Case pages'],['datasets','Datasets'],['notes','Limits']])+
 section('selected',records.length+' selected references','Search by organisation, title, source type or document section. Publication dates are left open when uncertain. Use the locator to check the original.',
 search('refs','Find a reference','Company, document or topic',['Collection','Publisher role','Access route'],buttons)+results('refs')+
 fine(download('sources.csv','All selected references and directory URLs (CSV)')+' · '+download('sources.json','Selected metadata (JSON)')))+
 section('directory','All 232 pages in the English case index','These are the individual case URLs found under the English sitemap at the snapshot. Model strings and topic clues are extracted from page text. They can refer to an alternative, a proposed use or a different station.',
 search('pages','Search case pages','Company, industry or name',['Published location tag','Text mentions','Topic clue'],buttons)+results('pages')+
 fine(download('directory.csv','Full directory with links (CSV)')+' · '+ref('map-1','English sitemap')+' · '+ref('ucase','Case stories')+' · '+ref('map-0','Support sitemap'))+
 note('Verify the plant before counting it','For Sartex the page tag says France, while the text puts the work in Tunisia. The directory preserves the original label. The reviewed entry explains why the location and arm assignment need different treatment. '+project('sartex','Read the record.')))+
 section('datasets','What can the datasets answer?','Use research data for the question they were collected to address. A demonstration of a grasp tells us little about the cost of a failed pickup at a factory.',
 rows([
  ['Demonstrations','Berkeley UR5','The TensorFlow catalogue describes cloth handling and pick-and-place tasks. It lists 896 training and 104 test examples, with image, action, language and state fields. Check collection conditions and licensing before reuse. These are examples, outside the project counts.',refs('urds')],
  ['Positions','Northwestern Polytechnical University','The Zenodo record describes a CSV with joint angles and actual and target positions for UR5 error compensation. It can inform a positioning experiment. It does not establish accuracy on your mounted tool or the yield of a production lot.',refs('zen')],
  ['Factory data','Build a trace for the trial','Join time-stamped controller events to machine state, job, lot, accepted count, quality result, interruption reason, staffed minutes and release time. Keep a separate log of clock gaps. The sample below is a blank shift record.',refs('rtde')+fine(download('shift-log.csv','Blank shift log (CSV)')+' · '+jump('operations','Data and access rules','#access'))]
 ]))+
 section('notes','What was actually checked?','The collection distinguishes source hosts, procurement data, publisher metadata and search access. It does not claim that every link will remain available.',
 dl([
 ['Source and PDF','The page or document was accessed during the review. Some documents concern an earlier controller or region. Use the revision in the order. The extra result links open the publisher’s site.'],
 ['Web index',records.filter(v=>v.access==='Web index').length+' entries rely on indexed text or reader access. We rely on that reading without retaining a separate full document. Some hosts restrict automated access. Verify the relevant passage in the original before relying on it in a bid.'],
 ['Awards and video','The USAspending and TED references use official structured records. A video link identifies publisher metadata or a supplement. The study does not audit every frame or caption.'],
 ['Boundaries','The English case index excludes standalone regional collections, customer-only manuals and private service records. The wider reference list includes selected local-language originals. Missing data stay open.']
 ])+fine(jump('method','Read the counting rules and download the research files.')));
}
export function method(){
 const dis=directory.filter(r=>r.source).length;
 return intro('Method / Evidence model 1.2','From a machine shop to the next robot','The first study followed a hospital programme. Here we follow a factory task. The useful unit in both is work that a customer can accept, in a defined setting, under stated conditions.',go('cases','Look at a project','primary')+go('costs','Check the economics'))+
 jumpbar([['unit','Unit of work'],['sample','Counts'],['linkage','Related records'],['reuse','Reuse'],['files','Downloads']])+
 section('unit','Write the acceptance test first','A model can work in a laboratory, be offered for sale or be installed without producing a single accepted part. Keep a dated assertion for each event you can document.',
 table(['Question','Machining','Hospital','Future mobile handling trial'],[
 ['What counts?','One part passing the agreed gauge.','An eligible procedure with defined follow-up.','A correct delivery in the right place and time window.'],
 ['What is the alternative?','Manual loading, a fixed feeder or outside processing.','Current care for comparable patients.','A person with a cart, a conveyor or a mobile base.'],
 ['Which work remains?','Load trays, approve first pieces, restore faults.','Prepare, staff, reprocess and manage exceptions.','Handle blocked routes, dropped items and escalations.'],
 ['What is the denominator?','Accepted parts per scheduled shift and per paid hour.','Eligible patients, completed cases and follow-up coverage.','Successful deliveries per staffed hour and per route.'],
 ['What could overturn the decision?','Rejections, extra attendance or an unsupported machine.','Poor outcomes, cost or insufficient eligible volume.','Hidden teleoperation, safety interventions or poor availability.']
 ],'Examples of evaluation questions. No performance is assumed.')+
 fine('Keep task, organisation, site, version, intervention, result and reporting source distinct. '+jump('cnc','Follow the CNC example.')+' · <a href="/companies/intuitive-surgical/method/">The shared method at Intuitive Surgical</a>'))+
 section('sample','How to read the counts','The public material favours successful applications. The sample was chosen for specific operational questions and gives no estimate of success or incidence.',
 dl([
  ['Projects',`${cases.length} tasks at ${stats.operators} organisations across ${stats.countries} identified countries plus a North American record without a country. Ten CNC records include a planned pairing. Other records cover assembly, inspection, finishing, machine service, logistics and a software trial.`],
  ['State and provenance',`${stats.running} production reports, one plan, one research task and one trial. An operator identifies ${stats.direct} projects in its own material. Only ${stats.directProduction} of those are production records. ${cases.length-stats.direct} remain indirect for the detailed assignment. The speaker and the publisher can differ. None is labelled independently confirmed.`],
  ['Claims and limits',`${cases.length*fieldNames.length} source-linked fields, seven per task. The export carries those fields as reported descriptions and records the Toolcraft headline conflict. The proposed next test belongs to whyhumanoid. Missing observation dates remain empty. A check date is never the date of the installation.`],
  ['Source inventory',`${records.length} references plus ${directory.length} directory pages less ${dis} shared URLs equals ${totalSources} distinct URLs. Two page links point into the same UR5e manual, leaving 480 addresses when fragments are removed. A second publication can repeat the same story. The directory found model strings on ${directory.filter(x=>x.models.length).length} pages. This number counts text matches, including ambiguous ones.`],
  ['Accounting and contracts','46 Teradyne periodic filings, 11 annual observations, 46 quarters and two nine-month comparisons. We checked segment totals against the consolidated columns and retained as-filed values. Separately, 33 selected purchasing records include accessories and related notices. There is no addition across populations.']
 ])+fine(jump('cases','Provenance counts by group','#evidence')+' · '+jump('contracts','Purchasing selection rules','#selection')+' · '+jump('investment','Financial reconciliation','#quarterly')))+
 section('linkage','Check related records before adding a new one','Match the company, local operator, project site, task, supplier and date. Compare the source URLs and part names. Preserve earlier records when a second account changes the interpretation.',
 dl([
 ['Two machines in one plant',`The <a href="/deployments/ur20-junior-001/">Junior UR20 record</a> concerns a saw. The ${project('junior','UR30 study')} follows the mill. Neither justifies assigning every arm in the group to the same part.`],
 ['One installation in several publications',`${project('ornua','Ornua')} appears in <a href="/deployments/ur20-ornua-001/">the deployment catalogue</a> and supplier accounts. A new article adds evidence. Establish a separate site or serial before counting another installation.`],
 ['Same arm, change of task',`${project('rss','Valve machining')} and ${project('rss-bender','tube bending')} describe work at the same business. Keep the two tasks and leave the count of distinct machines open.`],
 ['Known connections',`See the <a href="/other-robots/models/ur20/">UR20 model</a>, <a href="/companies/universal-robots/">Universal Robots</a>, <a href="/companies/teradyne/">Teradyne</a>, <a href="/deployments/sartex-denim/">Sartex</a> and <a href="/deployments/b-loony-bunting/">B-Loony</a>. Check the exact role before carrying a supplier or integrator name into a different project.`]
 ]))+
 section('reuse','How to extend the study','Keep the baseline and the delivered configuration with every result. Preserve earlier conflicting accounts. A later source may support one field and leave the rest unresolved.',
 rows([
  ['01 / Identify','Fix the scope','One job at one operator. Record country, plant, part family, alternative, acceptance unit, time window, robot version and who owns the interfaces. Preserve unknowns.'],
  ['02 / Check','Attach a source to each observation','Keep the original wording accessible by link. Identify who selected the speaker. Record dates, coverage and the source’s commercial role. Group repeated accounts before assessing independence.'],
  ['03 / Decide','Name the next piece of evidence','For an order, seek delivery and acceptance. For a claimed rate, obtain a comparable shift log. For a labour claim, reconcile paid hours. For a listed parent, reconcile the reporting perimeter.'],
  ['04 / Revisit','Separate change from duplication','Revisit after a software change, product change, reported incident, new filing or follow-up. Retain the earlier event. Transfer the question to the next sector and measure its own result.']
 ])+fine(`The exported study uses the same validator and source roles as <a href="/companies/intuitive-surgical/method/#workbench">the research workbench</a>. Its metrics array covers selected numeric examples. Remaining figures are preserved in the attributed text fields.`))+
 section('files','Download the evidence','The files contain the selection, our field notes and source links. Original publications and footage remain with their publishers.',
 dl([
 ['Work and evidence',download('tasks.csv','All tasks by field')+' · '+download('study.json','Study JSON')+' · '+download('schema.json','Schema 1.2')+' · '+download('shift-log.csv','Blank shift log')],
 ['Purchasing',download('models.csv','Arm specifications')+' · '+download('partners.csv','Project participants')+' · '+download('contracts.csv','Purchases')+' · '+download('request.txt','Quotation brief')+' · '+download('illustration.json','Fictional example')],
 ['Financials',download('financials.csv','Financial series')+' · '+download('segment.json','Numbers in USD thousands')],
 ['Sources',download('sources.csv','Combined URL inventory')+' · '+download('sources.json','Selected references')+' · '+download('directory.csv','Manufacturer directory')+' · '+download('media.csv','Credits and original media')]
 ])+fine('English study by whyhumanoid. Checked '+date+'. Editorial analysis. Verify specifications, legal obligations, market availability and financial assumptions at the point of decision.'));
}
