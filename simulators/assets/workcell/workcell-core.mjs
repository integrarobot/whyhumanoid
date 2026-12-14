/* Original Why Humanoid? layout study. Metres, Z up. No dynamics or contact solver. */
export const VERSION = '1.0.0';
export const DURATION = 46;
export const PHASES = [
  {name:'Load five connectors', start:0, end:15, detail:'The right gripper transfers five connectors from the input tray into the locating nest.'},
  {name:'Take the dispenser', start:15, end:18, detail:'The left gripper takes the syringe from its tool holder. The right arm stays clear.'},
  {name:'Pot the connectors', start:18, end:28, detail:'The left arm follows five prescribed dispensing targets. The amber fill is an illustration; material flow and wetting are not calculated.'},
  {name:'Return the dispenser', start:28, end:31, detail:'The left gripper parks the syringe before handling the finished connectors.'},
  {name:'Unload the nest', start:31, end:46, detail:'The left gripper transfers the five connectors into the output tray. No curing time is modelled.'},
];
export const DEFAULTS = Object.freeze({tableHeight:0.84, robotY:-0.02, inputX:-0.39, inputY:0.40, nestX:0, nestY:0.46, outputX:0.39, outputY:0.40, rackX:0.53, rackY:0.49, gripWidth:0.056});
export const LIMITS = Object.freeze({tableHeight:[0.72,1.04], robotY:[-0.42,0.06], inputX:[-0.62,-0.23], inputY:[0.28,0.88], nestX:[-0.16,0.16], nestY:[0.28,0.88], outputX:[0.23,0.62], outputY:[0.28,0.88], rackX:[0.30,0.63], rackY:[0.30,0.85], gripWidth:[0.046,0.09]});
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const mul=(a,s)=>a.map(v=>v*s);
export const norm=a=>Math.hypot(...a);
const unit=a=>mul(a,1/(norm(a)||1));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>add(a,mul(sub(b,a),t));
const smooth=t=>t*t*(3-2*t);
export function parameters(value={}) {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new Error('Settings must be an object.');
  const out={...DEFAULTS};
  for (const [k,v] of Object.entries(value)) {
    if (!LIMITS[k] || typeof v!=='number' || !Number.isFinite(v) || v<LIMITS[k][0] || v>LIMITS[k][1]) throw new Error(`Invalid setting: ${k}`);
    out[k]=v;
  }
  return out;
}
export function layout(p=DEFAULTS) {
  const z=p.tableHeight;
  return {
    input:Array.from({length:5},(_,i)=>[p.inputX+(i%2-.5)*.069,p.inputY+(Math.floor(i/2)-1)*.063,z+.052]),
    nest:Array.from({length:5},(_,i)=>[p.nestX+(i-2)*.063,p.nestY,z+.074]),
    output:Array.from({length:5},(_,i)=>[p.outputX+(i%2-.5)*.069,p.outputY+(Math.floor(i/2)-1)*.063,z+.052]),
    rack:[p.rackX,p.rackY,z+.082],
    shoulderR:[-.235,p.robotY,1.36], shoulderL:[.235,p.robotY,1.36],
    homeR:[-.30,p.robotY+.18,1.10], homeL:[.30,p.robotY+.18,1.10],
  };
}
export function solveArm(shoulder, target, side) {
  const upper=.35, lower=.34, delta=sub(target,shoulder), requested=norm(delta);
  const axis=requested>1e-10?unit(delta):[0,0,-1];
  const d=clamp(requested,Math.abs(upper-lower)+1e-5,upper+lower-1e-5);
  const pole=[side, -.4, -.05];
  let bend=sub(pole,mul(axis,dot(pole,axis)));
  if(norm(bend)<1e-8) bend=sub([0,0,1],mul(axis,axis[2]));
  bend=unit(bend);
  const a=(upper*upper-lower*lower+d*d)/(2*d), h=Math.sqrt(Math.max(0,upper*upper-a*a));
  const elbow=add(add(shoulder,mul(axis,a)),mul(bend,h));
  const wrist=add(shoulder,mul(axis,d));
  return {shoulder, elbow, wrist, target, error:norm(sub(wrist,target)), reach:requested, upper, lower};
}
function path(u,points) {
  if(u<=points[0][0]) return points[0][1];
  for(let i=1;i<points.length;i++) if(u<=points[i][0]) {
    const [a,A]=points[i-1],[b,B]=points[i]; return mix(A,B,smooth((u-a)/(b-a)));
  }
  return points.at(-1)[1];
}
const wrist=point=>add(point,[0,0,.12]);
const hover=point=>add(wrist(point),[0,0,.12]);
function transfer(u,from,to,home) {
  return path(u,[[0,home],[.14,hover(from)],[.25,wrist(from)],[.32,wrist(from)],[.44,hover(from)],[.63,hover(to)],[.75,wrist(to)],[.82,wrist(to)],[.91,hover(to)],[1,home]]);
}
export function pose(time, settings=DEFAULTS) {
  const p=settings,l=layout(p),t=clamp(time,0,DURATION);
  let r=l.homeR, a=l.homeL, closedR=false,closedL=false;
  const toolGrip=add(l.rack,[0,0,.19]), toolHover=add(toolGrip,[0,0,.12]);
  let held=null, toolHeld=false, needle=l.rack;
  const toolAvailable=solveArm(l.shoulderL,toolGrip,1).error<.002;
  const connectors=l.input.map(point=>({point:[...point],filled:0,held:false}));
  const canTransfer=(side,from,to)=>[wrist(from),hover(from),wrist(to),hover(to)].every(v=>solveArm(side<0?l.shoulderR:l.shoulderL,v,side).error<.002);
  for(let i=0;i<5;i++) {
    const load=(t-i*3)/3,unload=(t-31-i*3)/3;
    if(load>=.80 && canTransfer(-1,l.input[i],l.nest[i])) connectors[i].point=l.nest[i];
    if(unload>=.80 && canTransfer(-1,l.input[i],l.nest[i]) && canTransfer(1,l.nest[i],l.output[i])) connectors[i].point=l.output[i];
    if(toolAvailable && canTransfer(-1,l.input[i],l.nest[i]) && solveArm(l.shoulderL,add(l.nest[i],[0,-.009,.210]),1).error<.002) connectors[i].filled=clamp((t-(18+i*2+.54))/.82,0,1);
  }
  if(t<15) {
    const i=Math.min(4,Math.floor(t/3)),u=t/3-i;
    r=transfer(u,l.input[i],l.nest[i],l.homeR); closedR=u>=.30&&u<.80;
    if(closedR && canTransfer(-1,l.input[i],l.nest[i])) held={i,side:'R'};
  } else if(t<18) {
    const u=(t-15)/3;
    a=path(u,[[0,l.homeL],[.32,toolHover],[.55,toolGrip],[.7,toolGrip],[1,add(l.nest[0],[0,-.009,.330])]]);
    toolHeld=u>=.65;closedL=toolHeld;
  } else if(t<28) {
    const i=Math.min(4,Math.floor((t-18)/2)),u=(t-18)/2-i;
    const tip=add(l.nest[i],[0,-.009,.020]);
    const next=add(l.nest[Math.min(4,i+1)],[0,-.009,.330]);
    a=path(u,[[0,add(tip,[0,0,.31])],[.27,add(tip,[0,0,.19])],[.68,add(tip,[0,0,.19])],[.85,add(tip,[0,0,.31])],[1,next]]);
    toolHeld=true;closedL=true;
  } else if(t<31) {
    const u=(t-28)/3;
    a=path(u,[[0,add(l.nest[4],[0,-.009,.330])],[.28,toolHover],[.55,toolGrip],[.7,toolGrip],[1,l.homeL]]);
    toolHeld=u<.65;closedL=toolHeld;
  } else if(t<46) {
    const i=Math.min(4,Math.floor((t-31)/3)),u=(t-31)/3-i;
    a=transfer(u,l.nest[i],l.output[i],l.homeL);closedL=u>=.30&&u<.80;
    if(closedL && canTransfer(-1,l.input[i],l.nest[i]) && canTransfer(1,l.nest[i],l.output[i])) held={i,side:'L'};
  }
  const R=solveArm(l.shoulderR,r,-1),L=solveArm(l.shoulderL,a,1);
  if(held) {connectors[held.i].point=add((held.side==='R'?R:L).wrist,[0,0,-.12]);connectors[held.i].held=true;}
  toolHeld=toolHeld&&toolAvailable;
  if(!toolAvailable && t>=15 && t<31)closedL=false;
  if(toolHeld) needle=add(L.wrist,[0,0,-.19]);
  const phase=Math.min(4,PHASES.findIndex(v=>t<v.end)===-1?4:PHASES.findIndex(v=>t<v.end));
  return {t,phase,R,L,connectors,needle,toolHeld,closedR,closedL,settings:p};
}
export function assess(settings=DEFAULTS) {
  const p=parameters(settings), l=layout(p); let maxError=0,maxReach=0,unreachable=0;
  const targets=[];
  const take=(side,target,label)=>{
    const a=solveArm(side<0?l.shoulderR:l.shoulderL,target,side);
    targets.push({label,arm:side<0?'right':'left',target,error:a.error});
  };
  l.input.forEach((v,i)=>take(-1,wrist(v),`Input ${i+1}`));
  l.nest.forEach((v,i)=>{take(-1,wrist(v),`Load nest ${i+1}`);take(1,add(v,[0,-.009,.210]),`Dispense ${i+1}`);take(1,wrist(v),`Unload nest ${i+1}`);});
  l.output.forEach((v,i)=>take(1,wrist(v),`Output ${i+1}`)); take(1,add(l.rack,[0,0,.19]),'Dispenser holder');
  for(let i=0;i<=DURATION*12;i++) {
    const f=pose(i/12,p);
    for(const a of [f.R,f.L]) {maxError=Math.max(maxError,a.error); maxReach=Math.max(maxReach,a.reach);if(a.error>.002) unreachable++;}
  }
  const items=[['Input',p.inputX,p.inputY,.15,.23],['Nest',p.nestX,p.nestY,.36,.15],['Output',p.outputX,p.outputY,.15,.23],['Tool holder',p.rackX,p.rackY,.12,.12]];
  const issues=[];
  for(const [name,x,y,w,d] of items) if(x-w/2<-.75||x+w/2>.75||y-d/2<.15||y+d/2>.87) issues.push(`${name} extends beyond the tabletop.`);
  for(let i=0;i<items.length;i++) for(let j=i+1;j<items.length;j++) {const [A,x,y,w,d]=items[i],[B,X,Y,W,D]=items[j];if(Math.abs(x-X)<(w+W)/2&&Math.abs(y-Y)<(d+D)/2) issues.push(`${A} overlaps ${B} in plan view.`);}
  return {sampleRateHz:12,maxError,maxReach,unreachableSamples:unreachable,targets,layoutIssues:issues,withinSampledReach:maxError<=.002,scope:'Two-link arm distance test and axis-aligned fixture footprints only. No joint limits, whole-body collision, grasp, contact, balance, perception, curing or process-quality validation.'};
}
export function exportPlan(p=DEFAULTS) {
  return {schema:'whyhumanoid.workcell-plan',version:VERSION,createdAt:new Date().toISOString(),units:'metres',upAxis:'Z',robot:'Original generic humanoid. No manufacturer or real-robot compatibility claimed.',timeBasis:'46 seconds of illustrative choreography, not a measured or estimated industrial cycle time.',settings:parameters(p),phases:PHASES,assessment:assess(p),samples:Array.from({length:DURATION*12+1},(_,i)=>pose(i/12,p))};
}
