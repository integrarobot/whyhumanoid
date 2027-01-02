/* One public company identity. Chapters reuse the catalogue page, its evidence
 * counts and its original page builder. They never add catalogue records. */
const h = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const optimusPath = '/humanoids/tesla-optimus-gen-2-86/';
export const companyPath = slug => '/companies/' + slug + '/';
export const childPath = (slug, key) => companyPath(slug) + (key ? key + '/' : '');
const base = '/assets/company-studies/';
const asset = (file, version) => base + file + '?v=' + version(base.slice(1) + file);
export const profileHead = version => `<link rel="stylesheet" href="${asset('profile.css',version)}">\n`;
const profiles = {
 'intuitive-surgical': {
   name: 'Intuitive Surgical',
   title: 'Intuitive Surgical | da Vinci, Ion, hospitals and investment',
   description: 'Choose a surgical programme, compare hospitals, costs and outcomes, and follow Intuitive Surgical’s financial record and original filings.',
   primary: ['systems','hospitals','buying','costs','investment'],
   routes: [['buying','Plan a hospital purchase'],['hospitals','Follow a hospital'],['investment','Analyse ISRG']],
   labels: {systems:'Systems',hospitals:'Hospitals',buying:'Buying',costs:'Costs',safety:'Safety and recalls',voices:'Patients and clinicians',procurement:'Public contracts',financials:'Financial statements',library:'Source library',method:'Method and downloads'},
   study: ['hospitals','Hospital research'],
   legacy: true, market: true
 },
 'universal-robots': {
   name: 'Universal Robots',
   title: 'Universal Robots | Cobots, projects, costs and Teradyne',
   description: 'Follow UR5 and UR5e projects from the first part to a working cell. Compare arms, equipment, integration, operators, costs and Teradyne’s Robotics segment.',
   primary: ['models','cases','buying','costs','investment'],
   routes: [['cnc','Start with a CNC job'],['cases','Find a project'],['costs','Cost a part']],
   labels: {models:'Arms',cnc:'CNC machine tending',cases:'Projects',cell:'Tooling and vision',buying:'Buying',operations:'Service and operation',costs:'Costs',contracts:'Public contracts',voices:'Operators',library:'Source library',method:'Method and downloads'},
   study: ['cases','Project research'],
   legacy: true
 },
 tesla: {
   name:'Tesla',
   title:'Tesla | Optimus, manufacturing, field evidence and investment',
   description:'Track Optimus from prototype to production. Inspect the work shown, who controlled it, what Fremont and Texas can establish and what Tesla discloses to investors.',
   primary:['technology','tasks','manufacturing','buying','investment'],
   routes:[['tasks','Check a task'],['manufacturing','Compare the factories'],['buying','Plan a trial']],
   labels:{technology:'Technology',tasks:'Task evidence',manufacturing:'Factories',buying:'Buying',investment:'Investment',media:'Media',sources:'Sources and method'},
   study:['tasks','Optimus research'],
   market:true
 }
};
export const profilePaths = Object.keys(profiles).map(companyPath);
const control = (label, destination, selected = false, extra = '') =>
 `<a${extra} href="${h(destination)}"${selected?' aria-current="page"':''}>${h(label)}</a>`;

function navigation(profile, slug, key, chapters, hasNews) {
 const home = companyPath(slug);
 const label = id => profile.labels[id] || chapters.find(([k])=>k===id)[1];
 const url = id => childPath(slug,id);
 const shortcuts = profile.primary.map(k=>[k,label(k)]).concat(hasNews?[['#news','News']]:[]);
 const company = [
   ['#company-facts','Key facts'],
   ['#deployment-records','Deployment records'],
   ...(hasNews?[['#news','News']]:[]),
   ...(profile.market?[['#quote','Quote and chart'],['#theses','Investment theses']]:[]),
   ...(slug==='tesla'?[['#robotics-research','Robotics map'],['#manufacturing','Manufacturing records'],[optimusPath,'Optimus Gen 2']]:[]),
   ['#company-sources','Company sources']
 ];
 const all = chapters.map(([k],i) =>
   `<a href="${url(k)}" data-route-key="${k}"${key===k?' aria-current="page"':''}><span>${String(i+1).padStart(2,'0')} </span>${h(label(k))}</a>`
 ).join('');
 const search = control('Search', home+'#find',false,' class="cs-search"');
 return `<nav id="ir-top" class="cs-nav" aria-label="${h(profile.name)} sections">
<a class="cs-skip" href="#company-content">Skip to content <span aria-hidden="true">↓</span></a>
<div class="cs-short">${control(key?profile.name:'Overview',home,!key)}
${shortcuts.map(([k,l])=>control(l,k.startsWith('#')?home+k:url(k),key===k)).join('')}${search}</div>
<div class="cs-menu"><div class="cs-directory-pages" data-route-list>${all}</div>
<div class="cs-direct">${company.map(([p,t])=>control(t,p.startsWith('#')?home+p:p)).join('')}${search}</div></div>
</nav>`;
}

