import {writeChapter} from '../company-studies/profile.mjs';
import {createHash} from 'node:crypto';
import {example, schema, validate} from './model.mjs';
import {base,root,url,chapters,date,ribbon,intro,h,data,num,source,fine,jump} from './kit.mjs';
import {comparisons} from './transfer-studies.mjs';
import {buildIndex} from './find.mjs';
import {evidenceFiles,catalogueIndex,hospitalStudy,hospitalReader} from './field-evidence.mjs';
import {purchasing} from './contracts.mjs';
import {marketView,geo,regionalIndex} from './markets.mjs';
import {mediaGuide,mediaCsv} from './media.mjs';
import {home} from './home.mjs';
import {boardExercises} from './board-examples.mjs';
import {gates,systems,buying,costs,hospitals} from './buyer.mjs';
import {outcomes,safety,voices,press} from './evidence.mjs';
import {investment,financials} from './investor.mjs';
import {procurement} from './procurement.mjs';
import {inventoryCsv} from './inventory.mjs';
import {library,method} from './library.mjs';
const functions=[home,systems,mediaGuide,buying,costs,hospitals,marketView,outcomes,safety,voices,press,investment,financials,procurement,library,method];
export const decisionPaths=chapters.map(([k])=>url(k));
export const decisionLink=(slug='',label='Intuitive Surgical · Hospital decisions and investment')=>`<p class="co-news-jump"><a href="${url(slug)}">${h(label)} ↗</a></p>`;
const groups={'':['lookup'],buying:['worked'],hospitals:['hospitalStudy'],markets:['geo'],procurement:['purchasing'],outcomes:['pubmed'],systems:['parts'],safety:['regulatory'],financials:['statements','xbrl','operating'],library:['filings','disclosures','website','documents'],method:['comparisons']};
const programs={'':['finder'],hospitals:['field'],markets:['markets'],procurement:['contract-register'],outcomes:['explorer'],systems:['explorer'],costs:['core','sessions','calculator'],investment:['core','valuation'],buying:['core','offers','checklist'],method:['core','checklist','study-model','workbench'],financials:['explorer'],library:['explorer'],safety:['explorer']};
const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,10);
export function decisionPages(ctx){
 const {assetVersion}=ctx;
 const files=new Map(evidenceFiles);
 files.set(root.slice(1)+'data/visual-evidence.csv',mediaCsv);
 files.set(root.slice(1)+'data/coverage.csv',inventoryCsv);
 if(validate(example).length)throw Error('Invalid example');
 for(const [k,v] of [['robot-evidence.schema',schema],['illustrative-example',example],['factory-comparison',comparisons]])files.set(root.slice(1)+'data/'+k+'.json',JSON.stringify(v,null,2)+'\n');
 function script(s){return `<script defer src="${s}"></script>\n`}
 const views=functions.map(fn=>fn());
 const worked=boardExercises(gates);
 for(const [key,value] of Object.entries(worked.files))files.set(root.slice(1)+'data/board-'+key+'.json',JSON.stringify(value,null,2)+'\n');
 const snapshots={worked,comparisons,lookup:[...buildIndex(views),...catalogueIndex,...regionalIndex],hospitalStudy,purchasing,geo};
 for(const [i,[k]] of chapters.entries()){
   const asset=f=>base+f+'?v='+assetVersion(base.slice(1)+f);
   let finder='';
   const generated=(groups[k]||[]).map(id=>{
     const src=`'use strict';\nwindow.irData = window.irData || {};\nwindow.irData.${id} = ${JSON.stringify(snapshots[id]??data(id)).replace(/</g,'\\u003c')};\n`;
     const file=root+'data/'+id+'.js';
     files.set(file.slice(1),src);
     const path=file+'?v='+digest(src);
     if(id==='lookup'){finder=path;return ''}
     return script(path);
   }).join('');
   const head=(k==='hospitals'?['study.css','field.css']:['study.css']).map(sheet=>`<link rel="stylesheet" href="${asset(sheet)}">\n`).join('');
   const tail=generated+['interaction',...(programs[k]||[])].map(p=>script(asset(p+'.js'))).join('');
   let content=views[i];
   if(k==='hospitals')content+=hospitalReader();
   if(finder){
     const groups=new Map();
     for(const [name] of snapshots.lookup)groups.set(name,(groups.get(name)||0)+1);
     const options=Array.from(groups,([name,size])=>`<option value="${h(name)}">${h(name)} (${size.toLocaleString('en-US')})</option>`).join('');
     content=content.replace('id="find"','id="find" data-src="'+finder+'"').replace('All sources</option>','All sources</option>'+options);
   }
   const article=`<article class="ir" data-chapter="${k||'overview'}">
${content}
${ribbon(k)}
${fine(`Intuitive Surgical · Independent research by whyhumanoid · Evidence checked ${date}. ${jump('method','Scope and limits')} · ${jump('library','Sources and credits')}`)}</article>`;
   const st=hospitalStudy.st;
   writeChapter(ctx,files,{slug:'intuitive-surgical',chapters,key:k,article,head,tail,
     lead:'Follow da Vinci surgery and Ion bronchoscopy from the hospital’s first decision to clinical use, service costs and recurring revenue for Intuitive.',
     stats:[[st.facilities,'Centres','hospitals'],[st.assertions,'Observations','hospitals'],[st.programmeHistories,'Histories','hospitals','#histories']]
   });
 }
 return files;
}
