import {createHash} from 'node:crypto';
import {writeChapter,optimusPath} from './profile.mjs';
import {base,section,fine,kicker} from '../decision-research/kit.mjs';
import {chapters,date,cite,h,link,go,model,openSource,url,ribbon,sources} from './optimus.mjs';
import {factories,technology} from './engineering.mjs';
import {taskPage,tasks,taskCsv} from './tasks.mjs';
import {buying,investment,blankTrial,accountsCsv,factCsv} from './economics.mjs';
import {media,register,photo,photos,screenings,sourcesCsv} from './media.mjs';
export const teslaPaths=chapters.map(([key])=>url(key));

export function optimusGuide(){
 return `<section class="cs-model" id="version-guide" aria-labelledby="version-guide-h">
<h2 id="version-guide-h">What belongs to Gen 2?</h2>
<p>Tesla introduced this version on 13 December 2023. It described 11 degrees of freedom in the hand, touch sensing on every finger and a two-axis neck. The speed and mass changes were relative to the earlier design. ${openSource('gen2','Gen 2 presentation')}</p>
<p>The later hand with 22 degrees of freedom, the teleoperated catch and the Fremont production line belong to the wider programme. They cannot establish the configuration or availability of this model. ${link('technology','Compare revisions','versions')}</p>
<p class="ot-links"><a href="#history">Model history</a> ${link('','Tesla overview')} ${link('tasks','Task evidence')} ${link('buying','Availability and costs')} ${link('manufacturing','Factory record')} ${link('media','Original recordings')}</p>
<details><summary>What changed after the history review?</summary><p>The history records the December meeting as an event. The separate ${link('investment','analysis of the keynote','claims')} checks the later expectations against Tesla’s filings. The ${link('manufacturing','manufacturing review','uncertain')} separates the attendee’s estimate from management’s answer. Both describe the programme.</p></details>
</section>`;
}
function overview(history){
 return `<div class="ot-hero"><div>${kicker('Optimus  /  Evidence review · '+date)}
<h2>Making a robot and putting it to work</h2>
<p class="ir-lead">Tesla reports an early production ramp in Fremont. How many completed robots work full shifts for customers? The company’s manufacturing update does not give that figure. ${cite('q326 sec-q3')}</p>
<p>Start with the ${model('Gen 2 profile')}, the ${link('technology','later hand','versions')} or the ${link('manufacturing','two factory projects','lines')}. The ${link('','robotics map','robotics-research')} follows how the engineering fits together.</p>
<div class="ir-actions">${go('media','Inspect the footage')} ${go('sources','Check the sources')}</div></div>${photo(photos[2])}</div>`+
 `<div class="ot-doors">${[
 [url('tasks'),String(tasks.length),'actions reviewed','Several come from one recording.'],
 [optimusPath+'#history',String(history.events.length),'dated milestones','The programme spans multiple versions.'],
 [url('media'),String(screenings.length),'recordings and posts','Demonstrations, company events and a site report.'],
 [url('sources'),String(sources.length),'source links','Includes transcript aids for the same events.']
 ].map(([to,n,t,label])=>`<a href="${to}"><b>${n}</b><strong>${t} ↗</strong><small>${label}</small></a>`).join('')}</div>`+
 section('find','Find the evidence','Search across the Optimus chapters, demonstrations, references and the original model timeline.',
 `<div class="ot-lookup" hidden><label>Search Tesla and Optimus<input type="search" autocomplete="off" maxlength="160" placeholder="Battery cells, hand, Fremont, rental…"></label><button class="ir-btn" type="button">Clear</button></div><p class="ot-notice" role="status"></p><ol id="ot-hits" hidden></ol>
<noscript><p>All chapters, the ${model('timeline','history')} and the ${link('sources','full reference list')} are readable without JavaScript.</p></noscript>
<nav class="ot-chapters" aria-label="Optimus chapters">${chapters.slice(1).map(([k,name,title,desc])=>`<a href="${url(k)}"><span>${h(name)} ↗</span><strong>${h(title)}</strong><small>${h(desc)}</small></a>`).join('')}</nav>`);
}
function index(views,history){
 const out=[];
 const heading=s=>s.replace(/<[^>]*>/g,'').replace(/&(amp|quot|#39|gt|lt);/g,(_,name)=>({amp:'&',quot:'"', '#39':"'",gt:'>',lt:'<'})[name]);
 const add=(category,title,context,href)=>out.push([category,title,context,href]);
 for(const [key,name,title,desc] of chapters){
   add('Chapter',title,desc,url(key));
   for(const hit of views[key].matchAll(/<section class="ir-section" id="([^"]+)"><h2>(.*?)<\/h2>/gs)){
     if(key||hit[1]!=='find')add(name,heading(hit[2]),desc,url(key)+'#'+hit[1]);
   }
 }
 for(const [key,title,place,control,,what] of tasks)add('Task',title,place+' · '+control+' · '+what,url('tasks')+'#task-'+key);
 for(const e of history.events)add('Model history',e.title,e.date+' · '+e.generation+' · '+e.summary,optimusPath+'#history-'+e.id);
 for(const s of sources)add(s.type,s.title,[s.publisher,s.date||'Undated',s.locator,s.scope,s.access,s.accessed].join(' · '),url('sources')+'#ref-'+s.id);
 return out;
}
export function teslaPages(ctx){
 const history=ctx.history(optimusPath);
 if(!history?.events?.length)throw Error('Missing Optimus timeline');
 const files=new Map();
 const put=(key,file,data)=>files.set(url(key).slice(1)+file,data);
 put('tasks','observations.csv',taskCsv());
 put('buying','trial.csv',blankTrial());
 put('investment','accounts.csv',accountsCsv());
 put('investment','source-cells.csv',factCsv());
 put('sources','references.csv',sourcesCsv());
 const views={'':overview(history),technology:technology(),tasks:taskPage(),manufacturing:factories(),buying:buying(),investment:investment(),media:media(),sources:register()};
 const lookup=`'use strict';\nwindow.OptimusIndex=${JSON.stringify(index(views,history)).replace(/</g,'\\u003c')};\n`;
 put('','research-index.js',lookup);
 const local=path=>path+'?v='+ctx.assetVersion(path.slice(1));
 const script=path=>`<script defer src="${path}"></script>\n`;
 const head=`<link rel="stylesheet" href="${local(base+'study.css')}">\n`;
 for(const [key] of chapters){
  let tail=script(local(base+'interaction.js'));
  if(!key)tail+=script(url('')+'research-index.js?v='+createHash('sha256').update(lookup).digest('hex').slice(0,10));
  if(!key||['tasks','sources','media'].includes(key))tail+=script(local('/assets/company-studies/optimus.js'));
  if(key==='buying')tail+=script(local('/assets/company-studies/trial.js'));
  const article=`<article class="ir ot" data-chapter="${key||'overview'}">${views[key]}
${ribbon(key)}
${fine('Tesla · Independent review by whyhumanoid · '+date+' · '+link('sources','Sources and method')+' · '+model('Optimus Gen 2'))}</article>`;
  writeChapter(ctx,files,{slug:'tesla',chapters,key,article,head,tail,
    stats:[[tasks.length,'Actions','tasks'],[screenings.length,'Media links','media'],[sources.length,'References','sources']]
  });
 }
 return files;
}
