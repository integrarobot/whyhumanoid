import {childPath} from '../company-studies/profile.mjs';
import {readFileSync} from 'node:fs';
import {h,studyNavigation} from '../decision-research/kit.mjs';
export {h,fmt,num,kicker,dl,intro,section,jumpbar,note,fine,detail,table,tile,cards,callouts,rows,bullets,search,graph} from '../decision-research/kit.mjs';
const read=k=>JSON.parse(readFileSync(new URL(k+'.json',import.meta.url),'utf8'));
export const cases=read('cases'),sources=read('sources'),directory=read('directory'),contracts=read('contracts'),media=read('media'),finance=read('segment');
export const totalSources=new Set([...Object.values(sources),...directory].map(v=>v.url)).size;
// Frozen export namespace. URLs in shared CSV files remain valid.
export const root='/research/universal-robots/',base='/assets/universal-robots/',date='2026-12-29';
export const chapters=[
 ['','Overview','Inside Universal Robots','Follow one part through a machine shop. Evaluate the UR5 and its successors, the cost of the cell and the evidence behind the investment.'],
 ['cnc','CNC','Should the lathe run a third shift?','Compare Toolcraft, Heemskerk, WST Fab, JC Gibbons and other shops. Check the real constraint before buying a machine tending cell.'],
 ['cases','Projects','A task at a time','Look up a site, model, task or integrator. Follow the source for each result, who reported it and the test still needed.'],
 ['models','Arms','Which arm fits the job?','Trace the first UR5 and later generations. Check payload, reach, repeatability, controller and conflicts in the specifications.'],
 ['cell','Tooling','What goes around the arm?','Choose workholding, grippers, feeders, vision, measurement and software for machining, assembly, inspection and palletising.'],
 ['buying','Buying','Who will deliver the cell?','Scope a trial, identify integrators and compare proposals against the same production requirement. Draft a request for quotation locally.'],
 ['operations','Operations','From delivery to a working shift','Plan commissioning, safety, operator training, fault recovery, secure access, maintenance and service across shifts.'],
 ['costs','Costs','What will a good part cost?','Compare cell cost, staffing and capacity at equal output. Test the effect of demand, failures and changeovers in a local scenario.'],
 ['contracts','Contracts','What did the buyer order?','Examine US spending records and European procurement notices. Distinguish a tool, a robot, an obligation and a working cell.'],
 ['voices','Operators','What changed for the operator?','Compare operator accounts with supplier interviews, missing testimony and the consequences of changing an order or a shift.'],
 ['media','Media','What a picture can tell us','Inspect credited photographs and technical illustrations. Follow original videos back to a named project and its limitations.'],
 ['investment','Investment','What does Teradyne disclose?','Trace Robotics revenue, expenses and pre-tax results since the acquisition. Separate Universal Robots from the group and MiR.'],
 ['library','Sources','Find the original record','Search the manufacturer’s case directory, technical documents, company filings, operator accounts and public datasets.'],
 ['method','Method','From a machine shop to the next robot','Download the evidence, inspect the scope of each claim and apply the same questions in a new setting.']
];
export const url=(id='')=>{
 if(!chapters.some(([k])=>k===id))throw Error('Unknown chapter '+id);
 return childPath('universal-robots',id);
};
export const {ribbon}=studyNavigation(chapters,url);
export const go=(id,label,style='',anchor='')=>`<a class="ir-go ${style}" href="${url(id)}${anchor}">${h(label)} <span aria-hidden="true">↗</span></a>`;
export const jump=(id,label,anchor='')=>`<a href="${url(id)}${anchor}">${h(label)}</a>`;
export const byId=id=>{
 const r=cases.find(x=>x.id===id);
 if(!r)throw Error('Missing case '+id);
 return r;
};
export const place=r=>r.site.includes(r.country)?r.site:r.site+', '+r.country;
export const project=(id,label)=>jump('cases',label||byId(id).org,'#'+byId(id).id);
export const ext=(u,t,tip='')=>{
 if(!/^https:\/\//.test(u))throw Error('Bad reference '+u);
 return `<a class="ir-out" href="${h(u)}" target="_blank" rel="noopener noreferrer"${tip?' title="'+h(tip)+'"':''}>${h(t)}</a>`;
};
export const label=id=>{if(!Object.hasOwn(sources,id))throw Error('Missing reference '+id);return sources[id]};
export function ref(id,text){
 const {url,title,publisher,locator,access}=label(id);
 return ext(url,text||title,publisher+' · '+locator+(access==='Web index'?' · Reviewed via web index':''));
}
export const refs=(...ks)=>`<div class="ir-refs">${ks.map(k=>Array.isArray(k)?ref(...k):ref(k)).join('')}</div>`;
export const lines=list=>list.map(([title,text,...ks])=>[title,text+refs(...ks)]);
export const split=(a,b)=>`<div class="ir-split"><div>${a}</div><div>${b}</div></div>`;
export const download=(file,t)=>`<a href="${root}data/${file}" download>${h(t)}</a>`;
export const buttons=`<button type="button" class="ir-btn" data-download>Export results</button>`;
export const results=key=>`<div data-show="${key}"></div><div class="ir-pages" data-nav="${key}"></div>`;
export const fieldNames=['Site and identity','Work and constraint','Cell and integrator','People and handover','Safety and unknowns','Reported result','Whose account'];
export const interested=r=>r.evidence==='Operator identifies project';
export const stats={
 direct:cases.filter(interested).length,operators:new Set(cases.map(c=>c.org)).size,
 running:cases.filter(c=>c.stage==='Production').length,
 directProduction:cases.filter(c=>interested(c)&&c.stage==='Production').length,
 countries:new Set(cases.filter(c=>c.country!=='North America').map(c=>c.country)).size
};
export function picture(id,hero=false){
 const r=media.images.find(v=>v.ref===id),s=label(id);
 const license=ext(r.license,r.license.includes('by-sa')?'CC BY-SA 4.0':'CC BY 4.0');
 return `<figure class="ir-photo ur-photo"><img src="${base}${h(r.name)}" width="${r.width}" height="${r.height}" alt="${h(r.alt)}" ${hero?'fetchpriority="high"':'loading="lazy"'}><figcaption>${h(r.model)} · ${h(r.place)} · ${h(s.published)}<br>${ref(id,s.publisher)} · ${license} · ${hero?jump('media','Image notes','#'+id):'Unmodified image'}</figcaption></figure>`;
}
