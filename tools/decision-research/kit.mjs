import { readFileSync } from 'node:fs';
export const data = key=>JSON.parse(readFileSync(new URL(key+'.json',import.meta.url),'utf8'));
export const ref=data('references');
export const financial=data('statements');
export const root='/research/intuitive-surgical/';
export const base='/assets/decision-research/';
export const date='29 Dec 2026';
export const chapters=[
 ['','Overview','Inside Intuitive','How a surgical robot becomes a hospital programme and how that programme earns money for its supplier.'],
 ['systems','Systems','What the hospital receives','Compare the platforms, instruments, software, support and training that make up an Intuitive programme.'],
 ['media','Media','Photos and videos','View the hardware, follow hospital launches and distinguish a simulation from clinical service.'],
 ['buying','Buying','The hospital decision','Follow a purchase from the first service-line question through tender, installation, first use and review.'],
 ['costs','Costs','What will a case cost?','Compare purchase, lease and payment per use for the same patients and the same operating room.'],
 ['hospitals','Hospitals','From order to operating room','Trace the evidence behind a hospital programme. See which step each document can establish.'],
 ['markets','Markets','What can we verify in each market?','Explore country evidence, declared equipment in South Korea and operating programmes in Japan.'],
 ['outcomes','Outcomes','What improves, for whom?','Read the clinical comparisons by operation, comparator and endpoint. Separate evidence for da Vinci from evidence for Ion.'],
 ['safety','Safety','Is this configuration covered?','Find US clearances and recalls, then check the exact model, indication, instrument, software and lot.'],
 ['voices','Voices','What people experienced','Read what clinicians, patients and investigators report. Follow the questions that their experience raises.'],
 ['press','Press','The independent record','Compare reporting about surgical robots with primary records and the company’s disclosures.'],
 ['investment','Investment','What has to go right?','Connect procedure volume to recurring revenue, reinvestment, returns and the expectations in the share price.'],
 ['financials','Financials','The operating record','Inspect 26 financial years, quarterly trends, source filings and individual reported values.'],
 ['procurement','Contracts','What did the buyer commit to?','Read public tender stages, awards, equipment supply and maintenance commitments. Distinguish obligations from hospital activity.'],
 ['library','Sources','The source library','Search Intuitive’s regional sites, SEC filings and supporting research. Read the source behind a figure or a claim.'],
 ['method','Method','How to study a robot','A reusable evidence model for purchasing, integrating, operating and investing in robotics.']
];
export const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const fmt=(n,d=0)=>n==null?'n/a':n.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d});
export const num=n=>String(n).padStart(2,'0');
export const url=(id='')=>root+(id?id+'/':'');
export function source(k,label){
 const u=ref[k]||(/^https:\/\//.test(k)?k:null);
 if(!u)throw Error('Missing source '+k+' / '+label);
 return `<a class="ir-out" href="${h(u)}" target="_blank" rel="noopener noreferrer">${h(label)}</a>`;
}
export const refs=(...items)=>`<div class="ir-refs">${items.map(i=>source(i[0],i[1])).join('')}</div>`;
export const go=(id,label,style='',anchor='')=>`<a class="ir-go ${style}" href="${url(id)}${anchor}">${h(label)} <span aria-hidden="true">↗</span></a>`;
export const jump=(id,label,anchor='')=>`<a href="${url(id)}${anchor}">${h(label)}</a>`;
export const kicker=t=>`<p class="ir-k">${h(t)}</p>`;
export const dl=(arr)=>`<dl class="ir-dl">${arr.map(([k,v])=>`<div><dt>${h(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
export const paragraph=(s)=>`<p>${s}</p>`;
export const intro=(k,t,lead,actions='')=>`<header class="ir-intro">${kicker(k)}<h1>${h(t)}</h1><p class="ir-lead">${lead}</p>${actions?`<div class="ir-actions">${actions}</div>`:''}</header>`;
export const section=(id,title,sub,content,tag='')=>`<section class="ir-section" id="${h(id)}">${tag?kicker(tag):''}<h2>${h(title)}</h2>${sub?`<p class="ir-sub">${sub}</p>`:''}${content}</section>`;
export const jumpbar=(xs)=>`<nav class="ir-jumps" aria-label="On this page">${xs.map(([id,n])=>`<a href="#${h(id)}">${h(n)} <span aria-hidden="true">↓</span></a>`).join('')}</nav>`;
export const note=(title,t,cls='')=>`<aside class="ir-note ${cls}"><strong>${h(title)}</strong><p>${t}</p></aside>`;
export const fine=t=>`<p class="ir-fine">${t}</p>`;
export const detail=(k,title,body,open=false)=>`<details class="ir-detail"${open?' open':''}><summary><span>${h(k)}</span> <b>${h(title)}</b></summary><div class="ir-in">${body}</div></details>`;
export const table=(headers,rows,caption='',cls='')=>`<div class="ir-scroll" tabindex="0" role="region" aria-label="${h(caption||headers[0])}"><table class="ir-t ${cls}">${caption?`<caption>${h(caption)}</caption>`:''}<thead><tr>${headers.map(x=>`<th scope="col">${h(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>!i?`<th scope="row">${v}</th>`:`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
export const tile=(tag,title,body,links='',id='')=>`<article class="ir-tile"${id?` id="${id}"`:''}>${kicker(tag)}<h3>${h(title)}</h3><p>${body}</p>${links}</article>`;
export const cards=(items,n=3)=>`<div class="ir-cards ir-c${n}">${items.join('')}</div>`;
export const callouts=(items)=>`<div class="ir-numbers ir-n${items.length}">${items.map(([v,label,caption])=>`<div>${kicker(label)}<strong>${h(v)}</strong><small>${caption}</small></div>`).join('')}</div>`;
export const rows=arr=>`<div class="ir-rows">${arr.map(([tag,title,t,extra=''])=>`<article>${kicker(tag)}<h3>${h(title)}</h3><div><p>${t}</p>${extra}</div></article>`).join('')}</div>`;
export const bullets=arr=>`<ul class="ir-bullets">${arr.map(v=>`<li>${v}</li>`).join('')}</ul>`;
export const photoInfo={
 '02':['The patient cart of a da Vinci Xi beside a demonstration platform.','Patient cart'],
 '03':['Detail of the da Vinci Xi model marking.','Model identification'],
 '04':['Four articulated arms over a demonstration stand.','Patient-side arms'],
 '08':['The colour-coded pedals of the surgeon console.','Console controls'],
 '11':['Instrument arms and their connections to the cart.','Instrument mounts'],
 '15':['Instruments manipulating coloured shapes in a practice box.','Practice task']
};
export const credit=id=>`https://commons.wikimedia.org/wiki/File:2023-09_-_Robot_chirurgien_Da_Vinci_Xi_-_Centre_hospitalier_de_Vesoul_-_${id}.jpg`;
export const attribution=id=>`${source(credit(id),'A.BourgeoisP')} · ${source('https://creativecommons.org/licenses/by-sa/4.0/','CC BY-SA 4.0')}`;
export const picture=(id,cls='')=>`<figure class="ir-photo ${cls}"><img src="${base}vesoul-${id}.jpg" alt="${h(photoInfo[id][0])}" loading="lazy"><figcaption>${photoInfo[id][1]} · Xi, Vesoul, France · ${attribution(id)}</figcaption></figure>`;
export function studyNavigation(name, chapters, url){
  const ribbon=(id)=>{
   const i=chapters.findIndex(([k])=>k===id);
   const s=chapters[i]; const next=chapters[(i+1)%chapters.length],prev=chapters[(i+chapters.length-1)%chapters.length];
   return `<nav class="ir-end" aria-label="Previous and next chapters"><a href="${url(prev[0])}"><span>← Previous</span>${prev[1]}</a><a href="${url(next[0])}"><span>Next →</span>${next[1]}</a></nav>`;
  };
  function navbar(id){
   const links=chapters.map(([k,n],i)=>`<a href="${url(k)}"${id===k?' aria-current="page"':''}><span>${num(i+1)} </span>${n}</a>`).join('')+`<a class="ir-nav-find" href="${url()}#find" aria-label="Search the ${h(name)} collection">Search</a>`;
   return `<nav id="ir-top" class="ir-nav" aria-label="${h(name)} research"><div>${links}</div><details><summary>${h(name)} <span>${chapters.find(x=>x[0]===id)[1]} · Chapters</span></summary><div>${links}</div></details></nav>`;
  }
  return {ribbon,navbar};
}
export const {ribbon,navbar}=studyNavigation('Intuitive',chapters,url);
export const search=(key,label,placeholder,filters=[],buttons='')=>`<div class="ir-tools" data-search="${key}"><label>${h(label)}<input type="search" autocomplete="off" placeholder="${h(placeholder)}"></label>${filters.map(f=>`<label>${h(f)}<select><option>All</option></select></label>`).join('')}<button type="button" class="ir-btn" data-reset>Clear</button>${buttons}</div><div class="ir-count" data-count="${key}" role="status"></div>`;
export function graph(label,points,unit='',fmtv=x=>fmt(x),tall=false){
 const width=690,height=tall?290:226,offset=60,pad=14,gw=width-offset-pad,gh=height-60;
 const hi=Math.max(...points.map(p=>p[1]),.01),lo=Math.min(...points.map(p=>p[1]),0);
 const x=i=>offset+gw*i/(points.length-1),y=v=>height-36-(v-lo)*gh/(hi-lo);
 const line=points.map(([,v],i)=>[x(i).toFixed(1),y(v).toFixed(1)].join(',')).join(' ');
 const ticks=[lo,(hi+lo)/2,hi].map(v=>`<path d="M${offset} ${y(v)}H${width-pad}" class="ir-gridline"/><text x="${offset-9}" y="${y(v)+4}" text-anchor="end">${h(fmtv(v))}</text>`).join('');
 const rows=points.map(([date,v],i)=>`<g><circle cx="${x(i)}" cy="${y(v)}" r="${i===points.length-1?5:3}"><title>${h(date)} · ${h(fmtv(v))} ${h(unit)}</title></circle>${i===0||i===points.length-1||i%Math.ceil(points.length/5)===0&&i<points.length-2?`<text x="${x(i)}" y="${height-7}" text-anchor="${i===points.length-1?'end':'middle'}">${h(date)}</text>`:''}</g>`).join('');
 return `<figure class="ir-plot"><figcaption>${h(label)}<span>${h(unit)}</span></figcaption><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${h(label)}. ${h(points[0][0])} to ${h(points.at(-1)[0])}, ${h(fmtv(points[0][1]))} to ${h(fmtv(points.at(-1)[1]))} ${h(unit)}">${ticks}<polygon points="${x(0)},${y(0)} ${line} ${x(points.length-1)},${y(0)}"/><polyline points="${line}"/>${rows}</svg></figure>`;
}
