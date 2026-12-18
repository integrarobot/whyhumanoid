import { LeRobotDataset } from './reader.js';

const byId=id=>document.getElementById('lr-'+id);
const frame=byId('frame'), play=byId('play'), status=byId('status');
async function load() {
  const local = new URL('.', import.meta.url).href;
  // These bundled examples are smaller than the reader's 512 KiB footer probe.
  // Some CDNs reject that suffix request with 416. Fetch the complete files instead.
  const dataset = new LeRobotDataset('whyhumanoid/grips', {
    endpoint: local,
    fetch: url => fetch(url, {mode:'same-origin'})
  });
  const info = await dataset.info();
  const episodes = await dataset.episodes();
  const trials = await Promise.all(episodes.map(e=>dataset.frames(e)));
  if (info.fps!==30 || trials.length!==2 || trials.some(t=>t?.length!==91)) throw Error('Incomplete recording');
  status.textContent = info.codebaseVersion+' · '+info.totalEpisodes+' episodes · '+info.totalFrames+' samples at '+info.fps+' Hz';
  const tracks = ['Firm grip · friction 0.65','Slippery · friction 0.08'].map(label=>{
    const row = document.createElement('div');
    row.className='lr-track';
    const name=document.createElement('span'), height=document.createElement('strong');
    const bar=document.createElement('meter'), forces=document.createElement('small');
    bar.min=0; bar.max=180; bar.setAttribute('aria-label',label+' · lift in millimetres');
    name.textContent=label;
    row.append(name,height,bar,forces);
    byId('trials').append(row);
    return {height,bar,forces};
  });
  function render() {
    const i=frame.valueAsNumber, goal=trials[0].series.action[0][i];
    byId('time').textContent=i+' / 90 · '+trials[0].timestamps[i].toFixed(2)+' s';
    byId('goal').textContent=goal.toFixed(2)+' mm';
    byId('command').value=goal;
    trials.forEach(({series},index)=>{
      const {height,bar,forces}=tracks[index];
      const lift=series['observation.state'][0][i];
      height.textContent=lift.toFixed(2)+' mm';
      bar.value=Math.max(0,lift);
      forces.textContent='Left pad '+series['observation.left_n'][0][i].toFixed(2)+' N · Right pad '+series['observation.right_n'][0][i].toFixed(2)+' N';
    });
  }
  let timer;
  function stop() { clearInterval(timer); timer=null; play.textContent='Play'; }
  play.onclick=()=>{
    if(timer) return stop();
    if(frame.valueAsNumber===90) frame.value=0;
    const start=performance.now(), initial=frame.valueAsNumber;
    play.textContent='Pause';
    timer=setInterval(()=>{
      frame.value=Math.min(90,initial+Math.floor((performance.now()-start)*info.fps/1000));
      render();
      if(frame.valueAsNumber===90) stop();
    },1000/info.fps);
  };
  frame.oninput=()=>{stop(); render()};
  for (const button of document.querySelectorAll('#episodes [data-frame]')) {
    button.onclick=()=>{stop(); frame.value=button.dataset.frame; render()};
  }
  render();
  byId('display').hidden=false;
}
load().catch(()=>{status.textContent='Could not read the episodes. Reload this page or download both files below.'});
