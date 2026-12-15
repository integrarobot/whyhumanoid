import {attachFlatCamera} from './simulator-camera-2d.js?v=3.0.0';
(() => {
'use strict';
const presets = {baseline:[6,42], stack:[3,42], move:[6,18]};
const lab = document.querySelector('.simulator-palletizing-flow');
if (!lab) return;
const $ = id => lab.querySelector('#'+id);
const poseImages = ["/simulators/assets/palletizing-g1/ready.webp","/simulators/assets/palletizing-g1/reach.webp","/simulators/assets/palletizing-g1/lift.webp","/simulators/assets/palletizing-g1/transfer.webp","/simulators/assets/palletizing-g1/place.webp","/simulators/assets/palletizing-g1/return.webp"];
poseImages.slice(1).forEach(src=>{ const im=new Image(); im.src=src; });
const horizon = 120;
// One position, one AMR. A picked-up pallet is replaced immediately by an empty one.
function simulate(stackSec, moveSec) {
  let boxes=0, full=0, delivered=0, waiting=0, nextBox=stackSec, due=0, picked=0, arrive=0;
  const frames = [];
  for(let t=0;t<=horizon;t++) {
    if(arrive===t && arrive!==0){delivered++;arrive=0}
    if(due===t && due!==0)due=0;
    if(boxes<4 && nextBox===t){boxes++;if(boxes===4){full++;nextBox=Infinity}else{nextBox=t+stackSec}}
    if(boxes===4 && due===0){boxes=0;picked=t;due=t+moveSec;arrive=t+Math.ceil(.7*moveSec);nextBox=t+stackSec}
    const blocked=boxes===4;
    frames.push({t,boxes,full,delivered,waiting,blocked,phase:blocked?0:1-(nextBox-t)/stackSec,secondsPerBox:stackSec,transit:due!==0,loaded:arrive!==0,position:due?(arrive?(t-picked)/(arrive-picked):(due-t)/(moveSec-Math.ceil(.7*moveSec))):0});
    if(t<horizon&&blocked)waiting++;
  }
  return {frames, ...frames[horizon]};
}
const workspace = lab.querySelector('[data-palletizing-lab]');
const scene = lab.querySelector('svg.scene');
const time = document.createElement('span'); time.dataset.palletTime=''; workspace.append(time);
let frames, raf=0, start=0, at=0, playbackSpeed=1;
let motion = window.matchMedia('(prefers-reduced-motion: reduce)');
let base = simulate(...presets.baseline);
const settings = () => [Number($('stack').value),Number($('move').value)];
function draw(r,subsecond=0) {
  [...$('stacking-boxes').children].forEach((el,i) => el.setAttribute('visibility',i<r.boxes?'visible':'hidden'));
  $('amr-scene').setAttribute('transform','translate('+Math.round(143*r.position)+' 0)');
  $('amr-load').setAttribute('visibility',r.loaded?'visible':'hidden');
  const phase=r.blocked?0:Math.min(.999,r.phase+subsecond/r.secondsPerBox);
  const pose=phase<.12?0:phase<.28?1:phase<.47?2:phase<.69?3:phase<.89?4:5;
  const g1=$('g1-pose');
  if (g1.getAttribute('href')!==poseImages[pose]) g1.setAttribute('href',poseImages[pose]);
  const moving=$('transfer-box');
  const transfer=Math.max(0,Math.min(1,(phase-.23)/.64));
  const x=223+137*transfer;
  const y=129+33*transfer-40*Math.sin(Math.PI*transfer);
  moving.setAttribute('transform','translate('+x.toFixed(1)+' '+y.toFixed(1)+')');
  moving.setAttribute('visibility',!r.blocked&&phase>=.23?'visible':'hidden');
  const action = r.blocked?'Full pallet waiting for pickup':r.transit?(r.loaded?'AMR carrying a full pallet':'AMR returning after delivery'):'Loading position available';
  time.textContent=r.t+' / '+horizon+' s';
  $('scene-stage').textContent = r.t+' / '+horizon+' s · '+action+' · '+r.delivered+' at dispatch';
}
function display(prefix, r) {
  $(prefix+'-full').textContent=r.full;
  $(prefix+'-delivered').textContent=r.delivered;
  $(prefix+'-wait').textContent=r.waiting+' s';
}
function stop(){if(raf)cancelAnimationFrame(raf);raf=0;$('pause').disabled=true;$('replay').disabled=false}
function compare(){
  stop();
  const [a,b]=settings();
  $('stack-out').value=a+' s';$('move-out').value=b+' s';
  lab.querySelectorAll('[data-preset]').forEach(btn=>{
    const [x,y]=presets[btn.dataset.preset];
    btn.setAttribute('aria-pressed',String(x===a&&y===b));
  });
  const result=simulate(a,b);
  display('baseline',base);display('current',result);
  const delta=result.delivered-base.delivered;
  $('conclusion').textContent = delta>0 ? delta+' more '+(delta===1?'pallet reaches':'pallets reach')+' dispatch in this scenario.' : delta<0 ? (-delta)+' fewer '+(delta===-1?'pallet reaches':'pallets reach')+' dispatch in this scenario.' : (a===6&&b===42?'Try stacking faster, then change only the AMR cycle.':'The same number of pallets reaches dispatch. Compare the waiting time and full pallets too.');
  frames=result.frames;at=0;draw(frames[at]);$('replay').textContent=motion.matches?'Step 10 seconds':'Play sequence';
}
lab.querySelectorAll('[data-preset]').forEach(btn=>btn.addEventListener('click',()=>{
  [$('stack').value,$('move').value]=presets[btn.dataset.preset];compare();
}));
[$('stack'),$('move')].forEach(el=>el.addEventListener('input',compare));
$('compare').addEventListener('click',compare);
function play(){
  stop();
  if(at>=horizon)at=0;
  if(motion.matches){at=Math.min(horizon,at+10);draw(frames[at]);return}
  $('pause').disabled=false;$('replay').disabled=true;
  const from=at;start=performance.now();
  function tick(now){
    // The first frame can be stamped before the click, so elapsed time never goes below zero.
    const elapsed=Math.max(0,now-start)*playbackSpeed/95;
    at=Math.min(horizon,from+Math.floor(elapsed));
    draw(frames[at],at<horizon?elapsed%1:0);
    if(at<horizon)raf=requestAnimationFrame(tick);else stop();
  }
  raf=requestAnimationFrame(tick);
}
$('replay').addEventListener('click',play);
$('pause').addEventListener('click',stop);
motion.addEventListener('change',()=>{stop();$('replay').textContent=motion.matches?'Step 10 seconds':'Play sequence'});
lab.querySelectorAll('.presets,#controls,.actions').forEach(el=>el.removeAttribute('hidden'));
compare();
const camera=attachFlatCamera(scene,()=>{
  const {scale,x,y}=camera.getState();
  const width=740/scale,height=270/scale;
  scene.setAttribute('viewBox',`${(740-width)/2-x*740/Math.max(1,scene.clientWidth)/scale} ${(270-height)/2-y*270/Math.max(1,scene.clientHeight)/scale} ${width} ${height}`);
});
workspace.simulatorController=scene.simulatorController={
  get ready(){return Boolean(frames);},get running(){return Boolean(raf);},
  play,pause:stop,reset:compare,
  step(){stop();at=at>=horizon?0:at+1;draw(frames[at]);},
  setSpeed(rate){const active=Boolean(raf);stop();playbackSpeed=Math.max(.25,Math.min(2,Number(rate)||1));if(active)play();},
  getRecord(){return {schema:'whyhumanoid-palletizing-flow-v1',scope:'Illustrative 2D process model. Invented timings; no robot dynamics, performance, safety or ROI validation.',settings:{secondsPerBox:settings()[0],amrCycleSeconds:settings()[1],horizonSeconds:horizon,boxesPerPallet:4},presentation:{modelSecondsPerWallSecond:1000/95,relativeRate:playbackSpeed},baseline:base,scenario:{frames,...frames[horizon]},atSeconds:at};}
};
})();
