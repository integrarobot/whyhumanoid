import {writeChapter} from '../company-studies/profile.mjs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {schema} from '../decision-research/model.mjs';
import costEngine from '../../assets/universal-robots/cost-engine.js';
import {base as shared} from '../decision-research/kit.mjs';
import {h,root,url,chapters,date,base,ribbon,fine,jump,sources,contracts,cases,finance,media,fieldNames,byId,place,label,totalSources,picture,stats} from './kit.mjs';
import {buildStudy,csv} from './study.mjs';
import {overview,cnc,projects,voices,images} from './shop.mjs';
import {arms,models,tooling} from './hardware.mjs';
import {offerFields,termsList,partners,buying,operations} from './buy.mjs';
import {costs} from './costs.mjs';
import {orders,investment} from './capital.mjs';
import {buildIndex,records,siteCases,library,method} from './library.mjs';
const render={'':overview,cnc,cases:projects,models,cell:tooling,buying,operations,costs,contracts:orders,voices,media:images,investment,library,method};
export const universalPaths=chapters.map(([key])=>url(key));
export const universalLink=(slug='',title='Universal Robots · From the first UR5 to a working cell',anchor='')=>`<p class="co-news-jump"><a href="${h(url(slug)+anchor)}">${h(title)} ↗</a></p>`;
const refs=keys=>keys.map(k=>label(k).url).join(' | ');
const columns=['year','q','period','end','filed','segment','revenue','pretax','parentRevenue','parentPretax','cost','engineering','selling','admin','other','parentNetIncome','parentOperatingCash','parentCapex','parentCash'];
// Keep the reviewed teaching example byte-stable. Node 22 and 24 can differ
// in the last bit of (1 + rate) ** year. Recalculate and check every field.
const illustration=JSON.parse(readFileSync(new URL('./illustration.json',import.meta.url),'utf8'));
export function checkedIllustration(sample=illustration){
 const results=costEngine.run(costEngine.example);
 if(!isDeepStrictEqual(sample.inputs,costEngine.example) ||
    !isDeepStrictEqual(Object.keys(sample.results).sort(),Object.keys(results).sort()))
  throw Error('Review the cost illustration inputs and output fields');
 const discounted=new Set(['presentCost','presentOther','net','equalAnnual']);
 for(const [key,value] of Object.entries(results)){
  const published=sample.results[key];
  const tolerance=discounted.has(key)?1e-9:0; // absolute currency units
  if(!Number.isFinite(value)||!Number.isFinite(published)||Math.abs(value-published)>tolerance)
   throw Error('Review the cost illustration result: '+key);
 }
 return sample;
}
export function downloads(){
 const study=buildStudy(),files=new Map();
 function put(name,value){files.set(root.slice(1)+'data/'+name,typeof value==='string'?value:JSON.stringify(value,null,2)+'\n')}
 put('study.json',study);
 put('schema.json',schema);
 put('segment.json',finance);
 put('sources.json',sources);
 put('illustration.json',checkedIllustration());
 put('request.txt',['Request for quotation · draft for review','',...offerFields.map(([name,t])=>name+'\n[Open · '+t+']\n'),'Requested reply',...termsList.map(t=>'- '+t)].join('\n')+'\n');
 put('tasks.csv',csv([['Task ID','Organisation','Site','Market','Activity','Task','Model','Status at source','Provenance','Field','Account and limits','Sources','Next test proposed by whyhumanoid','Checked'],...cases.flatMap(r=>r.facts.map(([v,ids],i)=>[r.id,r.org,r.site,r.country,r.task,r.title,r.model,r.stage,r.evidence,fieldNames[i],v,refs(ids),r.test,date]))]));
 put('models.csv',csv([['Name','Controller or earlier specification','Rated kg','Extended kg with conditions','Nominal reach mm','Repeatability plus-minus mm','Note','Sources','Checked'],...arms.map(v=>[v.model,v.controller,v.kg,v.extendedKg,v.reachMm,v.repeatMm,v.note,refs(v.refs),date])]));
 put('partners.csv',csv([['Project location','Participant','Specific scope','Task key','References','Checked'],...partners.map(([place,name,work,id,ks])=>[place,name,work,id,refs(ks.split(' ')),date])]));
 put('contracts.csv',csv([['Award or notice','US start or TED publication','US end','Country','Model','Scope type','Match','Details','Buyer','Recipient','Currency','Value','Basis','Procedure','Source','Award JSON','Checked'],...contracts.map(r=>[r.id,r.date,r.end,r.country,r.model,r.type,r.match,r.scope,r.buyer,r.supplier,r.currency,r.value,r.basis,r.procedure,label(r.ref).url,r.record,date])]));
 put('financials.csv',csv([[...columns,'Amounts in','Basis','Filings'],...[...finance.annual,...finance.quarters,...finance.interim].map(q=>[...columns.map(k=>q[k]),'USD thousands',q.q===4?'Calculated difference':'Reported',refs(q.sources)])]));
 put('directory.csv',csv([['Key','Case label','Location tag','Industry','Model mentions','Topic clues','Review keys','URL','Checked'],...siteCases.map(r=>[r.key,r.label,r.tag,r.industry,r.models.join(' | '),r.clues.join(' | '),r.tasks.map(x=>x[0]).join(' | '),r.url,date])]));
 const inventory=[...records,...siteCases.filter(r=>!r.source).map(r=>({id:r.key,title:r.label,role:'supplier',publisher:'Universal Robots',type:'Directory',locator:'English case directory page. Text clues only.',url:r.url,access:'Source page',checked:date}))];
 if(new Set(inventory.map(r=>r.url)).size!==inventory.length||inventory.length!==totalSources)throw Error('Source inventory mismatch');
 put('sources.csv',csv([['Key','Publisher','Role','Collection','Reference','Locator','Publication','Checked','Access','URL'],...inventory.map(r=>[r.id,r.publisher,r.role,r.type,r.title,r.locator,r.published,r.checked,r.access,r.url])]));
 put('media.csv',csv([['Type','Title','Model','Location','Publication','Publisher or credit','Original','Licence','Local name','SHA256','Duration','Reading note','Task','Written evidence','Checked'],...[...media.images,...media.videos].map(v=>{
    const s=label(v.ref),c=v.case&&byId(v.case);
    return [v.kind||'External film',v.headline,v.model||c.model,v.place||place(c),s.published,s.publisher,s.url,v.license||'Link only',v.name,v.sha256,v.duration,v.note,v.case,c?refs([...new Set(c.facts.flatMap(x=>x[1]))]):'',date];
 })]));
 put('shift-log.csv',csv([['Local date','Zone','Anonymous shift','Cell','Job','Part revision','Recipe version','Machine','Scheduled minutes','Changeover minutes','Attempted','First pass good','Scrap','Rework','Awaiting inspection','Stops','Lost minutes excl changeover','Staff minutes on stops','Routine staff minutes','Reason','Next approved unit time','Trace gaps','Quality release status']]));
 return files;
}
const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,10);
export function universalPages(ctx){
 const {assetVersion}=ctx;
 const files=downloads();
 const views=chapters.map(([k])=>render[k]());
 const keys=chapters.map(([key])=>key);
 const scripts={'':[{lookup:buildIndex(views),keys},'search'],models:[{arms},'local'],buying:[null,'local'],costs:[null,'cost-engine','local'],library:[{refs:records,pages:siteCases,keys},'search']};
 const file=u=>u+'?v='+assetVersion(u.slice(1));
 const script=u=>`<script defer src="${u}"></script>\n`;
 for(const [i,[key]] of chapters.entries()){
   const head=[shared+'study.css',base+'plant.css'].map(f=>`<link rel="stylesheet" href="${file(f)}">\n`).join('');
   let tail=script(file(shared+'interaction.js'))+script(file(base+'reading.js'));
   const [data,...programs]=scripts[key]||[];
   if(data){
    const src="'use strict';\nwindow.urData="+JSON.stringify(data).replace(/</g,'\\u003c')+';\n';
    const name=root+'data/'+(key||'lookup')+'.js';
    files.set(name.slice(1),src);tail+=script(name+'?v='+digest(src));
   }
   for(const p of programs)tail+=script(file(base+p+'.js'));
   const article=`<article class="ir ur" data-chapter="${key||'overview'}">
${views[i]}
${ribbon(key)}
${fine('Independent research by whyhumanoid · Checked '+date+' · '+jump('method','Scope and limits')+' · '+jump('library','Source library'))}</article>`;
   writeChapter(ctx,files,{slug:'universal-robots',chapters,key,article,head,tail,
     lead:'Which job should a machine shop automate? Compare the UR5, UR5e and other arms, the tooling around them and the cost of each accepted part.',
     stats:[[stats.operators,'Organisations','cases'],[cases.length,'Project tasks','cases'],[stats.direct,'Projects named by operators','method','#sample']],
     cover:key?'':`<div class="ir ur cs-cover">${picture('photo3',true)}</div>`
   });
 }
 return files;
}
