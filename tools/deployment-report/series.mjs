// Each entry is one researched case, one shared data table and two independently reviewed editions.
// Register the next dated study here after preparing its PDFs. Do not copy previous reports into a new route.
import { paths as offers } from './offer.mjs';
import { casePaths, caseTeaser, novaresArticle, pdfPath, trialCsv, studyTitle as novaresTitle } from './novares.mjs';

import { casePaths as xuhuiPaths, caseTeaser as xuhuiTeaser, xuhuiArticle, pdfPath as xuhuiPdf, csvFile as xuhuiFile, trialCsv as xuhuiCsv } from './xuhui.mjs';

const entries = [
  {
    key:'xuhui', date:'2026-12-22', paths:xuhuiPaths, crumb:{es:'AGIBOT · Xuhui',en:'AGIBOT · Xuhui'},
    jump:{es:'Caso Xuhui',en:'Xuhui case'}, teaser:xuhuiTeaser, article:xuhuiArticle,
    pdf:xuhuiPdf, file:xuhuiFile, csv:xuhuiCsv
  },
  {
    key:'novares', date:'2026-12-21', paths:casePaths, title:novaresTitle, crumb:{es:'Novares · Seseña',en:'Novares · Seseña'},
    jump:{es:'Caso Novares',en:'Novares case'}, teaser:caseTeaser, article:novaresArticle,
    pdf:pdfPath, file:'assets/novares-sesena/novares-g1-d.csv', csv:trialCsv
  }
];
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function publicationOrder(list){
  const paths=new Set(), keys=new Set(),dates=new Set(), files=new Set();
  for(const entry of list){
    const {key,date,file}=entry;
    if(!/^[a-z0-9-]+$/.test(key)||keys.has(key)||dates.has(date)||
      !/^\d{4}-\d\d-\d\d$/.test(date)||new Date(date).toISOString().slice(0,10)!==date)throw Error('Study identifier or date invalid or duplicated '+key);
    if(!/^assets\/[a-z0-9/-]+\.csv$/.test(file)||files.has(file)||!entry.csv().trim())throw Error('Study data missing or duplicated '+key);
    keys.add(key);dates.add(date);files.add(file);
    for(const l of ['es','en']){
      const path=entry.paths[l],pdf=entry.pdf(l);
      if(!path?.startsWith(offers[l])||!/^[a-z0-9-]+\/$/.test(path.slice(offers[l].length))||paths.has(path)||
        !entry.crumb[l]?.trim()||!entry.jump[l]?.trim()||!/^\/assets\/[a-z0-9/-]+\.pdf$/.test(pdf)||files.has(pdf))throw Error('Invalid study route or PDF '+key+' '+l);
      paths.add(path);files.add(pdf);
    }
  }
  return [...list].sort((a,b)=>b.date.localeCompare(a.date));
}
export const series=publicationOrder(entries);
export const studyPaths=series.flatMap(s=>Object.values(s.paths));
export function edition(entry,lang,version){
  const other=lang==='en'?'es':'en',out=entry.article(lang,version);
  for(const h of [entry.paths[other],entry.pdf(lang)+'?v=','/'+entry.file]){
    if(!out.body.includes('href="'+h))throw Error('Missing study link '+h);
  }
  if(!out.title||!out.description||!out.body.includes('<h1>')||!out.body.includes('https://'))throw Error('Incomplete study '+entry.key);
  return out;
}
export function seriesBlock(lang,version,list=series){
  const [lead,...archive]=list;
  const teaser=lead.teaser(lang,version);
  if(!teaser.includes('id="'+lead.key+'"')||!teaser.includes('href="'+lead.paths[lang]+'"')||!teaser.includes('href="'+lead.pdf(lang)+'?v='))throw Error('Missing lead study links '+lead.key);
  const links=archive.map(s=>`<li id="${s.key}"><a href="${s.paths[lang]}">${esc(s.title?.[lang] || s.crumb[lang])}</a>${s.title?.[lang]?` · ${esc(s.crumb[lang])}`:''} · <time datetime="${s.date}">${s.date}</time> · <a href="${s.pdf(lang)}?v=${version(s.pdf(lang).slice(1))}" download>PDF ↓</a></li>`);
  return {jump:['#'+lead.key,lead.jump[lang]],body:teaser+(archive.length?`<section id="case-archive"><h2>${lang==='es'?'Informes anteriores':'Previous case studies'}</h2><ul>${links.join('')}</ul></section>`:'')};
}
