// Both labs expose the same controller to the existing, keyboard-accessible workbench.
export const root = document.querySelector('[data-browser-lab]');
const get = s => root.querySelector(s);
const status = get('[data-status]'), timeline = get('[data-timeline]');
export function fail(error){
  console.error(error);
  root.simulatorController={ ready:false };
  status.textContent='Cannot run this experiment. Check WebAssembly support and reload the page.';
  get('[data-phase]').textContent='Unavailable';
  get('[data-metric]').textContent='';
  timeline.disabled=true;
}
export function attach({presets, calculate, present, summary, draw, units, stride, fps, camera}){
  const fields = [...root.querySelectorAll('.bl-input input')];
  const buttons = [...root.querySelectorAll('[data-preset]')];
  const params = () => Object.fromEntries(fields.map(f=>[f.name,Number(f.value)]));
  const history=[];
  let record=null, index=0, playing=false, speed=1, raf, previous, cursor=0;
  function paint() {
    if(!record)return;
    const frame=record.frames[index];
    const info=present(frame,record,index);
    get('[data-phase]').textContent=info.phase;
    get('[data-metric]').textContent=info.metric;
    get('[data-time]').textContent=units(index);
    timeline.value=String(index);
    draw(frame,record,index);
  }
  function pause() {
    playing=false;
    cancelAnimationFrame(raf);
    if(record)status.textContent=index===record.frames.length-1 ? summary(record) : 'Paused · press Run to continue.';
  }
  function tick(now){
    if(!playing)return;
    cursor+=Math.min(.1,Math.max(0,now-previous)/1000)*fps*speed;
    previous=now;
    index=Math.min(record.frames.length-1,Math.floor(cursor));
    paint();
    if(index===record.frames.length-1)pause();
    else raf=requestAnimationFrame(tick);
  }
  function play(){
    if(!record||playing)return;
    if(record.frames.length===1){paint();status.textContent=summary(record);return;}
    if(index===record.frames.length-1)index=0;
    cursor=index;previous=performance.now();playing=true;
    status.textContent='Running…';raf=requestAnimationFrame(tick);
  }
  function seek(n){
    index=Math.max(0,Math.min(Math.round(n),record.frames.length-1));
    pause();paint();
  }
  function recalculate(auto=false){
    pause();record=null;index=0;
    fields.forEach(f=>get('[data-value="'+f.name+'"]').textContent=f.value+' '+f.dataset.unit);
    const p=params();
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(Object.keys(p).every(k=>p[k]===presets[i][k]))));
    try{
      record=calculate(p);
      if(!record.frames.length)throw Error('Missing frame');
      const current=summary(record);
      timeline.disabled=record.frames.length===1;timeline.max=String(record.frames.length-1);
      const note=Object.values(p).join('/')+' '+current;
      if(history[0]?.key!==note)history.unshift({key:note,text:fields.map(f=>f.name+' '+p[f.name]+' '+f.dataset.unit).join(' · ')+' → '+current});
      history.length=Math.min(5,history.length);
      get('[data-result]').textContent=current;
      get('[data-history]').replaceChildren(...history.map(h=>{const el=document.createElement('p');el.textContent=h.text;return el;}));
      status.textContent=record.frames.length===1?current:'Ready · press Run or choose a preset.';
      paint();
      if(auto)play();
    }catch(error){record=null;fail(error);}
  }
  function preset(i,auto){
    fields.forEach(f=>f.value=String(presets[i][f.name]));
    recalculate(auto);
  }
  fields.forEach(f=>{
    f.addEventListener('input',()=>{
      pause();record=null;timeline.disabled=true;
      get('[data-value="'+f.name+'"]').textContent=f.value+' '+f.dataset.unit;
      get('[data-phase]').textContent='Editing';get('[data-metric]').textContent='';
      status.textContent='Release to calculate a new trial.';
      get('[data-result]').textContent='Waiting for new settings.';
    });
    f.addEventListener('change',()=>recalculate(true));
  });
  buttons.forEach((b,i)=>b.addEventListener('click',()=>preset(i,true)));
  timeline.addEventListener('input',()=>{if(record)seek(Number(timeline.value));});
  root.simulatorController={
    get ready(){return Boolean(record);},get running(){return playing;},play,pause,
    reset:()=>preset(0,false),step:()=>{if(record)seek(index+stride);},setSpeed:v=>speed=v,
    getRecord:()=>record
  };
  root.simulatorCamera=camera;
  const observer=new ResizeObserver(paint);observer.observe(get('.bl-view'));
  preset(0,false);
}
