/* A source-backed site profile answers "what is on record?" at a date.
   The same facility can supply evidence for several platforms and steps. */
export const profileSteps=[
 ['Decision',['need','evaluation','bid','planned','authorised','funding-approved','no-award']],
 ['Order',['award','ordered']],
 ['Equipment registration',['equipment-registered']],
 ['On site',['delivered','installed','accepted']],
 ['Training',['training']],
 ['Clinical use',['first-use','use-reported','repeated-use','scaled']],
 ['Repeat use or expansion',['repeated-use','scaled']],
 ['Pending, paused or ended',['pending-use','suspended','withdrawn']]
];
export const categories=profileSteps.map(([label])=>label);
export const useFilter='da Vinci · Clinical use';
export function siteProfiles(claims){
 const groups=new Map();
 for(const x of claims){
  if(x.scope.level!=='site')continue;
  const {country,facility,product,version}=x.scope;
  const k=JSON.stringify([country,facility]);
  if(!groups.has(k))groups.set(k,{id:x.id,country,facility,claims:[],signals:new Set(),sources:new Set(),devices:new Set()});
  const g=groups.get(k);
  g.claims.push(x.id);
  for(const src of x.sourceIds)g.sources.add(src);
  g.devices.add([product,version].filter(Boolean).join(' · '));
  for(const [name,stages] of profileSteps){
    if(stages.includes(x.stage))g.signals.add(product+' · '+name);
  }
  if(x.kind==='training')g.signals.add(product+' · Training');
  if(x.metrics.some(m=>m.currency))g.signals.add(product+' · Cost or funding figure');
 }
 return Array.from(groups.values(),g=>({
   id:g.id,facility:g.facility,country:g.country,devices:[...g.devices],claims:g.claims,signals:[...g.signals],sources:[...g.sources]
 })).sort((a,b)=>a.country.localeCompare(b.country,'en')||a.facility.localeCompare(b.facility,'en'));
}
export const profilesHeader=['Site key','Market','Site name','Platforms as recorded','Types of evidence by platform','Observations','Source IDs'];
export const profilesRow=x=>[x.id,x.country,x.facility,...[x.devices,x.signals,x.claims,x.sources].map(a=>a.join(' | '))];
export const profilePath=g=>'hospitals#lookup=facilities&q=%23'+g.id;
