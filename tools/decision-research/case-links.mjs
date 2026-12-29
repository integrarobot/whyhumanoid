/* A possible link is evidence to investigate, never a synthetic order-to-use record. */
import {section,root,h,detail,fine,callouts,table,note,jump} from './kit.mjs';
export const milestones={
 award:['award','ordered'],arrival:['delivered','installed','accepted'],acceptance:['accepted'],training:['training'],use:['first-use','use-reported','repeated-use','scaled'],repeat:['repeated-use','scaled']
};
export function candidates(db){
 const grouped=new Map();
 for(const x of db.claims){
  const p=x.scope;
  if(p.level!=='site'||!p.facility||!p.country||!p.product||!p.manufacturer)continue;
  const key=JSON.stringify([p.country,p.facility,p.manufacturer,p.product]);
  if(!grouped.has(key))grouped.set(key,{country:p.country,facility:p.facility,manufacturer:p.manufacturer,product:p.product,claims:[],money:[],...Object.fromEntries(Object.keys(milestones).map(k=>[k,[]]))});
  const g=grouped.get(key);
  g.claims.push(x.id);
  if(x.metrics.some(m=>m.currency))g.money.push(x.id);
  for(const [k,steps] of Object.entries(milestones)){
   if(steps.includes(x.stage)||(k==='training'&&x.kind==='training'))g[k].push(x.id);
  }
 }
 return [...grouped.values()];
}
const links=[
 ['doncaster-order','doncaster-use','Doncaster','Order, receipt, installation and activity. Obtain the commissioning sign-off and connect it to the funded Xi.'],
 ['kaunas-order','kaunas-first','Kaunas','The contract deadline begins at the buyer’s request. Training and a September launch do not date that request.'],
 ['puyang-award','puyang-rectal','Puyang','Public launch followed by a mentored case. Obtain the actual signature and acceptance dates.'],
 ['val-sp-contract','val-sp-colorectal','Valdecilla','The older acceptance is for a second system in 2020. The SP order and clinician’s account concern another generation.'],
 ['banska-agree','banska-three','Banská Bystrica','The hospital describes a third system in use. Match the December equipment order separately from an earlier supply agreement.'],
 ['gd-lease','gd-first','Gdańsk','Link the first da Vinci activity to the initial lease. Check what became of both leased assets after the later order.'],
 ['pl-room','pl-wroclaw','Wrocław · university','Delivery depended on finishing the room. Final acceptance is the warranty trigger.'],
 ['cz-jih-order','cz-jih-use','Jihlava','The clinical announcement is undated. Match the tax basis and call-off before estimating a lead time.'],
 ['ld-agree','ld-adoption','Łódź','The survey starts in April. The agreement is dated May. Check prior access and how the first case was assigned.'],
 ['pl-szczecin-order','pl-szczecin','Szczecin','Check how the November delivery deadline relates to the following February start.'],
 ['pl-mil-wroclaw-order','pl-mil-wroclaw','Wrocław · military','Identify the unit under the five-week delivery term. Keep the university hospital separate.'],
 ['pl-krakow-order','pl-krakow','Kraków','Check acceptance and mentoring between the December deadline and the February programme start.'],
 ['pl-bydgoszcz-order','pl-bydgoszcz','Bydgoszcz','Look for the handover after the 28-day contract term and before the reported March start.'],
 ['pl-children-order','pl-children','Warsaw · children’s hospital','Compare the 140-day allowance with actual commissioning and paediatric training dates.'],
 ['pl-wejherowo-order','pl-wejherowo','Wejherowo','A November start is plausible within the calendar window. Confirm the first list and asset identity.'],
 ['pl-bialystok-order','pl-bialystok','Białystok','Check the interval from summer contracting to a December start before projecting an annual run rate.'],
 ['marseille-funds','marseille-first','Marseille · Ion','An operator describes funding and a January procedure. Both observations use the same source. Obtain the acquisition terms.']
];
export function traceReview(db){
 const groups=candidates(db).filter(x=>x.product==='da Vinci'||x.product==='Ion'),byId=new Map(db.claims.map(x=>[x.id,x]));
 const pairs=links.map(([buy,use,name,check])=>{
  const g=groups.find(g=>g.award.includes(buy)&&g.use.includes(use));
  if(!g)throw new Error('Review site, product and evidence type for '+buy);
  return {buy,use,name,check,g};
 });
 const set=new Set(pairs.map(r=>r.g));
 if(pairs.length!==set.size||groups.filter(g=>g.award.length&&g.use.length).some(g=>!set.has(g)))throw new Error('Review every new candidate exactly once');
 const header=['Market','Site','Manufacturer','Family','Money references','Award or order references','On-site references','Acceptance references','Training references','Use references','Repeat or expansion references','Selected transaction','Selected use','Question to resolve','All observation IDs'];
 const rows=groups.map(g=>{
   const p=pairs.find(x=>x.g===g),ids=a=>a.join(' | ');
   return [g.country,g.facility,g.manufacturer,g.product,...[g.money,g.award,g.arrival,g.acceptance,g.training,g.use,g.repeat].map(ids),p?.buy||'',p?.use||'',p?.check||'',ids(g.claims)];
 });
 const count=(product,...fields)=>groups.filter(g=>g.product===product&&fields.every(k=>g[k].length)).length;
 const summary=[['Named site has this family on record'],['Clinical use reported','use'],['Use and a money figure of any kind','use','money'],['Use and an award or order','use','award'],['Use, an award or order and an on-site record','use','award','arrival'],['Same three, plus a training reference','use','award','arrival','training']];
 const anchor=(id,text)=>`<a href="#record-${h(id)}">${h(text)}</a>`;
 const matrix=(from,to)=>table(['Hospital','Award or order','Clinical record','What still needs to match'],pairs.slice(from,to).map(p=>[p.name,anchor(p.buy,byId.get(p.buy).observedPeriod),anchor(p.use,byId.get(p.use).observedPeriod),h(p.check)]),'Selected records in the same hospital and platform family');
 const view=()=>section('traces','Can we follow a purchase into clinical use?','A director looking for a reference hospital needs to connect a payment, a working installation and a clinical service. A familiar hospital name is only the first test.',
 callouts([[count('da Vinci','use'),'da Vinci sites with use','At any date covered by this review'],[count('da Vinci','use','award'),'Also an award or order','Same facility, country, manufacturer and family'],[count('da Vinci','use','award','arrival'),'Also an on-site record','Delivery, installation or acceptance on file']])+
 table(['Records found together','da Vinci','Ion'],summary.map(([label,...keys])=>[label,...['da Vinci','Ion'].map(p=>count(p,...keys))]),'A check on the completeness of our evidence. Rows overlap and the study is not a representative sample.')+
 fine('These intersections describe the records we found. They cannot measure the likelihood, speed or success of adoption. A financial reference may be a budget, a donation, a charge or service cost. An order may cover a different model, an upgrade, a lease or supplies. Training can be a contract requirement. No matching serial number is inferred.')+
 note('The trap at Valdecilla',`A search for a hospital with acceptance, an order and clinical activity returns Valdecilla. Its ${anchor('valdecilla-receipt','formal receipt in 2020')} concerns a second system. Using that record for the ${anchor('val-sp-contract','2026 SP contract')} would produce an impossible timeline. The ${anchor('val-sp-colorectal','surgeon’s first ten cases')} support a different claim.`)+
 detail('01','Four da Vinci sites with an on-site record',matrix(0,4),true)+
 detail('02','Other agreements, including a start before the disclosed order',matrix(4,9))+
 detail('03','Seven Polish sites with a first-year survey and a contract',matrix(9,16))+
 detail('04','Bronchoscopy has a different evidence trail',matrix(16))+
 `<div class="ir-cross"><a href="${root}data/record-links.csv" download>Site and family cross-check ↓</a><a href="${root}data/hospital-records.csv" download>Source-linked records ↓</a>${jump('method','Apply the rule to another industry','#rules')}</div>`,'Reference hospitals  /  Evidence gaps');
 return {view,header,rows,pairs,count};
}
