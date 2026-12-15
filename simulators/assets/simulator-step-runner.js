// A wall-clock playback adapter. Every callback advances one unchanged engine step.
export function createStepRunner({ count, batch, advance, present, initialise, changed = () => {} }) {
  let completed = 0, running = false, rate = 1, frame = 0, previous = 0, budget = 0;
  function pause() { cancelAnimationFrame(frame); frame = 0; running = false; previous = 0; budget = 0; changed(completed === count ? 'complete' : 'paused'); }
  function reset() { pause(); completed = 0; initialise(); changed('ready'); }
  function take(amount) { const n = Math.min(amount, count - completed); for (let i=0;i<n;i++) { advance(); completed++; } present(); if(completed === count) pause(); }
  function tick(now) {
    if(!running)return;
    if(previous) budget += Math.min(.1,(now-previous)/1000) * 60 * batch * rate;
    previous=now;
    const n=Math.floor(budget); budget-=n;
    if(n)take(n);
    if(running)frame=requestAnimationFrame(tick);
  }
  function play() { if(running)return; if(completed===count)reset(); running=true; previous=0; changed('running'); frame=requestAnimationFrame(tick); }
  function step() { pause(); if(completed===count)reset(); take(1); }
  return { play, pause, step, reset, setSpeed(value) { rate=value; }, get running() { return running; }, get completed() { return completed; } };
}
