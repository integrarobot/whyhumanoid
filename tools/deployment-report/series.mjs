// Each entry is one researched case, one shared data table and two independently reviewed editions.
// Register the next dated study here after preparing its PDFs. Do not copy previous reports into a new route.
import { paths as offers } from './offer.mjs';
import { casePaths, caseTeaser, novaresArticle, pdfPath, trialCsv, studyTitle as novaresTitle } from './novares.mjs';

import { casePaths as xuhuiPaths, caseTeaser as xuhuiTeaser, xuhuiArticle, pdfPath as xuhuiPdf, csvFile as xuhuiFile, trialCsv as xuhuiCsv } from './xuhui.mjs';

import * as moxi from './moxi.mjs';

import * as audi from './audi.mjs';

import * as digit from './digit.mjs';

import * as helix from './helix.mjs';

import * as pepper from './pepper.mjs';

import * as bmw from './bmw.mjs';

const entries = [
  {
    key:'bmw', date:'2027-01-01', paths:bmw.casePaths, title:bmw.studyTitle, crumb:{es:'BMW · Figure 02',en:'BMW · Figure 02'},
    jump:{es:'Caso BMW',en:'BMW case'}, teaser:bmw.caseTeaser, article:bmw.bmwArticle,
    pdf:bmw.pdfPath, file:bmw.csvFile, csv:bmw.trialCsv
  },
  {
    key:'pepper', date:'2026-12-31', paths:pepper.casePaths, title:pepper.studyTitle, crumb:{es:'Pepper · UZ Brussel',en:'Pepper · UZ Brussel'},
    jump:{es:'Caso Pepper',en:'Pepper case'}, teaser:pepper.caseTeaser, article:pepper.pepperArticle,
    pdf:pepper.pdfPath, file:pepper.csvFile, csv:pepper.trialCsv
  },
  {
    key:'helix', date:'2026-12-30', paths:helix.casePaths, title:helix.studyTitle, crumb:{es:'Figure · Helix 2.5',en:'Figure · Helix 2.5'},
    jump:{es:'Caso Figure',en:'Figure case'}, teaser:helix.caseTeaser, article:helix.helixArticle,
    pdf:helix.pdfPath, file:helix.csvFile, csv:helix.trialCsv
  },
  {
    key:'digit', date:'2026-12-29', paths:digit.casePaths, title:digit.studyTitle, crumb:{es:'GXO · Flowery Branch',en:'GXO · Flowery Branch'},
    jump:{es:'Caso GXO',en:'GXO case'}, teaser:digit.caseTeaser, article:digit.digitArticle,
    pdf:digit.pdfPath, file:digit.csvFile, csv:digit.trialCsv
  },
  {
    key:'audi', date:'2026-12-28', paths:audi.casePaths, title:audi.studyTitle, crumb:{es:'Audi FAW · Changchun',en:'Audi FAW · Changchun'},
    jump:{es:'Caso Audi FAW',en:'Audi FAW case'}, teaser:audi.caseTeaser, article:audi.audiArticle,
    pdf:audi.pdfPath, file:audi.csvFile, csv:audi.trialCsv
  },
  {
    key:'moxi', date:'2026-12-23', paths:moxi.casePaths, title:moxi.studyTitle, crumb:{es:'Moxi · CHLA',en:'Moxi · CHLA'},
    jump:{es:'Caso Moxi',en:'Moxi case'}, teaser:moxi.caseTeaser, article:moxi.moxiArticle,
    pdf:moxi.pdfPath, file:moxi.csvFile, csv:moxi.trialCsv
  },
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
// The case CSV supplies a stable, unique file stem for both image downloads.
export const infographicFile = (entry,lang) => entry.file.slice(0,-4)+'-infographic-'+lang+'.png';

export function checkInfographics(list,read){
  for(const entry of list){
    const files=['es','en'].map(lang=>infographicFile(entry,lang));
    const images=files.map(file=>{
      const bytes=read(file);
      if(bytes.length<45 || bytes.subarray(0,16).toString('hex')!=='89504e470d0a1a0a0000000d49484452' ||
         !bytes.readUInt32BE(16) || !bytes.readUInt32BE(20) ||
         bytes.subarray(-12).toString('hex')!=='0000000049454e44ae426082')throw Error('Invalid PNG '+file);
      return bytes;
    });
    if(images[0].equals(images[1]))throw Error('Identical infographic translations for '+entry.key);
  }
}

function infographicLinks(entry,lang,version){
  const label=lang==='es'?'Infografía':'Infographic';
  const links=[lang,lang==='es'?'en':'es'].map(l=>{
    const f=infographicFile(entry,l);
    const name=l==='es'?'Español':'English';
    const action=lang==='es'?'Descargar infografía en '+(l==='es'?'español':'inglés'):'Download infographic in '+(l==='es'?'Spanish':'English');
    return '<a href="/'+f+'?v='+version(f)+'" download="whyhumanoid-'+entry.key+'-'+l+'.png" type="image/png" hreflang="'+l+'" aria-label="'+action+' (PNG)"><span lang="'+l+'">'+name+'</span> <span aria-hidden="true">↓</span></a>';
  });
  return '<span class="nv-infographics" role="group" aria-label="'+label+' (PNG)"><strong>'+label+' · PNG</strong>'+links.join('')+'</span>';
}

export function edition(entry,lang,version){
  const other=lang==='en'?'es':'en',out=entry.article(lang,version);
  for(const h of [entry.paths[other],entry.pdf(lang)+'?v=','/'+entry.file]){
    if(!out.body.includes('href="'+h))throw Error('Missing study link '+h);
  }
  if(!out.title||!out.description||!out.body.includes('<h1>')||!out.body.includes('https://'))throw Error('Incomplete study '+entry.key);
  const resources=/(<nav class="nv-actions"[^>]*>[^]*?)<\/nav>/;
  if(!resources.test(out.body))throw Error('Missing study resource navigation '+entry.key);
  return {...out,body:out.body.replace(resources,(_,nav)=>nav+infographicLinks(entry,lang,version)+'</nav>')};
}
export function seriesBlock(lang,version,list=series){
  const [lead,...archive]=list;
  const teaser=lead.teaser(lang,version);
  if(!teaser.includes('id="'+lead.key+'"')||!teaser.includes('href="'+lead.paths[lang]+'"')||!teaser.includes('href="'+lead.pdf(lang)+'?v='))throw Error('Missing lead study links '+lead.key);
  const links=archive.map(s=>`<li id="${s.key}"><a href="${s.paths[lang]}">${esc(s.title?.[lang] || s.crumb[lang])}</a>${s.title?.[lang]?` · ${esc(s.crumb[lang])}`:''} · <time datetime="${s.date}">${s.date}</time> · <a href="${s.pdf(lang)}?v=${version(s.pdf(lang).slice(1))}" download>PDF ↓</a></li>`);
  return {jump:['#'+lead.key,lead.jump[lang]],body:teaser+(archive.length?`<section id="case-archive"><h2>${lang==='es'?'Informes anteriores':'Previous case studies'}</h2><ul>${links.join('')}</ul></section>`:'')};
}
