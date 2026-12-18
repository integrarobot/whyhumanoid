// Load the local Web Viewer only after an explicit request. Only the two recorded trials are opened.
const find = id => document.getElementById('rr-' + id);
const open = find('open'), controls = find('controls'), stage = find('stage'), status = find('status');
let viewer, recording;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function close(message) {
  viewer?.stop();
  viewer = recording = null;
  stage.replaceChildren();
  stage.hidden = controls.hidden = true;
  open.hidden = open.disabled = false;
  status.textContent = message;
  open.focus({preventScroll:true});
}
async function seek(seconds, play = false) {
  try {
    await viewer.setTime({recording, timeline:'trial', durationNanos:BigInt(seconds * 1e9), playState:play ? 'playing' : 'paused'});
    status.textContent = play ? 'Replaying the three-second recording.' : 'Paused at ' + seconds.toFixed(1) + ' s.';
  } catch {
    status.textContent = 'Use the timeline in Rerun to change the playback position.';
  }
}
for (const button of controls.querySelectorAll('[data-rr-seek]')) {
  button.onclick = () => seek(Number(button.dataset.rrSeek));
}
find('play').onclick = () => seek(0, true);
find('close').onclick = () => close('Viewer closed. Load it again to replay the recording.');
open.hidden = false;
open.onclick = async () => {
  open.disabled = true;
  status.textContent = 'Loading Rerun and the recorded trials…';
  try {
    if (!document.createElement('canvas').getContext('webgl2') || !window.DecompressionStream) {
      close('This browser needs WebGL 2 and gzip decompression. Download the recording to open it in Rerun.');
      return;
    }
    const { WebViewer } = await import('./index.js');
    viewer = new WebViewer();
    stage.hidden = false;
    await viewer.start(new URL('./grips.rrd', import.meta.url).href, stage, {
      analytics:'off', renderBackend:'webgl', hideWelcomeScreen:true, checkForUpdatesOnStartup:false,
      memoryLimit:'256MiB', width:'100%', height:'100%'
    });
    for (let i=0; i<100 && !recording; i++) {
      await delay(120);
      const state = await viewer.getState();
      recording = state.recordings?.find(r => r.timelines.some(t => t.name === 'trial'))?.storeId;
    }
    if (!recording) throw new Error('Missing trial timeline');
    open.hidden = true;
    controls.hidden = false;
    await seek(0, true);
    find('play').focus({preventScroll:true});
  } catch {
    close('The local viewer could not start. Try again or download the recording and open it in Rerun.');
  }
};
