import * as THREE from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/addons/GLTFLoader.js';
import { VERSION, MODEL, DEFAULTS, LIMITS, PHASES, DURATION, parameters, layout, pose, assess, exportPlan } from './workcell-core.mjs?v=2.0.0';

import { MOVABLE, JOINTS, ARM_NAMES } from './g1-kinematics.mjs?v=2.0.0';

const root=document.querySelector('[data-workcell]');
if(root) start().catch(error=>{
  const status=root.querySelector('[data-wc-status]'), loading=root.querySelector('[data-wc-loading]');
  status.textContent='Interactive scene unavailable';loading.hidden=false;
  loading.querySelector('p').textContent='The 3D view could not load. The rendered preview and Blender downloads are available below.';
  console.error('Workcell viewer:',error);
});
async function start() {
  const $=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)];
  const canvas=$('[data-wc-canvas]'), stage=canvas.parentElement;
  let settings={...DEFAULTS}, time=0, playing=false, speed=1, model=null, report=assess(settings), lastPhase=-1, disposed=false;
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setClearColor(0x111316);
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x111316);
  const camera=new THREE.PerspectiveCamera(36,1,.015,300);camera.up.set(0,0,1);
  const hemisphere=new THREE.HemisphereLight(0xfff4e3,0x596275,2.0);hemisphere.position.set(0,0,1);scene.add(hemisphere);
  const key=new THREE.DirectionalLight(0xfff4e8,3.0);key.position.set(-2,3,5);key.castShadow=true;
  key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-2,right:2,top:2,bottom:-2,near:.1,far:12});key.shadow.bias=-.00015;scene.add(key);
  const fill=new THREE.DirectionalLight(0xe4edff,1.3);fill.position.set(3,-2,3);scene.add(fill);
  const target=new THREE.Vector3(0,.27,.78);
  let azimuth=.58,elevation=.37,distance=3.55;
  function cameraUpdate(){camera.position.set(target.x+distance*Math.cos(elevation)*Math.sin(azimuth),target.y+distance*Math.cos(elevation)*Math.cos(azimuth),target.z+distance*Math.sin(elevation));camera.lookAt(target);}
  cameraUpdate();
  const resize=new ResizeObserver(()=>{const w=stage.clientWidth,h=stage.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();});resize.observe(stage);
  const gltf=await new GLTFLoader().loadAsync(new URL('./humanoid-workcell.glb?v=2.0.0',import.meta.url).href);
  model=gltf.scene;model.name='Blender workcell';scene.add(model);
  const adjustedMaterials=new Set();
  model.traverse(o=>{if(o.isMesh){o.castShadow=!o.name.startsWith('fixture_grid');o.receiveShadow=true;for(const m of Array.isArray(o.material)?o.material:[o.material])if(!adjustedMaterials.has(m)){adjustedMaterials.add(m);if(typeof m.metalness==='number')m.metalness*=.35;}}});
  const node=name=>{const n=model.getObjectByName(name);if(!n)throw new Error(`Missing Blender node: ${name}`);return n;};
  const parts={input:node('input_tray'),output:node('output_tray'),nest:node('nest'),rack:node('tool_rack')};
  for(const [name,n] of Object.entries(parts)) n.userData.fixture=name;
  const jointNodes=Object.fromEntries(MOVABLE.map(j=>[j.name,node('g1__'+j.child)]));
  $('[data-wc-joint-rows]').innerHTML=[...ARM_NAMES.R,...ARM_NAMES.L].map(name=>{const j=JOINTS[name],deg=v=>(v*180/Math.PI).toFixed(1);return `<tr><th scope="row">${name.replace('_joint','').replaceAll('_',' ')}</th><td data-wc-joint="${name}">—</td><td>${deg(j.limit.lower)}° … ${deg(j.limit.upper)}°</td></tr>`;}).join('');
  const pieces=Array.from({length:5},(_,i)=>node(`connector_${i}`));
  const fills=Array.from({length:5},(_,i)=>node(`epoxy_${i}`));const tool=node('syringe'),body=node('humanoid_body'),table=node('table');
  const paths=new THREE.Group();paths.visible=false;scene.add(paths);
  const failures=new THREE.Group();scene.add(failures);
  function clear(group){while(group.children.length){const child=group.children[0];child.removeFromParent();child.geometry?.dispose();if(Array.isArray(child.material))child.material.forEach(m=>m.dispose());else child.material?.dispose();}}
  function rebuildPaths(){
    clear(paths);const positions={R:[],L:[]};
    for(let i=0;i<=DURATION*8;i++){const f=pose(i/8,settings);for(const s of ['R','L'])positions[s].push(new THREE.Vector3(...f[s].target));}
    for(const s of ['R','L']){const g=new THREE.BufferGeometry().setFromPoints(positions[s]);const m=new THREE.LineBasicMaterial({color:s==='R'?0xf0a23b:0xeae6dd,transparent:true,opacity:.35,depthWrite:false});const line=new THREE.Line(g,m);paths.add(line);}
  }
  function draw(){
    const f=pose(time,settings);
    for(const j of MOVABLE){const n=jointNodes[j.name],q=f.joints[j.name];if(j.type==='prismatic')n.position.set(...j.axis.map(v=>v*q));else n.quaternion.setFromAxisAngle(new THREE.Vector3(...j.axis),q);}
    for(const name of [...ARM_NAMES.R,...ARM_NAMES.L]){const value=f.joints[name],j=JOINTS[name],el=$(`[data-wc-joint="${name}"]`);el.textContent=`${(value*180/Math.PI).toFixed(1)}°`;el.classList.toggle('wc-near-limit',Math.min(value-j.limit.lower,j.limit.upper-value)<Math.PI/36);}
    f.connectors.forEach((v,i)=>{pieces[i].position.fromArray(v.point);pieces[i].quaternion.fromArray(v.quaternion);fills[i].scale.y=Math.max(.001,v.filled);});tool.position.fromArray(f.needle);tool.quaternion.fromArray(f.toolQuaternion);
    $('[data-wc-current-axis]').textContent=`${(Math.max(f.R.orientationError,f.L.orientationError)*180/Math.PI).toFixed(2)}°`;
    clear(failures);
    for(const s of ['R','L'])if(f[s].error>.002||f[s].orientationError>Math.PI/180){const a=f[s];const g=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a.wrist),new THREE.Vector3(...a.target)]);const line=new THREE.Line(g,new THREE.LineDashedMaterial({color:0xffba5e,dashSize:.015,gapSize:.009}));line.computeLineDistances();failures.add(line);const mark=new THREE.Mesh(new THREE.OctahedronGeometry(.012),new THREE.MeshBasicMaterial({color:0xffba5e,wireframe:true}));mark.position.fromArray(a.target);failures.add(mark);}
    if(f.phase!==lastPhase){lastPhase=f.phase;$$('[data-wc-phase]').forEach((b,i)=>{if(i===f.phase)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});$('[data-wc-description]').textContent=PHASES[f.phase].detail;}
    $('[data-wc-time]').textContent=`${time.toFixed(1)} / 46.0 s`;$('[data-wc-time-slider]').value=time;
    canvas.setAttribute('aria-label',`Unitree G1 workcell. Step ${f.phase+1}: ${PHASES[f.phase].name}. ${report.withinSampledReach?'Within sampled TCP and axis tolerances.':'Some tool targets were not reached.'}`);
  }
  function updateReport(){
    report=assess(settings);$('[data-wc-reach]').textContent=report.withinSampledReach?'Targets reached in samples':'Targets not reached';
    $('[data-wc-error]').textContent=`${(report.maxError*1000).toFixed(0)} mm`;
    $('[data-wc-axis-error]').textContent=`${(report.maxOrientationError*180/Math.PI).toFixed(2)}°`;
    $('[data-wc-limits]').textContent=report.jointLimitsRespected?'All 33 within OEM limits':'Joint limit violation';
    $('[data-wc-velocity]').textContent=report.velocityLimitsRespected?'Within sampled OEM speed limits':'Speed limit exceeded';
    $('[data-wc-footprint]').textContent=report.layoutIssues.length?'Layout needs review':'No rectangle overlap or overhang';
    $('[data-wc-warnings]').textContent=[...report.layoutIssues,...(!report.withinSampledReach?['Some prescribed targets were not reached within 2 mm / 1°. Failed transfers remain at their source. A failed search does not prove that no solution exists.']:[])].join('\n');
    $('[data-wc-status]').textContent=report.withinSampledReach?(report.layoutIssues.length?'Check fixture layout':'Within sampled G1 motion limits'):'Tool targets exceed sampled G1 reach';
  }
  function syncInputs(){
    $$('[data-wc-setting]').forEach(el=>{const k=el.dataset.wcSetting;el.value=settings[k];$(`[data-wc-label="${k}"]`).textContent=k==='gripWidth'?`${Math.round(settings[k]*1000)} mm`:`${settings[k].toFixed(2)} m`;});
    const part=$('[data-wc-part]').value;
    for(const axis of ['x','y']){const k=part+axis.toUpperCase(),el=$(`[data-wc-${axis}]`);[el.min,el.max]=LIMITS[k];el.value=settings[k];$(`[data-wc-${axis}-label]`).textContent=`${settings[k].toFixed(2)} m`;}
  }
  function updateLayout(){
    $('[data-wc-file-status]').textContent='';
    body.position.y=settings.robotY;table.position.z=settings.tableHeight;
    table.traverse(o=>{if(o.name.startsWith('table_leg')){o.position.z=-settings.tableHeight/2;o.scale.z=(settings.tableHeight-.1)/(DEFAULTS.tableHeight-.1);}if(o.name.startsWith('levelling_foot'))o.position.z=-settings.tableHeight+.025;});
    for(const [k,n] of Object.entries(parts))n.position.set(settings[`${k}X`],settings[`${k}Y`],settings.tableHeight);
    syncInputs();updateReport();rebuildPaths();draw();
  }
  function pause(){playing=false;$('[data-wc-play]').textContent='Play sequence';}
  function change(key,value){pause();settings=parameters({...settings,[key]:value});updateLayout();}
  $('[data-wc-part]').addEventListener('change',syncInputs);
  for(const axis of ['x','y'])$(`[data-wc-${axis}]`).addEventListener('input',e=>change($('[data-wc-part]').value+axis.toUpperCase(),Number(e.target.value)));
  $$('[data-wc-setting]').forEach(el=>el.addEventListener('input',e=>change(el.dataset.wcSetting,Number(e.target.value))));
  $$('[data-wc-preset]').forEach(el=>el.addEventListener('click',()=>{pause();settings={...DEFAULTS,...(el.dataset.wcPreset==='reach'?{nestY:.73,robotY:-.16}:{})};time=el.dataset.wcPreset==='reach'?7.5:0;updateLayout();}));
  $('[data-wc-play]').addEventListener('click',()=>{if(playing)pause();else{if(time>=DURATION)time=0;playing=true;$('[data-wc-play]').textContent='Pause';}});
  $('[data-wc-next]').addEventListener('click',()=>{pause();const p=PHASES.find(p=>p.start>time+.05);time=p?p.start:0;draw();});
  $('[data-wc-reset]').addEventListener('click',()=>{pause();time=0;draw();});
  $$('[data-wc-phase]').forEach(b=>b.addEventListener('click',()=>{pause();time=PHASES[Number(b.dataset.wcPhase)].start;draw();}));
  $('[data-wc-time-slider]').addEventListener('input',e=>{pause();time=Number(e.target.value);draw();});
  $('[data-wc-speed]').addEventListener('change',e=>speed=Number(e.target.value));
  $('[data-wc-paths]').addEventListener('change',e=>paths.visible=e.target.checked);
  $$('[data-wc-view]').forEach(b=>b.addEventListener('click',()=>{
    $$('[data-wc-view]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    const view=b.dataset.wcView;
    if(view==='detail'){target.set(0,.26,settings.tableHeight+.12);azimuth=.35;elevation=.66;distance=1.12;}
    else if(view==='top'){target.set(0,.40,.65);azimuth=Math.PI;elevation=1.55;distance=2.05;}
    else{target.set(0,.27,.78);azimuth=.58;elevation=.37;distance=3.55;}
    cameraUpdate();
  }));
  let drag=null;
  const raycaster=new THREE.Raycaster();
  canvas.addEventListener('pointerdown',e=>{drag={id:e.pointerId,x:e.clientX,y:e.clientY,originX:e.clientX,originY:e.clientY};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;azimuth-=(e.clientX-drag.x)*.006;elevation=Math.max(.08,Math.min(1.55,elevation+(e.clientY-drag.y)*.006));drag.x=e.clientX;drag.y=e.clientY;cameraUpdate();});
  canvas.addEventListener('pointerup',e=>{if(!drag)return;if(Math.hypot(e.clientX-drag.originX,e.clientY-drag.originY)<6){const r=canvas.getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);const hit=raycaster.intersectObjects(Object.values(parts),true)[0];let o=hit?.object;while(o&&!o.userData.fixture)o=o.parent;if(o){$('[data-wc-part]').value=o.userData.fixture;syncInputs();}}drag=null;});
  canvas.addEventListener('pointercancel',()=>drag=null);
  canvas.addEventListener('wheel',e=>{e.preventDefault();distance=Math.max(.55,Math.min(7,distance*Math.exp(e.deltaY*.001)));cameraUpdate();},{passive:false});
  $('[data-wc-export]').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(exportPlan(settings),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='whyhumanoid-workcell-plan.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);$('[data-wc-file-status]').textContent='Exported the G1 model revision, joint limits, current layout and sampled joint motion.';});
  $('[data-wc-import]').addEventListener('change',async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>15_000_000)throw new Error('The plan is too large (maximum 15 MB).');const imported=JSON.parse(await file.text());if(imported.schema!=='whyhumanoid.workcell-plan'||imported.version!==VERSION||imported.robot?.id!==MODEL.id||imported.robot?.urdfSha256!==MODEL.urdfSha256)throw new Error('Choose a supported Why Humanoid? workcell plan.');const next=parameters(imported.settings);pause();settings=next;time=0;updateLayout();$('[data-wc-file-status]').textContent='Imported the layout. Motion and geometry checks have been recalculated.';}catch(error){$('[data-wc-file-status]').textContent=error.message;}finally{e.target.value='';}});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();disposed=true;$('[data-wc-status]').textContent='3D view interrupted. Reload to restore.';$('[data-wc-loading]').hidden=false;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('pagehide',()=>{disposed=true;resize.disconnect();renderer.dispose();},{once:true});
  $$('[data-wc-play],[data-wc-next],[data-wc-reset],[data-wc-export],[data-wc-import]').forEach(el=>el.disabled=false);$('[data-wc-loading]').hidden=true;updateLayout();
  let previous=performance.now();
  function frame(now){if(disposed)return;const dt=Math.min(.1,(now-previous)/1000);previous=now;if(playing&&!document.hidden){time=Math.min(DURATION,time+dt*speed);if(time===DURATION)pause();draw();}renderer.render(scene,camera);requestAnimationFrame(frame);}
  requestAnimationFrame(frame);
}
