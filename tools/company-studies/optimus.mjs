/* Editorial evidence only. No imports into the company, robot or deployment stores. */
import { readFileSync } from 'node:fs';
import { childPath,optimusPath } from './profile.mjs';
import { h,studyNavigation } from '../decision-research/kit.mjs';
export { h,optimusPath };
export const date = '29 Dec 2026';
export const chapters = [
 ['','Overview','Tesla','Tesla’s robotics programme and the results the public can check.'],
 ['technology','Technology','Which Optimus?','Compare the 2022 prototypes, Gen 2, the later hand and Tesla’s production plans. Examine the sensors, software, actuators and patents behind the claims.'],
 ['tasks','Task evidence','Who did the work?','Review the control, setting and limits of each Optimus task, from battery cells and charging to a teleoperated catch.'],
 ['manufacturing','Factories','What came off the line?','Follow the Fremont and Texas lines, component sourcing and reliability constraints. Distinguish design capacity, assembly and outside deliveries.'],
 ['buying','Buying','Would a trial make sense?','Check availability, cost claims, alternatives, integration and support. Calculate the cost of accepted work from your own observations.'],
 ['investment','Investment','What can an investor measure?','Read Tesla’s filings, segment accounts and performance award alongside management’s expectations for Optimus.'],
 ['media','Media','What the camera establishes','Compare three licensed photographs, original demonstrations, company webcasts and an outside view of the Texas site.'],
 ['sources','Sources','Check the evidence','Find original records, exact passages, publication dates and scope. Check which statements depend on the same event.']
];
export const url = key => childPath('tesla',key);
export const {ribbon} = studyNavigation(chapters,url);
export const sources = JSON.parse(readFileSync(new URL('./optimus-sources.json',import.meta.url),'utf8'));
export function checkSources(list){
 const ids = new Set(), urls = new Set();
 for(const s of list){
   if(!/^[a-z][a-z0-9-]*$/.test(s.id)||ids.has(s.id)||urls.has(s.url))throw Error('Duplicate or invalid Optimus reference '+s.id);
   if(new URL(s.url).protocol!=='https:'||['publisher','title','type','scope','locator','access','accessed'].some(k=>!s[k]?.trim()))throw Error('Invalid Optimus reference '+s.id);
   if(s.date!==null && (new Date(s.date).toISOString().slice(0,10)!==s.date||s.date>'2026-12-29'))throw Error('Invalid source date '+s.id);
   if(new Date(s.accessed).toISOString().slice(0,10)!==s.accessed||s.accessed>'2026-12-29'||(s.date&&s.date>s.accessed))throw Error('Invalid evidence date '+s.id);
   ids.add(s.id);urls.add(s.url);
 }
}
checkSources(sources);
const index=new Map(sources.map((s,i)=>[s.id,{...s,n:i+1}]));
export function ref(id){
 if(!index.has(id))throw Error('Unknown Optimus reference '+id);
 return index.get(id);
}
export const cite = ids => `<span class="ot-cites">${ids.split(' ').map(id=>{
 const s=ref(id);
 return `<a href="${url('sources')}#ref-${id}" aria-label="${h('Reference '+s.n+', '+s.publisher+', '+s.title)}" title="${h(s.title)}">[${s.n}]</a>`;
}).join(' ')}</span>`;
export const openSource = (id,text,seconds=0) => {
 const s=ref(id);
 if(seconds && (!Number.isInteger(seconds)||seconds<1||new URL(s.url).hostname!=='www.youtube.com'))throw Error('Invalid video locator '+id);
 return `<a href="${h(s.url+(seconds?'&t='+seconds+'s':''))}" rel="noopener noreferrer">${h(text)} ↗</a>`;
};
export function link(key,text,hash='',style=''){
 if(!chapters.some(([k])=>k===key))throw Error('Unknown Optimus chapter '+key);
 return `<a${style?' class="'+h(style)+'"':''} href="${url(key)}${hash?'#'+h(hash):''}">${h(text)}</a>`;
}
export const go=(key,text,hash='')=>link(key,text,hash,'ir-go');
export const model=(text,hash='')=>`<a href="${optimusPath}${hash?'#'+h(hash):''}">${h(text)}</a>`;
export const claim=(body,ids)=>body+' '+cite(ids);
export const csv = rows=>rows.map(row=>row.map(v=>{
 const s=String(v??'');
 if(typeof v==='number'&&!Number.isFinite(v))throw Error('Non-finite CSV cell');
 if(typeof v!=='number'&&/^\s*[=+@-]/.test(s))throw Error('Formula-like CSV cell');
 return '"'+s.replaceAll('"','""')+'"';
}).join(',')).join('\n')+'\n';
export const filter=(id,label,prompt,options=[])=>`<div class="ir-tools ot-tools" data-filter="${id}" hidden><label>${h(label)}<input type="search" maxlength="160" placeholder="${h(prompt)}" autocomplete="off"></label>${options.length?`<label>Filter by<select><option value="">All groups</option>${[...new Set(options)].map(x=>`<option>${h(x)}</option>`).join('')}</select></label>`:''}<button type="button" class="ir-btn">Clear</button><span role="status"></span></div>`;
