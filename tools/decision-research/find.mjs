/* Search an index derived from the published chapters and cited records. */
import {data,chapters} from './kit.mjs';
import {visualRecords} from './media.mjs';
import {coverage,voiceRecords} from './evidence.mjs';
const clean=x=>String(x??'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&(?:#39|apos);/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
const by=(list,key,col)=>'#lookup='+key+'&q='+encodeURIComponent(list[col]);
export function buildIndex(views){
 const out=[];
 const add=(category,title,context,path,extra='')=>{
    if(!title||!path.includes('#')||!chapters.some(([k])=>k===path.split('#')[0]))throw Error('Missing index entry '+path);
    out.push([category,clean(title),clean(context),path,clean(extra)]);
 };
 for(let i=0;i<views.length;i++){
   const [key,name]=chapters[i];const html=views[i];
   for(const hit of html.matchAll(/<section class="ir-section" id="([^"]+)">(?:<p class="ir-k">[^<]*<\/p>)?<h2>(.*?)<\/h2>(?:<p class="ir-sub">(.*?)<\/p>)?/gs)){
     const [,id,title,intro]=hit;if(id==='find')continue;
     add('Guide',title,name+' · '+(clean(intro)||chapters[i][3]),key+'#'+id,id);
   }
 }
 for(const r of visualRecords)add('Photos and videos',r[3],r[4]+' · '+r[1]+' · '+r[5],'media#visual-'+r[0],[r[2],r[6],r[8],r[10]].join(' '));
 for(const v of voiceRecords)add('Experience',v[3],v[0]+' · '+v[2],'voices'+by(v,'voices',3),[v[1],v[4],v[5]].join(' '));
 for(const a of coverage)add('Press',a[4],a[1]+' · '+a[0]+' · '+a[2],'press'+by(a,'press',4),a[3]+' '+a[5]);
 for(const r of data('website'))add('Manufacturer',r[1]||r[0],r[2]+' · '+r[3]+(r[5]?'':' · Text unavailable'),'library'+by(r,'web',0),[r[0],...r[6],r[7]].join(' '));
 for(const r of data('documents'))add('Manufacturer PDFs',r[1],r[2]+' · '+r[3],'library'+by(r,'documents',0),r[4]);
 const parts=data('parts');
 for(const r of parts.catalog)add('Instruments',r[3],r[2]+' · '+r[0]+' · '+r[4],'systems'+by(r,'parts',2),r[8]);
 for(const r of parts.udi)add('US identifiers',r[3]||r[2]||r[0],r[2]+' · '+(r[1]||'Model unspecified')+' · '+r[0],'systems'+by(r,'udi',0),r[4]);
 const reg=data('regulatory');
 for(const r of reg.recalls)add('Recalls',r[8]||r[0],r[0]+' · '+(r[7]||'Unclassified')+' · '+r[5],'safety'+by(r,'recall',0),[r[1],r[2],r[3],r[4],...r[9]].join(' '));
 for(const r of reg.premarket)add('US clearances',r[4],r[0]+' · '+r[1]+' · '+r[2],'safety'+by(r,'pre',0),r[3]);
 const op=data('operating');
 for(const [k,[area,name,unit]] of Object.entries(op.labels))add('Operating measures',name,area+' · '+unit,'financials#measure='+encodeURIComponent(k));
 for(const [ns,k,name,unit,v] of data('xbrl'))add('SEC accounts',name||k,ns+' · '+unit+' · '+v.length+' values','financials#fact='+encodeURIComponent([ns,k,unit].join('|')),k);
 const meta=data('disclosures');
 const common={'10-K':'Annual report','10-Q':'Quarterly report','8-K':'Current report','DEF 14A':'Proxy statement','4':'Changes in beneficial ownership','144':'Proposed securities sale','ARS':'Annual report to shareholders','S-1':'Registration statement'};
 data('filings').forEach((r,i)=>{
   const [code,form,date,period,items]=r,[,tags]=meta.records[i];
   add('SEC filings',form+' · '+(common[form]||'ISRG')+' · '+date,(period&&period!==date?'Period '+period+' · ':'')+code,'library'+by(r,'sec',0),[items,...tags.map(k=>meta.tags[k])].join(' '));
 });
 const pubs=data('pubmed');
 for(const r of pubs.records)add('PubMed',r[1]||'PMID '+r[0],r[2]+' · '+r[3]+' · PMID '+r[0]+(r[10]==='No alert detected'?'':' · '+r[10]),'outcomes'+by(r,'papers',0),[r[6],...r[5],...r[9].map(n=>pubs.topics[n])].join(' '));
 return out;
}
