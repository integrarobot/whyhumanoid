import { workbenchProfiles as profiles } from './simulator-workbench-profiles.js?v=3.1.0';

const seen = new WeakSet();
const button = (text, name, title = text) => { const b=document.createElement('button'); b.type='button'; b.textContent=text; b.dataset.swbAction=name; b.title=title; return b; };
const fire = (node,event='input') => node?.dispatchEvent(new Event(event,{bubbles:true}));

function enhance(root, profile) {
  if (seen.has(root)) return;
  const q=s=>s?root.querySelector(s):null;
  const view=q(profile.view); if(!view) return;
  seen.add(root);
  const native=Object.fromEntries(['play','pause','step','reset','speed','export','timeline','time','status'].map(k=>[k,q(profile[k])]));
  const groups=profile.panels.map(([id,label,selectors])=>({id,label,nodes:[...root.querySelectorAll(selectors.join(','))]}));
  const children=[...root.childNodes], shell=document.createElement('section');
  shell.dataset.simWorkbench=profile.id; shell.setAttribute('role','region'); shell.setAttribute('aria-label',profile.title+' experiment');
  shell.innerHTML=`<header class="swb-heading"><div><strong>${profile.title}</strong> <span class="swb-mode">${profile.mode}</span></div><div class="swb-camera" role="group" aria-label="Camera controls"></div></header><div class="swb-body"><div class="swb-scene"></div><aside class="swb-sidebar"><div class="swb-tabs" role="tablist" aria-label="Experiment controls"></div><div class="swb-panels"></div></aside></div><div class="swb-transport" role="group" aria-label="Experiment playback"></div><div class="swb-status"></div><div class="swb-legacy" hidden></div>`;
  const pick=s=>shell.querySelector(s), cameraBar=pick('.swb-camera'), transport=pick('.swb-transport');
  const controller=()=>root.simulatorController || view.simulatorController || view.querySelector('canvas')?.simulatorController;
  const camera=()=>root.simulatorCamera || view.simulatorCamera || view.querySelector('[data-loco-viewport], [data-phy-view],canvas')?.simulatorCamera;
  const buttons={};
  for(const [text,action,title] of [['3D','3d','Perspective view'],['Side','side','Side view'],['Top','top','Top view'],['Fit','fit','Frame the scene · F'],['Full screen','fullscreen','Expand this workspace']]) {
    const b=button(text,action,title); cameraBar.append(b); buttons[action]=b;
    b.addEventListener('click',()=>{ if(action==='fullscreen') void fullScreen(); else if(action==='fit') camera()?.fit(); else camera()?.preset(action); });
  }
  view.classList.add('swb-view'); pick('.swb-scene').append(view);
  const hint=document.createElement('p'); hint.className='swb-mouse-hint'; hint.textContent=profile.id==='forecast'?'Forecast chart · no physical camera':'Drag: orbit · Wheel: zoom · Shift/right drag: pan · Double-click: fit'; pick('.swb-scene').append(hint);
  const tabs=[];let inView=true;
  function showPanel(id) {
    for(const entry of tabs) { const selected=entry.id===id; entry.button.setAttribute('aria-selected',String(selected)); entry.button.tabIndex=selected?0:-1; entry.panel.hidden=!selected; }
    shell.dataset.panel=id; window.dispatchEvent(new Event('resize')); root.dispatchEvent(new CustomEvent('simulator:panel',{detail:{panel:id}}));
  }
  if(!groups.some(g=>g.id==='info'))groups.push({id:'info',label:'Info',nodes:[]});
  const help=document.createElement('p');help.textContent=['rapier','pythonrobotics','pinocchio'].includes(profile.id)?'Run plays the trial. Changing a setting computes a new trial. Pause and Step inspect individual samples. Export saves the full calculation. Playback speed only changes how fast you see the result.':'Mouse: drag to orbit, wheel to zoom, Shift/right drag to pan. Double-click or Fit restores the view. With the viewer focused: Space '+(profile.playLabel?profile.playLabel.toLowerCase()+'s':'runs')+'/pauses, → steps, R resets, F fits. Playback speed changes presentation rate; the engine timestep stays fixed. Disabled controls do not apply or are not ready.';groups.find(g=>g.id==='info').nodes.push(help);
  for(const group of groups) {
    if(!group.nodes.length) continue;
    const panel=document.createElement('div'), tab=button(group.label,'panel');
    panel.className='swb-panel'; panel.id=`swb-${profile.id}-${group.id}`; panel.setAttribute('role','tabpanel'); panel.tabIndex=0;
    tab.id=panel.id+'-tab'; tab.setAttribute('role','tab'); tab.setAttribute('aria-controls',panel.id); panel.setAttribute('aria-labelledby',tab.id);
    tab.addEventListener('click',()=>showPanel(group.id)); tab.addEventListener('keydown',e=>{ const n=tabs.findIndex(t=>t.button===tab); let next; if(e.key==='ArrowRight')next=(n+1)%tabs.length; if(e.key==='ArrowLeft')next=(n+tabs.length-1)%tabs.length; if(e.key==='Home')next=0;if(e.key==='End')next=tabs.length-1;if(next!==undefined){e.preventDefault();showPanel(tabs[next].id);tabs[next].button.focus();} });
    for(const node of group.nodes) panel.append(node);
    pick('.swb-tabs').append(tab); pick('.swb-panels').append(panel); tabs.push({id:group.id,button:tab,panel});
  }
  for(const key of ['play','pause','step','reset','speed','export']) if(native[key])native[key].dataset.swbSource=key;
  const playLabel=profile.playLabel||'Run', play=button(playLabel,'play',`${playLabel} / pause · Space`), step=button(profile.stepLabel||'Step','step',profile.stepLabel||'One engine, solver or recorded step · →'), reset=button('Reset','reset','Restore the initial state · R'), exportButton=button('Export','export','Download this experiment');
  play.classList.add('swb-play'); transport.append(play,step,reset);
  const speedLabel=document.createElement('label'), speed=document.createElement('select'); speed.setAttribute('aria-label','Playback speed'); speedLabel.textContent='Speed '; speedLabel.append(speed);
  for(const value of [.25,.5,1,2]) speed.add(new Option(`${value}×`,String(value),false,value===1)); transport.append(speedLabel,exportButton);
  if(native.timeline) { if(profile.stepSize)native.timeline.step=String(profile.stepSize);native.timeline.classList.add('swb-timeline'); native.timeline.setAttribute('aria-label','Experiment timeline'); transport.append(native.timeline); }
  const time=document.createElement('span');time.className='swb-time';if(native.time)time.append(native.time);transport.append(time);
  if(native.status)pick('.swb-status').append(native.status);else pick('.swb-status').textContent=profile.mode;
  for(const node of children) if(!shell.contains(node))pick('.swb-legacy').append(node);
  const forgotten=[...pick('.swb-legacy').querySelectorAll('input,select,button,a[download]')].filter(n=>!n.dataset.swbSource&&!n.matches('[data-wc-next],[data-wc-view],[data-loco-camera],[data-camera],[data-phy-camera],[data-phy-zoom],[data-task-camera],[data-task-zoom]')&&!n.closest('.wc-viewbar,.locomotion-cameras,.phy-scene-bar,.task-scene-bar'));
  if(forgotten.length){const panel=document.createElement('div'),tab=button('More','panel');panel.id=`swb-${profile.id}-more`;panel.className='swb-panel';panel.setAttribute('role','tabpanel');tab.id=panel.id+'-tab';tab.setAttribute('role','tab');tab.setAttribute('aria-controls',panel.id);panel.setAttribute('aria-labelledby',tab.id);for(const n of forgotten){let block=n.closest('label,form,section,details,.controls,.panel')||n;if(block===shell||!pick('.swb-legacy').contains(block))block=n;panel.append(block);}pick('.swb-tabs').append(tab);pick('.swb-panels').append(panel);tabs.push({id:'more',button:tab,panel});tab.addEventListener('click',()=>showPanel('more'));tab.addEventListener('keydown',e=>{let next;if(e.key==='ArrowRight'||e.key==='Home')next=0;if(e.key==='ArrowLeft')next=tabs.length-2;if(e.key==='End')next=tabs.length-1;if(next!==undefined){e.preventDefault();showPanel(tabs[next].id);tabs[next].button.focus();}});}
  root.replaceChildren(shell); root.dataset.workbenchReady='true';
  function compactChoices() {
    for(const group of root.querySelectorAll('.task-engine-buttons, [data-phy-engine-catalogue] .phy-engine-buttons')){
      if(group.dataset.swbChoices)continue;
      const sources=[...group.querySelectorAll('button')];if(!sources.length)continue;
      const label=document.createElement('label'),select=document.createElement('select');
      label.textContent=group.getAttribute('aria-label')||'Simulator';label.append(select);
      for(const source of sources)select.add(new Option(source.dataset.engineName||source.textContent,source.dataset.taskEngine||source.dataset.phyEngine,false,source.getAttribute('aria-pressed')==='true'));
      select.addEventListener('change',()=>sources.find(b=>(b.dataset.taskEngine||b.dataset.phyEngine)===select.value)?.click());
      const sync=()=>{const source=sources.find(b=>b.getAttribute('aria-pressed')==='true');if(source)select.value=source.dataset.taskEngine||source.dataset.phyEngine;};
      group.addEventListener('click',sync);root.addEventListener('tasklab:engine',sync);
      group.after(label);group.dataset.swbChoices='true';group.hidden=true;
    }
  }
  compactChoices();const choiceObserver=new MutationObserver(compactChoices);choiceObserver.observe(root,{childList:true,subtree:true});
  const outerHeading=root.closest('.featured-lab')?.querySelector(':scope > .featured-lab-heading');if(outerHeading)outerHeading.hidden=true;
  for(const node of root.querySelectorAll('[data-command]')){const old=node.textContent;node.textContent=old.replace('Lateral command','Sideways').replace('Turn command','Turn');node.title=old;}
  function playing() { const c=controller(); return typeof c?.running==='boolean'?c.running:profile.toggle?native.play?.getAttribute('aria-pressed')==='true'||/^pause/i.test(native.play?.textContent.trim()||''):['physical','guided'].includes(profile.id)?['running','replaying'].includes(root.dataset.phyState||root.dataset.taskState):false; }
  function paused() { return /paused/.test(root.dataset.phyState||root.dataset.taskState||''); }
  function run() {
    const c=controller(); if(c?.play){ if(c.running)c.pause?.();else c.play(); }
    else if(profile.toggle)native.play?.click();
    else if(['physical','guided'].includes(profile.id)&&(playing()||paused()))native.pause?.click();
    else native.play?.click(); refresh();
  }
  function next() {
    const c=controller();if(c?.step)c.step();else if(native.step)native.step.click();else if(native.timeline){native.timeline.value=String(Math.min(Number(native.timeline.max),Number(native.timeline.value)+(profile.stepSize||Number(native.timeline.step)||1)));fire(native.timeline);}refresh();
  }
  function initial() { const c=controller();if(c?.reset)c.reset();else if(native.reset)native.reset.click();else if(native.timeline){native.timeline.value=native.timeline.min||'0';fire(native.timeline);} refresh(); }
  play.addEventListener('click',run);step.addEventListener('click',next);reset.addEventListener('click',initial);
  speed.addEventListener('change',()=>{ const value=Number(speed.value);if(native.speed){if(![...native.speed.options].some(o=>o.value===speed.value))native.speed.add(new Option(`${value}×`,speed.value));native.speed.value=speed.value;fire(native.speed,'change');}else controller()?.setSpeed?.(value);root.dispatchEvent(new CustomEvent('simulator:speed',{detail:{speed:value}})); });
  // Export is offered only for a ready experiment with something to export: a hidden or unset native link, a controller
  // that is not ready or a record that is null never produce a file (SIM-R09).
  const exportUnavailable=c=>c?.ready===false||(!native.export&&!c?.getRecord)||Boolean(native.export?.disabled)||Boolean(native.export?.hidden)||(native.export?.matches('a')&&!native.export.getAttribute('href'))||(profile.id==='forecast'&&q('#result')?.hidden);
  exportButton.addEventListener('click',()=>{
    const c=controller();if(exportUnavailable(c))return;if(native.export)native.export.click();else if(c?.getRecord){const record=c.getRecord();if(record==null)return;const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`whyhumanoid-${profile.id}-experiment.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);} });
  let previousFocus, previousOverflow;
  function fullScreen() {
    const expanded=shell.classList.toggle('swb-expanded');
    shell.setAttribute('role',expanded?'dialog':'region');
    if(expanded){previousFocus=document.activeElement;previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';shell.setAttribute('aria-modal','true');buttons.fullscreen.textContent='Close';buttons.fullscreen.focus();}
    else{document.body.style.overflow=previousOverflow||'';shell.removeAttribute('aria-modal');buttons.fullscreen.textContent='Full screen';previousFocus?.focus({preventScroll:true});}
    window.dispatchEvent(new Event('resize'));
  }

  function refresh() {
    const c=controller(), active=playing(), canPause=Boolean(c?.pause||profile.toggle||native.pause);
    play.textContent=active?(canPause?'Pause':'Running…'):playLabel;
    play.disabled=c?.ready===false||(paused()&&Boolean(native.pause?.disabled)&&!c?.play)||(!active&&!paused()&&Boolean(native.play?.disabled))||(active&&!canPause)||(!native.play&&!c?.play);
    step.disabled=c?.ready===false||(!c?.step&&!native.step&&!native.timeline)||Boolean(native.step?.disabled&&!c?.step)||(native.timeline?.disabled&&!native.step&&!c?.step);
    reset.disabled=c?.ready===false||(!c?.reset&&!native.reset&&!native.timeline)||Boolean(native.reset?.disabled&&!c?.reset);
    speed.disabled=!native.speed&&!c?.setSpeed;
    speed.title=speed.disabled?'This engine does not expose a playback rate. Its simulation timestep is unchanged.':'Playback rate; the engine timestep stays fixed';
    exportButton.disabled=exportUnavailable(c);
    for(const key of ['3d','side','top','fit']){const unsupported=Boolean(key!=='fit'&&camera()?.views&&!camera().views.includes(key));buttons[key].disabled=!camera()||unsupported;buttons[key].title=unsupported?'This experience has a 2D chart or side projection.':key==='fit'?'Frame the scene · F':`${key.toUpperCase()} view`;}
    step.title=profile.stepLabel||'One engine, solver or recorded step · →';if(step.disabled)step.title='A step is unavailable until this engine or recording is ready.';else if(profile.id==='physical'&&native.play?.disabled)step.title='Advance the dynamics probe by 50 ms; no task result is claimed.';
    if(profile.id==='physical'){const engine=root.physicalLab?.getConfiguration()?.engine;pick('.swb-mode').textContent=['mujoco','bullet'].includes(engine)?`Live physics · ${engine==='bullet'?'Bullet / Ammo':'MuJoCo'}`:'Configuration preview · native runtime required';}
    if(profile.id==='guided'){const record=root.taskLab?.getConfiguration();pick('.swb-mode').textContent=record?.execution?.startsWith('Recorded')?'Recorded results · no fresh physics':record?.selectedEngine?.id==='mujoco'?'Guided robot · live object physics':'Configuration preview · native runtime required';}
    if(!camera())hint.textContent=view.dataset.swbUnavailable||(profile.id==='forecast'?'Learned forecast · no contact physics':'Preparing the view…');
    else hint.textContent=camera().hint||'Drag: orbit · Wheel: zoom · Shift/right drag: pan · Double-click: fit';
    if(native.status)pick('.swb-status').title=native.status.textContent;
    shell.dataset.running=String(active);
    if(active&&(!inView||document.hidden))pausePlayback();
  }
  shell.addEventListener('keydown',e=>{
    const expanded=document.fullscreenElement===shell||shell.classList.contains('swb-expanded');
    if(e.key==='Escape'&&shell.classList.contains('swb-expanded')){void fullScreen();return;}
    if(e.key==='Tab'&&expanded){const nodes=[...shell.querySelectorAll('button:not(:disabled),a,input:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(n=>n.getClientRects().length);const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}return;}
    if(e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,select,textarea,button,a,[contenteditable=true]'))return;
    if(e.code==='Space'){e.preventDefault();if(!play.disabled)run();}else if(e.key==='ArrowRight'){e.preventDefault();if(!step.disabled)next();}else if(e.key.toLowerCase()==='r'){if(!reset.disabled)initial();}else if(e.key.toLowerCase()==='f')camera()?.fit();
  });
  view.tabIndex=0;view.addEventListener('pointerdown',()=>view.focus({preventScroll:true}));
  document.addEventListener('fullscreenchange',()=>{buttons.fullscreen.textContent=document.fullscreenElement===shell?'Exit full screen':'Full screen';});
  const timer=setInterval(()=>{if(!root.isConnected){clearInterval(timer);return;}refresh();},200);
  function pausePlayback(){if(controller()?.pause)controller().pause();else if(profile.toggle)native.play?.click();else native.pause?.click();}
  const observer=new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;if(!inView&&playing())pausePlayback();},{threshold:0});observer.observe(shell);
  window.addEventListener('pagehide',()=>{clearInterval(timer);observer.disconnect();choiceObserver.disconnect();},{once:true});

  shell.simulatorWorkbench={id:profile.id,getState:()=>({id:profile.id,mode:profile.mode,running:playing(),panel:shell.dataset.panel,camera:camera()?.getState?.()}),showPanel};
  showPanel(tabs[0]?.id);refresh();return shell;
}

export function enhanceSimulatorWorkbenches() {
  for(const profile of profiles)for(const root of document.querySelectorAll(profile.root))enhance(root,profile);
  function size() {
    const first=document.querySelector('[data-sim-workbench]');if(!first)return;
    const top=first.getBoundingClientRect().top+window.scrollY;
    const height=Math.max(380,Math.min(820,window.innerHeight-Math.max(80,top)-12));
    document.documentElement.style.setProperty('--sim-workbench-height',`${height}px`);
  }
  size();window.addEventListener('resize',size);document.fonts?.ready.then(size);
}
enhanceSimulatorWorkbenches();
