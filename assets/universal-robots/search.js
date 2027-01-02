/* Shared, keyboard-operable lists for the website and portable review. */
(function(){
 'use strict';
 const {one,all,esc:e,url,renderList,exportCSV}=window.ResearchUI;
 const data=window.urData;
 const paths=new Map(all('#ir-top [data-route-key]').map(a=>[a.dataset.routeKey,a.href]));
 function link(dst,text){
   const [key,anchor]=dst.split('#'),href=paths.get(key);
   return `<a href="${e(href+'#'+anchor)}">${e(text)}</a>`;
 }
 if(data.lookup){
   const show=list=>'<div class="ur-hits">'+list.map(([type,title,subtitle,dst])=>`<article><p class="ir-k">${e(type)}</p><div><h3>${link(dst,title)}</h3><p>${e(subtitle)}</p></div></article>`).join('')+'</div>';
   const view=renderList('find',{items:data.lookup,fields:[r=>r[0]],hay:r=>[r[0],r[1],r[2],r[4]].join(' '),view:show,size:5,plural:'entries'});
   const bar=one('[data-search="find"]'),input=one('input',bar),select=one('select',bar);
   const sortByMatch=()=>{
     const empty=!input.value.trim()&&!select.value;
     one('[data-show="find"]').hidden=one('[data-nav="find"]').hidden=empty;
     if(!empty)view.refresh();
     else one('[data-count="find"]').textContent='Search the chapters, projects, contracts, media and source index.';
   };
   input.oninput=select.onchange=sortByMatch;
   one('[data-reset]',bar).addEventListener('click',sortByMatch);
   sortByMatch();
 }
 if(data.refs){
  renderList('refs',{items:data.refs,fields:[r=>r.type,r=>r.role,r=>r.access],hay:r=>Object.values(r).join(' '),exactId:r=>r.id,size:10,plural:'sources',
   view:rr=>'<div class="ur-hits">'+rr.map(r=>`<article><p class="ir-k">${e(r.type)}<br>${e(r.access)}</p><div><h3>${url(r.url,r.title)}</h3><p>${e(r.publisher)} · ${e(r.published||'Date unavailable')}</p><p>${e(r.locator)}</p></div></article>`).join('')+'</div>',
   download:rr=>exportCSV('selected-sources.csv',[['ID','Type','Publisher','Role','Title','Date','Locator','Checked','Access','URL'],...rr.map(r=>[r.id,r.type,r.publisher,r.role,r.title,r.published,r.locator,r.checked,r.access,r.url])])
  });
  const clean=x=>x.replace(/[\s-]/g,'').replace(/^ur/i,'UR');
  renderList('pages',{items:data.pages,fields:[r=>r.tag,r=>r.models.map(clean),r=>r.clues],hay:r=>[r.label,r.url,r.tag,r.industry,r.model,...r.models,...r.clues,...r.tasks.flat()].join(' '),exactId:r=>r.key,size:10,plural:'case pages',
   view:rr=>'<div class="ur-hits">'+rr.map(r=>`<article><p class="ir-k">${e(r.tag||'No location tag')}<br>${e(r.industry)}</p><div><h3>${url(r.url,r.label)}</h3><p>Text mentions · ${e(r.models.join(', ')||'No model detected')}</p>
    <p>${e(r.clues.join(' · ')||'No topic clue')}</p>
    ${r.tasks.length?'<div class="ir-refs">'+r.tasks.map(([id,org,task])=>link('cases#'+id,org+' · '+task)).join('')+'</div>':''}</div></article>`).join('')+'</div>',
   download:rr=>exportCSV('case-directory.csv',[['Page','Location tag','Industry','Model mentions','Topic clues','Review keys','URL'],...rr.map(r=>[r.label,r.tag,r.industry,r.models.join(' | '),r.clues.join(' | '),r.tasks.map(v=>v[0]).join(' | '),r.url])])
  });
 }
})();
