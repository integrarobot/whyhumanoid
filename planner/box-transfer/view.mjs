import {en,compareOutput,outputText} from './en.mjs'
import {compareMotion,pose} from './engine.mjs'
import * as T from '../../simulators/assets/vendor/three/three.module.min.js'
const $=id=>document.getElementById(id),canvas=document.querySelector('canvas'),buttons=[...document.querySelectorAll('#cases button')]
let renderer,cam=new T.OrthographicCamera(),scene=new T.Scene(),base=new T.Group(),moving=new T.Group(),angle=.27,elev=.84
scene.background=new T.Color(0x20262e)
const sun=new T.DirectionalLight(0xfffbf2,2.2);sun.position.set(-4,8,5)
scene.add(sun,new T.HemisphereLight(0xffffff,0xb2c5df,2),base,moving,new T.GridHelper(10,20,0x495863,0x343f49))
try{renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2))}catch{$('warning').textContent=en.fallback;canvas.hidden=true;$('rot').disabled=$('top').disabled=true}
const navy=0x627b92,blue=0x779bb4,white=0xf5f9ff,gold=0xf0a23b,teal=0xb9fa69
const cube=new T.BoxGeometry(),mats={}
function box(parent,[x,y,z],[w,d,h],color){
 const mat=mats[color]??=new T.MeshStandardMaterial({color,roughness:.65})
 const m=new T.Mesh(cube,mat);m.position.set(x,z,y);m.scale.set(w,h,d);parent.add(m);return m
}
function label(str,x,z){
 const c=document.createElement('canvas');c.width=128;c.height=64
 const g=c.getContext('2d');g.fillStyle='#0c3049';g.fillRect(0,0,128,64);g.fillStyle='white';g.font='bold 46px system-ui';g.textAlign='center';g.fillText(str,64,49)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 const a=new T.Sprite(new T.SpriteMaterial({map,depthTest:false}));a.renderOrder=5;a.scale.set(.52,.26,1);a.position.set(x,z,.68);base.add(a)
}
function build(){
 for(const m of base.children)if(m.isSprite){m.material.map.dispose();m.material.dispose()}
 base.clear()
 const {A,B,barrier}=r.spec
 for(const [i,p] of [A,B].entries()){
  for(const u of [-.38,.38])for(const v of [-.32,.32])box(base,[p[0]+u,v,.38],[.09,.09,.76],navy)
  box(base,[p[0],0,.79],[.94,.84,.12],blue)
  for(let n=-4;n<=4;n++)box(base,[p[0]+n*.10,0,.835],[.079,.76,.03],white)
  label(i?'B':'A',p[0],.54)
 }
 box(base,barrier.center,barrier.size,0xdf5441)
 for(let j=0;j<4;j++)box(base,[0,barrier.center[1],.3+j*.42],[.51,barrier.size[1]+.01,.06],0xffc797)
 if(!idx){
  box(base,[-1.7,0,.74],[.8,.66,.1],navy)
  for(const u of [-.26,.26])for(const v of [-.24,.24])box(base,[-1.7+u,v,.345],[.07,.07,.69],blue)
  return
 }
 for(const y of [-1.66,1.66]){
  for(const x of [-3.38,3.38]){
   box(base,[x,y,1.24],[.13,.13,2.48],navy)
   box(base,[x,y,.06],[.32,.32,.12],blue)
  }
  box(base,[0,y,2.54],[6.96,.14,.18],navy)
  box(base,[0,y,2.65],[6.96,.08,.04],white)
 }
 if(r.selected)for(const s of r.selected.segments.filter(s=>s.loaded)){
  const m=s.p.map((x,i)=>(x+s.q[i])/2)
  box(base,m,s.p.map((x,i)=>Math.abs(s.q[i]-x)+.032),teal)
 }
}
function paint(){
 const {tool:[x,y,z],box:b,label}=pose(r,time)
 moving.clear()
 if(idx){
  box(moving,[x,0,2.77],[.24,3.54,.22],blue)
  box(moving,[x,y,2.77],[.39,.34,.38],gold)
  box(moving,[x,y,(z+.22+2.7)/2],[.1,.1,2.7-z-.22],navy)
  box(moving,[x,y,z+.185],[.32,.23,.07],blue)
 }
 box(moving,b,r.spec.box,gold);box(moving,[b[0],b[1],b[2]+.001],[.08,.362,.302],0xffe7aa)
 if(renderer){
  const w=canvas.clientWidth,h=canvas.clientHeight,ratio=w/h
  const width=Math.max(8*Math.abs(Math.cos(angle))+4*Math.abs(Math.sin(angle)),ratio*(3.1*Math.cos(elev)+(7.2*Math.abs(Math.sin(angle))+3.6*Math.abs(Math.cos(angle)))*Math.sin(elev)+.5))
  Object.assign(cam,{left:-width/2,right:width/2,top:width/ratio/2,bottom:-width/ratio/2})
  cam.position.set(12*Math.sin(angle)*Math.cos(elev),1.34+12*Math.sin(elev),12*Math.cos(angle)*Math.cos(elev));cam.lookAt(0,1.34,0);cam.updateProjectionMatrix()
  renderer.setSize(w,h,false);renderer.render(scene,cam)
 }
 $('state').textContent=label
 $('clock').textContent=r.selected?fmt(time)+' / '+fmt(r.cycle)+en.sim:en.idle
 $('duration').textContent=r.selected?fmt(r.cycle/+$('speed').value)+en.duration:''
 $('seek').value=time/(r.cycle||1)
}
const fmt=v=>v.toFixed(2),routes=c=>c.candidates.filter(s=>!s.fail).length
let idx=1,time=0,r,all,playing=false,prev,raf
function stop(){playing=false;cancelAnimationFrame(raf);$('play').textContent=en.play}
function update(){
 stop();time=0;all=compareMotion(+$('offset').value);r=all[idx]
 buttons.forEach((b,i)=>b.setAttribute('aria-pressed',idx===i))
 $('verdict').textContent=r.selected?fmt(r.cycle)+en.cycle:idx?en.reject:en.cart
 $('msg').textContent=r.selected?(r.selected.side?en.detour:en.direct):idx?(r.candidates.every(c=>c.fail?.reason===en.reach)?en.outOfReach:en.stay):en.reference
 $('off').textContent=fmt(r.spec.offset)+' m'
 $('geometry').textContent=en.distance+fmt(r.spec.B[0]-r.spec.A[0])+en.size
 $('paths').innerHTML=r.candidates.map((c,i)=>'<p><b>'+[en.straight,en.front,en.rear][i]+'</b> · '+(c.fail?c.fail.reason:fmt(c.cycle)+' s')+'</p>').join('')||en.none
 $('events').innerHTML=r.events.map(e=>'<li>'+fmt(e.t)+' s · '+e.event+'</li>').join('')
 const manual=all[0].flow.metrics.good
 $('comparison').replaceChildren(...all.map((a,i)=>{
  const line=document.createElement('p')
  line.textContent=i?outputText(a.spec.scenario,a.flow?.metrics.good,compareOutput(manual,a.flow?.metrics.good)):
    a.spec.scenario+' · '+manual+' good boxes/h (assumed baseline)'
  return line
 }))
 document.querySelector('tbody').replaceChildren(...all.map((a,i)=>{
  const tr=document.createElement('tr'),m=a.flow?.metrics
  tr.classList.toggle('active',idx===i)
  const values=[a.spec.scenario,m?.good,i?routes(a)+'/3':'—',a.cycle?fmt(a.cycle)+' s':'—',
    !i?en.assumed:a.selected?en.one:en.rejected,a.flow?.params.cycles[1],m?.wip,m?.scrap,m?.failures,m?.assists]
  for(const value of values)tr.insertCell().textContent=value??'—'
  return tr
 }))
 for(const k of ['play','seek','speed'])$(k).disabled=!r.selected
 build();paint()
}
buttons.forEach((b,i)=>b.onclick=()=>{idx=i;update()})
$('offset').oninput=update
function tick(now){time=Math.min(r.cycle,time+Math.max(0,now-prev)/1000*+$('speed').value);prev=Math.max(now,prev);paint();if(time>=r.cycle)stop();else raf=requestAnimationFrame(tick)}
$('play').onclick=()=>{if(playing)return stop();if(time>=r.cycle)time=0;playing=true;$('play').textContent=en.pause;prev=performance.now();raf=requestAnimationFrame(tick)}
$('reset').onclick=()=>{stop();time=0;paint()}
$('speed').onchange=paint
$('seek').oninput=()=>{stop();time=r.cycle*+$('seek').value;paint()}
$('rot').onclick=()=>{angle+=.45;elev=.84;paint()}
$('top').onclick=()=>{angle=0;elev=1.5707;paint()}
canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){angle+=e.movementX*.01;elev=Math.max(.14,Math.min(1.55,elev+e.movementY*.01));paint()}}
$('save').onclick=()=>{
 const a=document.createElement('a');a.download='why-humanoid-box-transfer-03.1-'+idx+'.json'
 a.href=URL.createObjectURL(new Blob([JSON.stringify({current:idx,seconds:time,speed:+$('speed').value,frame:pose(r,time),scenarios:all,
  comparison:all.slice(1).map(a=>({scenario:a.spec.scenario,
   gap:compareOutput(all[0].flow.metrics.good,a.flow?.metrics.good)})),
  assumptions:{synthetic:true,manualCycleSeconds:all[0].cycle,manualReturnMeasured:false,assistanceSeconds:30,
   safetyValidated:false,measuredProductivity:false}},null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
update();window.onresize=paint
