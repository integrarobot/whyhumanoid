import * as T from './vendor/three/three.module.min.js';
import {GLTFLoader} from './vendor/three/addons/GLTFLoader.js';
import {plan,example} from './transfer-plan.mjs';

export function mount(root,records){
  let config;
  try { config=plan(records); }
  catch(e){ root.textContent='Transfer v1 unavailable. Check Options → Assumptions. '+(e instanceof SyntaxError?'Invalid JSON.':e.message); return; }
  const {p,blocked,source}=config;
  root.innerHTML=`<h3>01 / Mobile transfer · conceptual 3D</h3>
  <p id="basis"></p><p>Illustrative cart from A to B. Manual handling only while stopped. Coupling and isolation require physical checks. Playback time is not throughput.</p>
  <div id="stage"></div><p id="step" role="status"></p>
  <button type="button">Play</button> <button type="button">Pause</button> <button type="button">Reset</button>
  <label>Orbit <input type="range" min="-160" max="160" value="20"></label>
  <p>Blue · input / Mint · output / Orange · obstacle / Yellow · manual station</p>
  <p id="check"></p><p id="model">Loading 1X EVE R3…</p>
  <details><summary>Configuration · metres and playback seconds</summary>
  <p>Current Planner revision, not a frozen PDF snapshot. Only use authorised dimensions. Under Options add one assumption titled Transfer v1, cite the source and permission, paste the edited JSON in Notes and reopen Diagnostic. X runs along the route, Z across the floor.</p>
  <code style="overflow-wrap:anywhere">${JSON.stringify(p)}</code>
  <p>Start with${p===example?' this example':' the site measurements'}. The 1 m square obstacle is centred at obstacleX, obstacleZ. Fixed assumed envelope extends 0.6 m either side, 0.6 behind and 1.4 ahead. No dynamic obstacles, articulated reach, traction, braking or safety distances modelled.</p></details>
  <p>Review separately with up to three integrators. For each, request measured clearance including turns, docking and load retention, verified stopping and restart with human access, and timed loaded trials including exceptions. Record owner, evidence and decision in Planner. Never share account access.</p>`;
  const q=s=>root.querySelector(s);
  q('#basis').textContent=source;
  q('#check').textContent=blocked?'Envelope intersects obstacle. Playback blocked.':'No overlap in this straight swept rectangle. Physical feasibility unknown.';
  const renderer=new T.WebGLRenderer({antialias:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.01,300);
  scene.background=new T.Color(0x122433);
  q('#stage').append(renderer.domElement);
  scene.add(new T.HemisphereLight(0xffffff,0x8899aa,2));
  const sun=new T.DirectionalLight(0xffffff,2);sun.position.set(4,9,5);scene.add(sun);
  function box(parent,x,y,z,w,h,d,color){
    const o=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}));
    o.position.set(x,y,z);parent.add(o);return o;
  }
  box(scene,p.length/2,-.06,p.width/2,p.length,.1,p.width,0x405667);
  box(scene,p.obstacleX,.65,p.obstacleZ,1,1.3,1,0xe97742);
  box(scene,(p.from+p.to)/2+.4,0,p.lane,p.to-p.from+2,.01,1.2,blocked?0xa44141:0x607885);
  for(const x of [p.from,p.to])box(scene,x+.95,.02,p.lane,.85,.02,1,x===p.from?0x519ff1:0x35cdad);
  const rig=new T.Group();scene.add(rig);
  const proxy=box(rig,0,.78,0,.55,1.56,.55,0xcfdce3);
  box(rig,.95,.25,0,.8,.15,.72,0x162330);
  for(const x of [.68,1.22])for(const z of [-.27,.27]){
    const wheel=new T.Mesh(new T.CylinderGeometry(.12,.12,.09,20),new T.MeshStandardMaterial({color:0x142635}));
    wheel.rotation.x=Math.PI/2;wheel.position.set(x,.14,z);rig.add(wheel);
  }
  const load=box(scene,0,.51,p.lane,.57,.37,.56,0x65c7ff);
  const human=new T.Group();scene.add(human);
  box(human,0,.3,0,.37,.62,.23,0xffca46);
  for(const x of [-.11,.11])box(human,x,-.43,0,.14,.82,.17,0x22374c);
  const head=new T.Mesh(new T.SphereGeometry(.15,20,16),new T.MeshStandardMaterial({color:0xffca46}));
  head.position.y=.78;human.add(head);
  const side=p.lane>p.width/2?-1:1;
  let time=0,last=null,playing=false,dirty=true,closed=false;
  const [play,pause,reset]=root.querySelectorAll('button');
  play.disabled=blocked;
  play.onclick=()=>{if(time>=p.seconds+6)time=0;playing=true;last=null};
  pause.onclick=()=>{playing=false};
  reset.onclick=()=>{playing=false;time=0;dirty=true};
  q('input').oninput=()=>{dirty=true};
  const resize=new ResizeObserver(()=>{dirty=true});resize.observe(q('#stage'));
  function dispose(obj){
    obj.traverse(o=>{o.geometry?.dispose();for(const m of [o.material].flat())if(m){
      Object.values(m).forEach(t=>{if(t?.isTexture)t.dispose()});m.dispose();
    }});
  }
  q('#model').textContent='Generic envelope · visual model pending or unavailable';
  new GLTFLoader().load('/simulators/assets/models/eve_r3/eve_r3.glb',({scene:model})=>{
    if(closed){dispose(model);return}
    proxy.visible=false;model.rotation.y=Math.PI/2;rig.add(model);dirty=true;
    q('#model').innerHTML='1X EVE R3 · 1X / Halodi · CodePawl Open Robots · <a href="/simulators/assets/models/eve_r3/LICENSE.txt">Apache 2.0</a>. Visual reference only. Rigid pose, assumed transport fixture, no controller.';
  },undefined,()=>{});
  renderer.setAnimationLoop(now=>{
    if(!root.isConnected){closed=true;resize.disconnect();renderer.setAnimationLoop(null);dispose(scene);renderer.dispose();return}
    if(!playing&&!dirty)return;
    if(playing){time=Math.min(p.seconds+6,time+(now-(last??now))/1000);last=now;if(time>=p.seconds+6)playing=false}
    if(dirty){
      const width=Math.max(1,root.clientWidth),h=Math.min(460,width*.8);
      renderer.setSize(width,h);camera.aspect=width/h;camera.updateProjectionMatrix();
      const r=Math.hypot(p.length,p.width)*1.05,a=Number(q('input').value)*Math.PI/180;
      camera.position.set(p.length/2+r*Math.sin(a),r*.79,p.width/2+r*Math.cos(a));
      camera.lookAt(p.length/2,.35,p.width/2);dirty=false;
    }
    const clamp=x=>Math.min(1,Math.max(0,x)),u=clamp((time-3)/p.seconds);
    rig.position.set(p.from+(p.to-p.from)*u*u*(3-2*u),0,p.lane);
    const end=time-3-p.seconds;
    load.position.set(rig.position.x+.95,.51,p.lane+side*(1-clamp(time/2)+clamp((end-1)/2)));
    human.position.set(load.position.x,.85,p.lane+side*1.55);
    human.visible=time<2.5||end>.5;
    const step=blocked?'Blocked':time<3?'A · Manual loading and clearance':end<0?'Transfer · keep clear':end<3?'B · Stop and unload':'Complete · manual handoff';
    if(q('#step').textContent!==step)q('#step').textContent=step;
    renderer.render(scene,camera);
  });
}