export function evidenceBoundary(study) {
 const [key,label] = study.profile.study;
 return `<p class="cs-boundary"><b>Catalogue scope.</b> Only linked catalogue records count here. <a href="${childPath(study.slug,key)}">${h(label)}</a> follows individual observations separately. A study can revisit the same site, task or machine.</p>`;
}
export function coverageLinks(study,c) {
 const links=study.stats.map(([value,unit,key,hash=''])=>[value,unit,childPath(study.slug,key)+hash]);
 const cases=c.cases?.length??0, maker=c.as_maker?.records;
 const boundary = maker && cases
   ? `<p class="cs-count-note"><a href="#deployment-records">Catalogue</a> · ${maker} maker records · ${cases} linked ${cases===1?'case':'cases'}. ${c.as_maker.status.unc===maker?'Every record is marked unconfirmed.':'Check each status and model separately.'} Research observations are counted separately.</p>`
   : `<p class="cs-count-note">These are research observations. <a href="#deployment-records">Catalogue records</a> follow separate inclusion rules.</p>`;
 return `<div class="cs-counts">${links.map(([v,l,u])=>`<a href="${h(u)}"><b>${h(v)}</b><span>${h(l)}</span></a>`).join('')}</div>${boundary}`;
}
export function routes(study) {
 return `<div class="cs-routes">${study.profile.routes.map(([k,t])=>control(t,childPath(study.slug,k))).join('')}</div>`;
}
export const disclose = (label, description, id='') =>
 `<details class="cs-fold"${id?' id="'+h(id)+'"':''}><summary><span>${h(label)}</span><small>${h(description)}</small></summary>`;

export function writeChapter(ctx, files, {slug,chapters,key,article,head,tail,lead,stats,cover}) {
 const profile=profiles[slug], path=childPath(slug,key), home=companyPath(slug);
 const [,name,,description]=chapters.find(([k])=>k===key);
 const nav=navigation(profile,slug,key,chapters,ctx.hasNews?.(home)??true);
 head+=profileHead(ctx.assetVersion);
 tail+=`<script defer src="${asset('profile.js',ctx.assetVersion)}"></script>\n`;
 const study={slug,profile,article,nav,head,tail,lead,stats,cover};
 const dest = path.slice(1)+'index.html';
 if(files.has(dest))throw Error('Two company chapters at '+path);
 if(!key) {
   // The catalogue renderer owns the only company overview, title, H1 and canonical.
   files.set(dest,ctx.companyOverview(home,study));
 } else {
   const trail=ctx.crumbs([['/','whyhumanoid'],['/companies/','Companies'],[home,profile.name],[null,name]]);
   const body=trail+`<div class="ir cs-shell">${nav}<div id="company-content" tabindex="-1">${article}</div></div>`;
   files.set(dest,ctx.page({title:`${profile.labels[key]||name} | ${profile.name} · whyhumanoid`,description,path,body,section:'companies',wide:true,head,tail,type:'article'}));
 }
 if(profile.legacy){
   // Data and exports retain their published addresses. Only HTML moves.
   const old = 'research/'+slug+'/'+(key?key+'/':'')+'index.html';
   const label = key ? profile.name+' · '+name : profile.name;
   files.set(old,movedDocument(ctx,label,path,article));
 }
}

function movedDocument({page,assetVersion},label,path,article) {
 // Preserve the fragment with scripting off as well. Only the matching link is
 // shown by :target. Dynamic filter expressions need JS in both versions.
 const ids = new Set(['ir-top',...Array.from(article.matchAll(/\sid="([^"]+)"/g),m=>m[1])]);
 const links = [...ids].map(id=>{
   const site=/^lookup=facilities&amp;q=#([a-z0-9._-]+)$/.exec(id);
   if(!site&&!/^[a-zA-Z0-9._:-]+$/.test(id))throw Error('Unsupported saved section ID on '+path+' '+id);
   const fragment=site?'lookup=facilities&amp;q=%23'+site[1]:id;
   return `<a class="cs-fragment" id="${id}" href="${path}#${fragment}">Continue to the saved section ↗</a>`;
 }).join('');
 const body=`<article class="cs-move"><p class="kicker">Company research</p><h1>${h(label)}</h1>
<p>This guide now belongs to the company profile. The original chapters and downloads are still available.</p>
<p>${links}<a data-company-target href="${path}">Continue to ${h(label)} ↗</a></p></article>`;
 return page({title:`${label} has moved · whyhumanoid`,description:'Open this chapter on the company profile.',path,body,noindex:true,head:profileHead(assetVersion),tail:`<script defer src="${asset('moved.js',assetVersion)}"></script>`});
}
