// Same FIFO and random draws as the 03.1 transfer scene. One experimental cell only.
import {en} from './en.mjs'
const fields={seed:[1,999999],minutes:[1,480],rate:[1,1200],fault:[0,100],help:[0,100],delay:[1,600],reject:[0,100],cost:[0,5000]}
function simulate(p){
 const scene={flow:["infeed","transfer","outfeed"]};
 if(!Array.isArray(p.cycles)||p.cycles.length!==scene.flow.length)throw Error(en.incomplete);
 for(const [key,[l,h]] of Object.entries(fields))if(!(key==='cost'&&p.cost===null)&&(!Number.isInteger(p[key])||p[key]<l||p[key]>h))throw Error(en.range+' ('+key+')');
 for(const t of p.cycles)if(!Number.isInteger(t)||t<1||t>600)throw Error(en.cycleRange);
 let seed=p.seed;
 const hit=percent=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296*100<percent;
 const H=p.minutes*60,stations=scene.flow.map(name=>({name,free:0,work:0,stop:0,support:0,waiting:0,active:0,events:[]}));
 let good=0,scrap=0,lead=0,entered=0,failures=0,assists=0;
 // FIFO single server per stage. Consume random draws even for unfinished jobs.
 for(let i=0;i<Math.ceil(H*p.rate/3600);i++){
  const arrival=i*3600/p.rate;let ready=arrival;entered++;
  for(const s of stations){
   const start=Math.max(s.free,ready),work=p.cycles[stations.indexOf(s)],fail=hit(p.fault),help=hit(p.help);
   const fix=start+(fail?p.delay:0),run=fix+(help?30:0),end=run+work;
   if(ready<=H&&start>=H)s.waiting++;
   if(start<H){
    s.stop+=Math.min(H,fix)-start;
    s.support+=Math.max(0,Math.min(H,run)-fix);
    s.work+=Math.max(0,Math.min(H,end)-run);
    if(fail)failures++;if(help&&fix<H)assists++;
    if(end>H)s.active++;
    s.events.push({unit:i+1,start,fix,run,end});
   }
   ready=s.free=end
  }
  const bad=hit(p.reject);
  if(ready<=H){if(bad)scrap++;else{good++;lead+=ready-arrival}}
 }
 let wip=entered-good-scrap;
 // Include a job handed over exactly at the horizon in the next queue.
 const missing=wip-stations.reduce((n,s)=>n+s.active+s.waiting,0);
 if(missing)throw Error(en.balance);
 for(const s of stations){s.util=s.work/H;if(s.work+s.stop+s.support>H+1e-6)throw Error(en.timeError)}
 return {entered,good,scrap,wip,lead:good?lead/good:null,failures,assists,expense:p.cost===null?null:p.cost*H/3600,stations}
}

export function trial(index,offset=0){
 if(!Number.isInteger(index)||index<0||index>3||!Number.isFinite(offset)||Math.abs(offset)>1)throw Error(en.rangeInput)

 const a=-2.6,b=2.6+offset
 const A=[a,0,1],B=[b,0,1],home=[a,0,1.55],end=[b,0,1.55]
 const barrier={center:[0,[1.35,1.35,0,0][index],.95],size:[.5,[.5,.5,.6,2.6][index],1.9]}
 const spec={version:'WH-box-transfer-03.1',scenario:en.cases[index],index,offset,axes:en.axes,A,B,home,box:[.48,.36,.30],table:[.94,.84,.85],barrier,reach:[[-2.95,2.95],[-1,1],[1,1.55]],margin:.05,railHeight:2.45,peak:[1.2,.8,.6],gripSeconds:.6,assumption:en.assumption,physics:false}
 const result={spec,candidates:[],selected:null,events:[],completed:0,wait:null,assistance:null,cycle:null,physicalContacts:null}
 if(!index)return {...result,status:en.baseline,cycle:18,events:[{t:0,event:en.manualStart},{t:18,event:en.manualEnd}],completed:null}
 for(const side of [0,.85,-.85]){
  let p=home,t=0,segments=[],fail=null
  function step(q,label,loaded=false,dwell=0){
   if(fail)return
   const d=q.map((v,i)=>Math.abs(v-p[i]))
   if(d.filter(v=>v>0).length>1)throw Error(en.axis)
   const dt=dwell||Math.max(...d.map((v,i)=>1.5*v/spec.peak[i]))
   if(!dt)return
   const bad=q.some((v,i)=>v<spec.reach[i][0]||v>spec.reach[i][1])
   // Closed swept AABB for an axis-aligned, monotone, constant-orientation segment.
   const lo=[Math.min(p[0],q[0])-.24,Math.min(p[1],q[1])-.18,Math.min(p[2],q[2])+(loaded?-.15:.15)]
   const hi=[Math.max(p[0],q[0])+.24,Math.max(p[1],q[1])+.18,spec.railHeight]
   const hit=lo.every((v,i)=>v<=barrier.center[i]+barrier.size[i]/2+spec.margin&&hi[i]>=barrier.center[i]-barrier.size[i]/2-spec.margin)
   if(bad||hit){fail={label,reason:bad?en.reach:en.obstacle,p,q,lo,hi};return}
   segments.push({p,q,t,dt,label,loaded});t+=dt;p=q
  }
  step(A,en.approach);step(A,en.grip,false,.6);step(home,en.lift,true)
  step([a,side,1.55],en.clear,true);step([b,side,1.55],en.carry,true);step(end,en.align,true)
  step(B,en.place,true);step(B,en.release,true,.6);step(end,en.withdraw)
  step([b,side,1.55],en.exit);step([a,side,1.55],en.back);step(home,en.centre)
  result.candidates.push({side,fail,segments,cycle:fail?null:t})
 }
 result.selected=result.candidates.filter(c=>!c.fail).sort((a,b)=>a.cycle-b.cycle)[0]||null
 if(!result.selected)return {...result,status:en.rejected,events:[{t:0,event:en.noRoute}]}
 const c=result.selected
 return {...result,status:en.ok,completed:1,wait:0,assistance:0,cycle:c.cycle,events:[...c.segments.map(s=>({t:s.t,event:s.label})),{t:c.cycle,event:en.done}]}
}
export function pose(r,t){
 const {A,B,home}=r.spec
 if(!r.selected)return {tool:home,box:A,label:r.status}
 const s=r.selected.segments.find(v=>t<v.t+v.dt)
 if(!s)return {tool:home,box:B,label:en.complete}
 const f=Math.max(0,(t-s.t)/s.dt),u=f*f*(3-2*f),tool=s.p.map((v,i)=>v+u*(s.q[i]-v))
 return {tool,box:s.loaded?tool:[en.approach,en.grip].includes(s.label)?A:B,label:s.label}
}

export function compareMotion(offset){
 return en.cases.map((_,i)=>{
  const r=trial(i,offset)
  r.flow=null
  if(!r.cycle)return r
  const params={seed:83,minutes:60,rate:240,fault:2,help:3,delay:60,reject:2,cost:null,cycles:[6,Math.ceil(r.cycle),8]}
  const {stations,...metrics}=simulate(params)
  r.flow={params,metrics,rule:en.rule,stations:stations.map(s=>({util:s.util,waiting:s.waiting,active:s.active}))}
  return r
 })
}
